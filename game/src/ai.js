// The CPU skip. It plans like a curler: it imagines candidate shots — draws,
// guards, freezes and take-outs — simulates each one on the real physics, scores
// the house that would result, and calls the best. Difficulty is execution error.

import { DIFFICULTIES, SHEET, gaussian } from './config.js';
import { distanceToTee, isGuard, isInHouse, scoreEnd, simulateDelivery } from './physics.js';

// How good the house looks for `team`: points first, then stone proximity,
// shot stone, and guards standing in front of counting stones.
export function evaluateHouse(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += result.points * 120;
  else if (result.team !== -1) value -= result.points * 120;

  const inHouse = stones.filter(isInHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (inHouse.length > 0) value += inHouse[0].team === team ? 55 : -55;

  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const dist = distanceToTee(stone);
    const sign = stone.team === team ? 1 : -1;
    if (dist <= SHEET.houseRadius + 30) value += sign * (1 - dist / (SHEET.houseRadius + 30)) * 46;
    else if (isGuard(stone)) value += sign * 9; // a guard is a promise
  }
  return value;
}

function angleToward(x, y) {
  return Math.atan2(y - SHEET.centerY, x - SHEET.hackX);
}

// Speed that stops a stone near x on unswept ice, from v = sqrt(2 * a * d).
function drawSpeedTo(x) {
  return Math.sqrt(2 * 62 * Math.max(60, x - SHEET.hackX));
}

function candidateShots(stones, team, deliveriesMade) {
  const candidates = [];
  const add = (kind, angle, speed, turn) => candidates.push({ kind, angle, speed, turn });

  // Draws to the button, the wings of the house, and behind the tee.
  const drawTargets = [
    [SHEET.teeX, SHEET.centerY],
    [SHEET.teeX - 8, SHEET.centerY - 58],
    [SHEET.teeX - 8, SHEET.centerY + 58],
    [SHEET.teeX + 62, SHEET.centerY - 30],
    [SHEET.teeX + 62, SHEET.centerY + 30],
    [SHEET.teeX - 74, SHEET.centerY],
  ];
  for (const [tx, ty] of drawTargets) {
    for (const turn of [-1, 1]) {
      // Aim a little wide of the target; the curl brings it back.
      add('draw', angleToward(tx, ty - turn * 34), drawSpeedTo(tx) * 1.015, turn);
    }
  }

  // Guards in front of the house, centre and corner.
  for (const gy of [SHEET.centerY, SHEET.centerY - 66, SHEET.centerY + 66]) {
    for (const turn of [-1, 1]) {
      add('guard', angleToward(892, gy - turn * 26), drawSpeedTo(892), turn);
    }
  }

  // Take-outs and freezes on every opposing stone that matters.
  const opponents = stones.filter((s) => s.inPlay && s.team !== team && distanceToTee(s) < SHEET.houseRadius + 90);
  for (const target of opponents) {
    if (deliveriesMade < 4 && isGuard(target)) continue; // free guard zone
    for (const turn of [-1, 1]) {
      for (const speed of [470, 555]) {
        add('take-out', angleToward(target.x, target.y - turn * 12), speed, turn);
      }
      // Freeze: draw to rest touching the front of their stone.
      add('freeze', angleToward(target.x - 36, target.y - turn * 30), drawSpeedTo(target.x - 34), turn);
    }
  }
  return candidates;
}

// Choose a shot for `team`. Returns { kind, angle, speed, turn, sweepPlan }.
export function chooseCpuShot(stones, team, deliveriesMade, difficultyKey, random) {
  const difficulty = DIFFICULTIES[difficultyKey] || DIFFICULTIES.club;
  const protectedGuards = deliveriesMade < 4
    ? stones.filter((s) => s.team !== team && isGuard(s)).map((s) => s.id)
    : [];

  let best = null;
  for (const candidate of candidateShots(stones, team, deliveriesMade)) {
    const sim = simulateDelivery(stones, team, candidate.angle, candidate.speed, candidate.turn, difficulty.sweepSkill * 0.7);
    let value = evaluateHouse(sim.stones, team);
    // Never plan a free-guard-zone violation, and don't waste the stone entirely.
    if (protectedGuards.some((id) => !sim.stones.find((s) => s.id === id)?.inPlay)) value -= 500;
    if (!sim.shot.inPlay && candidate.kind === 'draw') value -= 30;
    if (candidate.kind === 'take-out') value += 4; // skips like the hit
    if (!best || value > best.value) best = { ...candidate, value };
  }

  // Execution error: the same plan, thrown by a human-ish arm.
  best.angle += gaussian(random) * difficulty.aimError;
  best.speed += gaussian(random) * difficulty.weightError;
  best.sweepPlan = difficulty.sweepSkill;
  return best;
}

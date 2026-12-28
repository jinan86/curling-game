// Stone physics: sliding with friction, curl that bites harder as a stone slows,
// sweeping that stretches and straightens the run, and elastic stone collisions.

import { ICE, SHEET, STONE_RADIUS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 / +1 delivery turn while sliding; visual handle rotation at rest
    handleAngle: team === 0 ? -0.6 : 0.6,
    inPlay: true,
    delivered: false,
    touchedStone: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.inPlay && stoneSpeed(s) > ICE.stopSpeed);
}

// One physics step. `sweeping` is 0..1 brush effort applied to `sweptStoneId`.
export function stepStones(stones, dt, sweeping = 0, sweptStoneId = -1, events = null) {
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const speed = stoneSpeed(stone);
    if (speed <= 0) continue;

    const swept = stone.id === sweptStoneId ? sweeping : 0;
    const friction = ICE.friction * (1 - swept * (1 - ICE.sweepFrictionFactor));

    // Curl: lateral acceleration perpendicular to travel. It is gentle at delivery
    // speed and grows as the stone slows, which is what bends the end of the line.
    if (stone.spin !== 0 && speed > ICE.stopSpeed) {
      const bite = ICE.curlStrength * (70 / (speed + 70));
      const curlAccel = stone.spin * bite * (1 - swept * (1 - ICE.sweepCurlFactor));
      const px = -stone.vy / speed;
      const py = stone.vx / speed;
      stone.vx += px * curlAccel * dt;
      stone.vy += py * curlAccel * dt;
    }

    const newSpeed = Math.max(0, speed - friction * dt);
    if (newSpeed <= ICE.stopSpeed && speed <= ICE.stopSpeed + friction * dt) {
      stone.vx = 0;
      stone.vy = 0;
    } else {
      const scale = newSpeed / speed;
      stone.vx *= scale;
      stone.vy *= scale;
    }

    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.handleAngle += stone.spin * dt * (0.4 + speed / 260);
  }

  resolveStoneCollisions(stones, events);
  removeStonesOutOfPlay(stones, events);
}

function resolveStoneCollisions(stones, events) {
  const minDist = STONE_RADIUS * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;

      // Separate the overlap so stones never interpenetrate.
      const push = (minDist - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;

      // Equal-mass elastic exchange along the line of centres.
      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal < 0) {
        const impulse = (-(1 + ICE.restitution) / 2) * relNormal;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;

        // A whisper of spin transfer: a glancing hit leaves both stones turning.
        const tangent = -ny * (b.vx - a.vx) + nx * (b.vy - a.vy);
        b.spin = clamp(b.spin + Math.sign(tangent) * 0.35, -1, 1);
        a.spin = clamp(a.spin - Math.sign(tangent) * 0.2, -1, 1);
        a.touchedStone = true;
        b.touchedStone = true;
        if (events) events.push({ type: 'clack', strength: Math.min(1, -relNormal / 320), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
}

function removeStonesOutOfPlay(stones, events) {
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const pastBackLine = stone.x - STONE_RADIUS > SHEET.backLineX;
    const offSide = stone.y < SHEET.top - STONE_RADIUS * 0.4 || stone.y > SHEET.bottom + STONE_RADIUS * 0.4;
    const behindHack = stone.x < SHEET.left - STONE_RADIUS;
    if (pastBackLine || offSide || behindHack) {
      stone.inPlay = false;
      stone.vx = 0;
      stone.vy = 0;
      if (events) events.push({ type: 'out', stoneId: stone.id });
    }
  }
}

// Simulate a delivery on a clone and return the settled stones plus the path taken.
// The AI plans with this; the aim ghost draws its path.
export function simulateDelivery(stones, team, angle, speed, turn, sweepPlan = 0) {
  const sim = cloneStones(stones);
  const shot = makeStone(team, SHEET.hackX, SHEET.centerY);
  shot.vx = Math.cos(angle) * speed;
  shot.vy = Math.sin(angle) * speed;
  shot.spin = turn;
  shot.delivered = true;
  sim.push(shot);

  const path = [{ x: shot.x, y: shot.y }];
  const dt = 1 / 120;
  for (let step = 0; step < 120 * 20; step++) {
    // A simple sweep plan: brush hard while the stone is in the far half.
    const sweeping = sweepPlan > 0 && shot.x > SHEET.farHogX - 260 ? sweepPlan : 0;
    stepStones(sim, dt, sweeping, shot.id, null);
    if (step % 6 === 0) path.push({ x: shot.x, y: shot.y });
    if (!anyStoneMoving(sim)) break;
  }
  path.push({ x: shot.x, y: shot.y });
  return { stones: sim, shot, path };
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centerY);
}

export function isInHouse(stone) {
  return stone.inPlay && distanceToTee(stone) <= SHEET.houseRadius + STONE_RADIUS * 0.55;
}

// A guard: in play, short of the house, between the far hog line and the tee.
export function isGuard(stone) {
  return stone.inPlay && stone.x > SHEET.farHogX && stone.x < SHEET.teeX && !isInHouse(stone);
}

// Score an end: the team with the closest stone counts every stone nearer than
// the opponent's best. Returns { team, points } or a blank end.
export function scoreEnd(stones) {
  const counting = stones
    .filter(isInHouse)
    .map((s) => ({ team: s.team, dist: distanceToTee(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (counting.length === 0) return { team: -1, points: 0 };
  const winner = counting[0].team;
  const opponentBest = counting.find((c) => c.team !== winner);
  const limit = opponentBest ? opponentBest.dist : Infinity;
  const points = counting.filter((c) => c.team === winner && c.dist < limit).length;
  return { team: winner, points };
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

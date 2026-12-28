// Pebble & Lantern Curling — game loop and state machine.
// You skip the Cinder Reds against the CPU Glacier Blues: aim with the mouse,
// hold to set the weight, release to deliver, then sweep your stone home.

import { DIFFICULTIES, SHEET, STONES_PER_END, TEAMS, VIEW, WEIGHTS, deliverySpeedForFraction, fractionForDeliverySpeed, makeSeededRandom } from './config.js';
import { anyStoneMoving, cloneStones, isGuard, isInHouse, makeStone, scoreEnd, simulateDelivery, stepStones, stoneSpeed } from './physics.js';
import { chooseCpuShot } from './ai.js';
import { buildSheetCanvas, countingStoneIds, drawAimGhost, drawBottomBar, drawBrushTrail, drawButtons, drawHud, drawOverlayPanel, drawShotLog, drawStone, drawSweepers } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, isMuted, playClack, playScoreChime, playSweepSwish, playUiTick, setMuted, startSlideRumble, stopSlideRumble, updateSlideRumble } from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const PLAYER = 0;
const CPU = 1;
const random = Math.random;

const state = {
  phase: 'menu', // menu | aim | cpuWait | sliding | endSummary | gameOver
  stones: [],
  end: 1,
  totalEnds: 8,
  hammer: CPU,
  turnTeam: PLAYER,
  thrown: [0, 0],
  score: [0, 0],
  endScores: [Array(12).fill(null), Array(12).fill(null)],
  difficulty: 'club',
  aimAngle: 0,
  aimOffset: 0,
  turn: 1,
  power: null,
  powerLabel: '',
  charging: false,
  chargeDirection: 1,
  presetArmed: false,
  ghostPath: null,
  slidingStoneId: -1,
  sweeping: 0,
  sweepPlan: 0,
  brushTrail: [],
  message: '',
  subMessage: '',
  shotLog: [],
  buttons: [],
  paused: false,
  help: false,
  frozen: false,
  cpuTimer: 0,
  trailTimer: 0,
  swishTimer: 0,
  preShotStones: null,
  protectedGuardIds: [],
  deliveriesBeforeShot: 0,
  lastShotKind: '',
  endResult: null,
};

function weightLabelForFraction(fraction) {
  if (fraction < 0.31) return 'Guard weight';
  if (fraction < 0.46) return 'Draw weight';
  if (fraction < 0.69) return 'Hit & roll weight';
  return 'Take-out weight';
}

function setMessage(message, subMessage = '') {
  state.message = message;
  state.subMessage = subMessage;
}

// ---- match flow -----------------------------------------------------------------

function startMatch() {
  state.score = [0, 0];
  state.endScores = [Array(12).fill(null), Array(12).fill(null)];
  state.end = 1;
  state.hammer = CPU; // you throw first; the Blues hold the hammer
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.shotLog = [];
  state.brushTrail = [];
  state.endResult = null;
  state.turnTeam = state.hammer === PLAYER ? CPU : PLAYER;
  beginTurn();
}

function beginTurn() {
  state.power = null;
  state.powerLabel = '';
  state.presetArmed = false;
  state.charging = false;
  state.sweeping = 0;
  const team = TEAMS[state.turnTeam];
  const stoneNumber = state.thrown[state.turnTeam] + 1;
  if (state.turnTeam === PLAYER) {
    state.phase = 'aim';
    setMessage(
      `Your throw — stone ${stoneNumber} of ${STONES_PER_END}${state.hammer === PLAYER && stoneNumber === STONES_PER_END ? ' · HAMMER stone!' : ''}`,
      'Aim with the mouse, A/D for turn, hold click to set weight, release to deliver.',
    );
  } else {
    state.phase = 'cpuWait';
    state.cpuTimer = 1.0;
    setMessage(`${team.name} skip is calling the shot…`, `Stone ${stoneNumber} of ${STONES_PER_END}${state.hammer === CPU && stoneNumber === STONES_PER_END ? ' · their hammer stone' : ''}`);
  }
  refreshButtons();
}

function deliver(team, angle, speed, turn, kindLabel, sweepPlan = 0) {
  state.preShotStones = cloneStones(state.stones);
  state.deliveriesBeforeShot = state.thrown[0] + state.thrown[1];
  state.protectedGuardIds = state.deliveriesBeforeShot < 4
    ? state.stones.filter((s) => s.team !== team && isGuard(s)).map((s) => s.id)
    : [];

  const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = turn;
  stone.delivered = true;
  state.stones.push(stone);
  state.thrown[team]++;
  state.slidingStoneId = stone.id;
  state.sweepPlan = sweepPlan;
  state.lastShotKind = kindLabel;
  state.phase = 'sliding';
  state.ghostPath = null;
  state.power = fractionForDeliverySpeed(speed);
  state.powerLabel = `· ${weightLabelForFraction(state.power)}`;
  setMessage(
    `${TEAMS[team].name}: ${kindLabel}!`,
    team === PLAYER ? 'Sweep! Wiggle the mouse or hold click/Space to stretch and straighten it.' : 'Their sweepers are on it…',
  );
  startSlideRumble();
  refreshButtons();
}

function settleShot() {
  stopSlideRumble();
  const delivered = state.stones.find((s) => s.id === state.slidingStoneId);
  state.slidingStoneId = -1;
  state.sweeping = 0;
  let note = '';

  // Free guard zone: an early take-out of a guard is undone, stone removed.
  const violated = state.protectedGuardIds.some((id) => {
    const guard = state.stones.find((s) => s.id === id);
    return guard && !guard.inPlay;
  });
  if (violated) {
    state.stones = state.preShotStones;
    note = 'Free guard zone! Guard restored, delivered stone removed.';
    setMessage('Free guard zone violation', note);
  } else if (delivered && delivered.inPlay && delivered.x < SHEET.farHogX && !delivered.touchedStone) {
    // Hog line: a stone that never crosses and hits nothing is pulled.
    delivered.inPlay = false;
    note = 'Hogged — never crossed the far hog line, stone pulled.';
    setMessage('Hog line violation', note);
  }

  logShot(delivered, note);

  if (state.thrown[0] >= STONES_PER_END && state.thrown[1] >= STONES_PER_END) {
    finishEnd();
    return;
  }
  state.turnTeam = state.turnTeam === PLAYER ? CPU : PLAYER;
  beginTurn();
  if (note) state.subMessage = note;
}

function logShot(delivered, note) {
  const team = state.turnTeam;
  let outcome;
  if (note) outcome = note;
  else if (!delivered || !delivered.inPlay) outcome = 'through the house / out of play';
  else if (isInHouse(delivered)) outcome = 'rests in the house';
  else if (isGuard(delivered)) outcome = 'stands as a guard';
  else outcome = 'stops short of the house';
  const number = state.thrown[0] + state.thrown[1];
  state.shotLog.push({
    team,
    text: `${number}. ${TEAMS[team].short} ${state.lastShotKind} — ${outcome}`,
  });
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endResult = result;
  state.endScores[0][state.end - 1] = result.team === 0 ? result.points : 0;
  state.endScores[1][state.end - 1] = result.team === 1 ? result.points : 0;
  if (result.team !== -1) {
    state.score[result.team] += result.points;
    state.hammer = result.team === PLAYER ? CPU : PLAYER;
  }
  playScoreChime(result.team !== -1);
  state.phase = 'endSummary';
  if (result.team === -1) {
    setMessage(`End ${state.end} blanked — no score`, `${TEAMS[state.hammer].name} keep the hammer.`);
  } else {
    setMessage(
      `${TEAMS[result.team].name} score ${result.points} in end ${state.end}!`,
      `Hammer passes to ${TEAMS[state.hammer].name}.`,
    );
  }
  refreshButtons();
}

function advanceAfterEnd() {
  const matchDone = state.end >= state.totalEnds;
  if (matchDone && state.score[0] === state.score[1]) {
    state.totalEnds++; // extra end
    state.end++;
    setMessage('Tied — extra end!', 'First score wins the match.');
    startEnd();
    return;
  }
  if (matchDone) {
    state.phase = 'gameOver';
    refreshButtons();
    return;
  }
  state.end++;
  startEnd();
}

// ---- buttons ----------------------------------------------------------------------

function refreshButtons() {
  const buttons = [];
  if (state.phase === 'menu') {
    buttons.push({ id: 'play', label: '▶  PLAY MATCH', x: 490, y: 456, w: 300, h: 56, fontSize: 24 });
    ['easy', 'club', 'championship'].forEach((key, i) => {
      buttons.push({
        id: `diff-${key}`, label: DIFFICULTIES[key].label,
        x: 380 + i * 180, y: 332, w: 164, h: 42, selected: state.difficulty === key, fontSize: 17,
      });
    });
    [4, 6, 8].forEach((ends, i) => {
      buttons.push({
        id: `ends-${ends}`, label: `${ends} ends`,
        x: 440 + i * 140, y: 398, w: 124, h: 42, selected: state.totalEnds === ends, fontSize: 17,
      });
    });
    buttons.push({ id: 'help', label: 'How to play (H)', x: 540, y: 522, w: 200, h: 40, fontSize: 16 });
  } else if (state.phase === 'aim') {
    buttons.push({ id: 'turn-up', label: '↶ Turn up (A)', x: 560, y: 642, w: 112, h: 34, fontSize: 14 });
    buttons.push({ id: 'turn-down', label: '↷ Turn down (D)', x: 680, y: 642, w: 118, h: 34, fontSize: 14 });
  } else if (state.phase === 'endSummary') {
    const last = state.end >= state.totalEnds && state.score[0] !== state.score[1];
    buttons.push({ id: 'next-end', label: last ? 'Final result →' : `Start end ${state.end + 1} →`, x: 500, y: 500, w: 280, h: 50, fontSize: 20 });
  } else if (state.phase === 'gameOver') {
    buttons.push({ id: 'again', label: 'Play again', x: 510, y: 492, w: 260, h: 52, fontSize: 21 });
    buttons.push({ id: 'menu', label: 'Main menu', x: 510, y: 556, w: 260, h: 44, fontSize: 17 });
  }
  if (state.help) {
    buttons.push({ id: 'close-help', label: 'Close (H)', x: 565, y: 560, w: 150, h: 42, fontSize: 16 });
  }
  state.buttons = buttons;
}

function handleButton(id) {
  playUiTick();
  if (id === 'play' || id === 'again') startMatch();
  else if (id === 'menu') { state.phase = 'menu'; setupMenuScene(); refreshButtons(); }
  else if (id.startsWith('diff-')) { state.difficulty = id.slice(5); refreshButtons(); }
  else if (id.startsWith('ends-')) { state.totalEnds = Number(id.slice(5)); refreshButtons(); }
  else if (id === 'help') { state.help = true; refreshButtons(); }
  else if (id === 'close-help') { state.help = false; refreshButtons(); }
  else if (id === 'turn-up') state.turn = -1;
  else if (id === 'turn-down') state.turn = 1;
  else if (id === 'next-end') advanceAfterEnd();
}

// ---- input wiring -------------------------------------------------------------------

const input = createInput(canvas, {
  onMouseMove(point) {
    if (state.phase === 'aim' && !state.charging) {
      const aimY = Math.max(SHEET.top + 10, Math.min(SHEET.bottom - 10, point.y));
      state.aimAngle = Math.atan2(aimY - SHEET.centerY, SHEET.teeX - SHEET.hackX);
    }
  },
  onMouseDown(point) {
    ensureAudio();
    const button = state.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (button && !state.paused) { handleButton(button.id); return; }
    if (state.phase === 'aim' && !state.paused && !state.help) {
      if (state.presetArmed && state.power !== null) {
        deliverPlayerShot(state.power);
      } else {
        state.charging = true;
        state.chargeDirection = 1;
        state.power = 0.04;
      }
    }
  },
  onMouseUp() {
    if (state.phase === 'aim' && state.charging) {
      state.charging = false;
      deliverPlayerShot(state.power ?? 0.35);
    }
  },
  onKeyDown(key) {
    ensureAudio();
    if (key === 'h') { state.help = !state.help; refreshButtons(); return; }
    if (key === 'm') { setMuted(!isMuted()); setMessage(isMuted() ? 'Sound muted (M)' : 'Sound on (M)', state.subMessage); return; }
    if (key === 'p' && state.phase !== 'menu') { state.paused = !state.paused; return; }
    if (key === 'r' && state.phase !== 'menu') { startMatch(); return; }
    if (state.phase === 'menu' && (key === 'enter' || key === ' ')) { startMatch(); return; }
    if (state.phase !== 'aim' || state.paused || state.help) return;
    if (key === 'a') state.turn = -1;
    else if (key === 'd') state.turn = 1;
    else if (key === 'arrowup') state.aimOffset -= 0.0016;
    else if (key === 'arrowdown') state.aimOffset += 0.0016;
    else if (key === 'arrowleft') state.aimOffset -= 0.0006;
    else if (key === 'arrowright') state.aimOffset += 0.0006;
    else if (['1', '2', '3', '4'].includes(key)) {
      const weight = WEIGHTS[Number(key) - 1];
      state.power = weight.fraction;
      state.presetArmed = true;
      state.powerLabel = `· ${weight.label} preset — click or Space to deliver`;
    } else if (key === ' ' && !state.charging) {
      if (state.presetArmed && state.power !== null) deliverPlayerShot(state.power);
      else { state.charging = true; state.chargeDirection = 1; state.power = 0.04; }
    } else if (key === 'enter') {
      deliverPlayerShot(state.power ?? WEIGHTS[1].fraction);
    }
  },
  onKeyUp(key) {
    if (key === ' ' && state.phase === 'aim' && state.charging) {
      state.charging = false;
      deliverPlayerShot(state.power ?? 0.35);
    }
  },
});

function deliverPlayerShot(fraction) {
  const speed = deliverySpeedForFraction(fraction);
  const kind = weightLabelForFraction(fraction).replace(' weight', '').toLowerCase();
  state.presetArmed = false;
  deliver(PLAYER, state.aimAngle + state.aimOffset, speed, state.turn, kind);
  state.aimOffset = 0;
}

// ---- per-frame update -----------------------------------------------------------------

function update(dt, time) {
  for (const mark of state.brushTrail) mark.age += dt;
  state.brushTrail = state.brushTrail.filter((mark) => mark.age < 2.6);
  if (state.paused || state.help || state.frozen) return;

  if (state.phase === 'aim') {
    if (state.charging) {
      state.power += state.chargeDirection * dt * 0.62;
      if (state.power >= 1) { state.power = 1; state.chargeDirection = -1; }
      if (state.power <= 0.03) { state.power = 0.03; state.chargeDirection = 1; }
      state.powerLabel = `· ${weightLabelForFraction(state.power)}`;
    }
    const previewFraction = state.power ?? WEIGHTS[1].fraction;
    const sim = simulateDelivery(
      state.stones, PLAYER, state.aimAngle + state.aimOffset,
      deliverySpeedForFraction(previewFraction), state.turn, 0,
    );
    state.ghostPath = sim.path;
  }

  if (state.phase === 'cpuWait') {
    state.cpuTimer -= dt;
    if (state.cpuTimer <= 0) {
      const deliveries = state.thrown[0] + state.thrown[1];
      const shot = chooseCpuShot(state.stones, CPU, deliveries, state.difficulty, random);
      deliver(CPU, shot.angle, shot.speed, shot.turn, shot.kind, shot.sweepPlan);
    }
  }

  if (state.phase === 'sliding') {
    const stone = state.stones.find((s) => s.id === state.slidingStoneId);
    if (stone && stone.inPlay) {
      if (stone.team === PLAYER) {
        state.sweeping = input.currentSweepEffort(dt);
      } else {
        const wantsSweep = state.lastShotKind !== 'take-out' || stone.x < SHEET.farHogX;
        state.sweeping = wantsSweep && stone.x > SHEET.farHogX - 300 ? state.sweepPlan : 0.15;
      }
      // Brush trail marks under the brushes.
      state.trailTimer -= dt;
      if (state.sweeping > 0.18 && state.trailTimer <= 0 && stoneSpeed(stone) > 30) {
        state.trailTimer = 0.045;
        const speed = Math.max(1, stoneSpeed(stone));
        const dirX = stone.vx / speed;
        const dirY = stone.vy / speed;
        for (const side of [-1, 1]) {
          state.brushTrail.push({
            x: stone.x + dirX * 38 - dirY * side * 13,
            y: stone.y + dirY * 38 + dirX * side * 13,
            angle: Math.atan2(dirY, dirX),
            sway: Math.sin(time * 16 + side),
            age: 0,
          });
        }
      }
      state.swishTimer -= dt;
      if (state.sweeping > 0.3 && state.swishTimer <= 0) {
        state.swishTimer = 0.28;
        playSweepSwish(state.sweeping);
      }
      updateSlideRumble(stoneSpeed(stone));
    } else {
      state.sweeping = 0;
    }

    const events = [];
    const subSteps = 3;
    for (let i = 0; i < subSteps; i++) {
      stepStones(state.stones, dt / subSteps, state.sweeping, state.slidingStoneId, events);
    }
    for (const event of events) {
      if (event.type === 'clack') playClack(event.strength);
    }
    if (!anyStoneMoving(state.stones)) settleShot();
  }
}

// ---- drawing ---------------------------------------------------------------------------

function draw(time) {
  ctx.drawImage(buildSheetCanvas(), 0, 0);
  drawBrushTrail(ctx, state.brushTrail);

  if (state.phase === 'aim') {
    // The stone waiting in the hack.
    const waiting = makeStone(PLAYER, SHEET.hackX, SHEET.centerY);
    waiting.handleAngle = state.turn * 0.7;
    drawStone(ctx, waiting, true);
    drawAimGhost(ctx, state);
  }

  const counting = state.phase === 'endSummary' || state.phase === 'gameOver' ? countingStoneIds(state.stones) : new Set();
  for (const stone of state.stones) {
    if (stone.inPlay) drawStone(ctx, stone, counting.has(stone.id));
  }

  if (state.phase === 'sliding') {
    const stone = state.stones.find((s) => s.id === state.slidingStoneId);
    if (stone && stone.inPlay && stoneSpeed(stone) > 12) {
      drawSweepers(ctx, stone, state.sweeping, time);
    }
  }

  drawHud(ctx, state);
  drawBottomBar(ctx, state);

  if (state.phase === 'menu') drawMenu();
  if (state.phase === 'endSummary') drawEndSummary();
  if (state.phase === 'gameOver') drawGameOver();
  if (state.help) drawHelp();
  if (state.paused) drawOverlayPanel(ctx, 'Paused', [{ text: 'Press P to keep curling.' }]);

  drawButtons(ctx, state.buttons, input.mouse);
}

function drawMenu() {
  ctx.fillStyle = 'rgba(10,17,25,0.66)';
  ctx.fillRect(0, 88, VIEW.width, 544);
  const x = 300;
  const y = 138;
  const w = 680;
  const h = 452;
  ctx.fillStyle = '#14222f';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#f2a33c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6e3c2';
  ctx.font = 'bold 42px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Pebble & Lantern Curling', VIEW.width / 2, y + 62);
  ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffb3a3';
  ctx.fillText('You skip the Cinder Reds against the Glacier Blues.', VIEW.width / 2, y + 100);
  ctx.fillStyle = '#d7e6f2';
  ctx.fillText('Draw to the button, guard your shot stone, take theirs out —', VIEW.width / 2, y + 130);
  ctx.fillText('and sweep like the lantern light depends on it.', VIEW.width / 2, y + 158);
  ctx.fillStyle = '#f2a33c';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('DIFFICULTY', VIEW.width / 2, 322);
  ctx.fillText('MATCH LENGTH', VIEW.width / 2, 390);
}

function drawEndSummary() {
  const result = state.endResult;
  const lines = [];
  if (!result || result.team === -1) {
    lines.push({ text: `End ${state.end} is blank — nobody counts.` });
    lines.push({ text: `${TEAMS[state.hammer].name} keep the hammer.` });
  } else {
    lines.push({
      text: `${TEAMS[result.team].name} count ${result.points} — dashed stones are scoring.`,
      colour: result.team === 0 ? '#ffb3a3' : '#a9d2ff',
    });
    lines.push({ text: `Score: Reds ${state.score[0]} — ${state.score[1]} Blues · hammer to ${TEAMS[state.hammer].name}.` });
  }
  if (state.end >= state.totalEnds && state.score[0] === state.score[1]) {
    lines.push({ text: 'All tied — an extra end decides it!', colour: '#f2a33c' });
  }
  drawOverlayPanel(ctx, `End ${state.end} complete`, lines);
  drawShotLog(ctx, state);
}

function drawGameOver() {
  drawShotLog(ctx, state);
  const winner = state.score[0] > state.score[1] ? 0 : 1;
  drawOverlayPanel(ctx, winner === PLAYER ? 'Reds win the lantern!' : 'Blues take the lantern', [
    {
      text: `Final score — Cinder Reds ${state.score[0]} : ${state.score[1]} Glacier Blues`,
      colour: winner === 0 ? '#ffb3a3' : '#a9d2ff',
    },
    { text: winner === PLAYER ? 'The rink lights burn red tonight. Well swept, skip.' : 'The fjord ice favours blue tonight. Run it back?' },
  ]);
}

function drawHelp() {
  drawOverlayPanel(ctx, 'How to play', [
    { text: 'Mouse aims at the house · A/D choose the turn (curl direction)' },
    { text: 'Hold click or Space to charge the weight meter, release to deliver' },
    { text: 'Keys 1–4 arm Guard / Draw / Hit & roll / Take-out presets' },
    { text: 'While your stone slides: wiggle the mouse or hold to SWEEP —' },
    { text: 'sweeping makes it run farther and straighter' },
    { text: 'Closest stone to the button scores; count every stone nearer' },
    { text: 'than their best. Hammer = last stone, passes to the team scored on.' },
    { text: 'Early guards are protected (free guard zone). Hogged stones are pulled.' },
    { text: 'P pause · R restart match · M mute · H this help' },
  ]);
}

// ---- scenes: menu backdrop and deterministic screenshot setups --------------------------

function placeStone(team, x, y, handleAngle = 0.5) {
  const stone = makeStone(team, x, y);
  stone.handleAngle = handleAngle;
  state.stones.push(stone);
  return stone;
}

function setupMenuScene() {
  state.stones = [];
  placeStone(0, SHEET.teeX - 18, SHEET.centerY - 26, -0.6);
  placeStone(1, SHEET.teeX + 34, SHEET.centerY + 30, 0.8);
  placeStone(0, SHEET.teeX - 120, SHEET.centerY + 44, 0.2);
  placeStone(1, 892, SHEET.centerY - 8, 1.1);
  state.end = 1;
  state.score = [0, 0];
  state.thrown = [0, 0];
  state.hammer = CPU;
  state.turnTeam = PLAYER;
  setMessage('Welcome to the Pebble & Lantern Rink', 'Pick a difficulty and match length, then play.');
}

// Screenshot scenes (?shot=cover|aim|sweep|score&seed=1): real game states,
// arranged deterministically and frozen, rendered by the game's own code.
function setupShotScene(name) {
  const seeded = makeSeededRandom(1);
  void seeded;
  state.frozen = true;
  state.totalEnds = 8;
  state.end = 5;
  state.score = [4, 3];
  state.endScores = [
    [2, 0, 1, 1, null, null, null, null, null, null, null, null],
    [0, 2, 0, 1, null, null, null, null, null, null, null, null],
  ];
  state.hammer = PLAYER;
  state.stones = [];
  state.shotLog = [
    { team: 1, text: '1. BLU guard — stands as a guard' },
    { team: 0, text: '2. RED draw — rests in the house' },
    { team: 1, text: '3. BLU draw — rests in the house' },
    { team: 0, text: '4. RED hit & roll — rests in the house' },
    { team: 1, text: '5. BLU take-out — through the house' },
    { team: 0, text: '6. RED guard — stands as a guard' },
    { team: 1, text: '7. BLU freeze — rests in the house' },
    { team: 0, text: '8. RED draw — rests in the house' },
  ];

  if (name === 'cover' || name === 'sweep') {
    // Mid-end: both colours counting in the house, a red draw being swept in.
    placeStone(1, SHEET.teeX + 6, SHEET.centerY - 8, 0.9); // blue shot stone
    placeStone(0, SHEET.teeX - 42, SHEET.centerY + 30, -0.5);
    placeStone(0, SHEET.teeX + 58, SHEET.centerY - 52, 0.3);
    placeStone(1, SHEET.teeX - 78, SHEET.centerY - 64, 1.4);
    placeStone(1, SHEET.teeX + 96, SHEET.centerY + 44, -0.2);
    placeStone(0, 916, SHEET.centerY - 44, 0.7); // red guard
    placeStone(1, 894, SHEET.centerY + 72, 1.9); // blue guard
    const sliding = placeStone(0, name === 'cover' ? 798 : 856, SHEET.centerY + 16, -0.9);
    sliding.vx = 215;
    sliding.vy = -14;
    sliding.spin = 1;
    state.slidingStoneId = sliding.id;
    state.phase = 'sliding';
    state.turnTeam = PLAYER;
    state.thrown = [5, 4];
    state.sweeping = 0.92;
    state.power = 0.35;
    state.powerLabel = '· Draw weight';
    // A visible brush trail behind the brushes.
    for (let i = 0; i < 14; i++) {
      const back = i * 26;
      for (const side of [-1, 1]) {
        state.brushTrail.push({
          x: sliding.x + 38 - back,
          y: sliding.y - 2 + side * 13 + Math.sin(i * 1.3 + side) * 5,
          angle: -0.06,
          sway: Math.sin(i * 2 + side),
          age: i * 0.16,
        });
      }
    }
    setMessage(
      name === 'cover' ? 'End 5 — Reds sweeping the draw in!' : 'SWEEP! Hard!',
      'Sweeping stretches the run and straightens the curl — blue holds shot stone.',
    );
  } else if (name === 'aim') {
    placeStone(1, SHEET.teeX + 34, SHEET.centerY + 42, 0.9);
    placeStone(0, SHEET.teeX - 56, SHEET.centerY + 52, -0.4);
    placeStone(1, 896, SHEET.centerY + 64, 1.2);
    placeStone(0, SHEET.teeX + 84, SHEET.centerY + 58, 0.1);
    state.phase = 'aim';
    state.turnTeam = PLAYER;
    state.thrown = [3, 3];
    state.turn = 1;
    state.aimAngle = Math.atan2(-58, SHEET.teeX - SHEET.hackX);
    state.power = WEIGHTS[1].fraction;
    state.powerLabel = '· Draw preset — click or Space to deliver';
    const sim = simulateDelivery(state.stones, PLAYER, state.aimAngle, deliverySpeedForFraction(state.power), state.turn, 0);
    state.ghostPath = sim.path;
    setMessage('Your throw — stone 4 of 8', 'Aim with the mouse, A/D for turn, hold click to set weight, release to deliver.');
  } else if (name === 'score') {
    placeStone(0, SHEET.teeX - 12, SHEET.centerY - 16, -0.6);
    placeStone(0, SHEET.teeX + 40, SHEET.centerY + 34, 0.4);
    placeStone(0, SHEET.teeX - 66, SHEET.centerY + 52, 1.1);
    placeStone(1, SHEET.teeX + 88, SHEET.centerY - 40, 0.9);
    placeStone(1, SHEET.teeX - 104, SHEET.centerY - 58, -0.3);
    placeStone(1, 902, SHEET.centerY + 20, 1.7);
    state.phase = 'endSummary';
    state.turnTeam = PLAYER;
    state.thrown = [8, 8];
    state.endResult = { team: 0, points: 3 };
    state.endScores[0][4] = 3;
    state.endScores[1][4] = 0;
    state.score = [7, 3];
    state.hammer = CPU;
    setMessage('Cinder Reds score 3 in end 5!', 'Hammer passes to Glacier Blues.');
  }
  refreshButtons();
}

// ---- boot --------------------------------------------------------------------------------

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  setupShotScene(shotName);
} else {
  setupMenuScene();
  refreshButtons();
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt, now / 1000);
  draw(state.frozen ? 0.42 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

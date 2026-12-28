// All drawing: the pebbled sheet and house, granite stones with coloured handles,
// the two sweepers and their brush trail, and the curling scoreboard HUD.

import { SHEET, STONE_RADIUS, TEAMS, VIEW, WEIGHTS, makeSeededRandom } from './config.js';
import { distanceToTee, isInHouse } from './physics.js';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
let sheetCanvas = null;

// ---- the static sheet, painted once -------------------------------------------

export function buildSheetCanvas() {
  if (sheetCanvas) return sheetCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const random = makeSeededRandom(20261229);

  // Rink surround: dark hall floor, then wooden boards.
  ctx.fillStyle = '#17222e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const wood = ctx.createLinearGradient(0, 88, 0, 632);
  wood.addColorStop(0, '#8a5a33');
  wood.addColorStop(0.5, '#a06a3c');
  wood.addColorStop(1, '#7c4f2b');
  ctx.fillStyle = wood;
  roundRect(ctx, 18, 88, VIEW.width - 36, 544, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,35,15,0.55)';
  ctx.lineWidth = 2;
  for (let x = 60; x < VIEW.width - 30; x += 86) {
    ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, 630); ctx.stroke();
  }

  // Ice.
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.55, '#eef7fc');
  ice.addColorStop(1, '#e2f0f8');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  // Pebble: thousands of tiny frozen droplets catching the light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.left + random() * (SHEET.right - SHEET.left);
    const y = SHEET.top + random() * (SHEET.bottom - SHEET.top);
    const r = 0.7 + random() * 1.7;
    ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,215,0.35)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Faint skate scuffs and old slide paths.
  ctx.strokeStyle = 'rgba(170,205,228,0.35)';
  ctx.lineWidth = 7;
  for (let i = 0; i < 9; i++) {
    const y = SHEET.centerY + (random() - 0.5) * 300;
    ctx.beginPath();
    ctx.moveTo(SHEET.hackX, SHEET.centerY);
    ctx.quadraticCurveTo(640, y, SHEET.teeX + (random() - 0.5) * 120, y + (random() - 0.5) * 60);
    ctx.stroke();
  }

  drawHouse(ctx);
  drawSheetLines(ctx);
  drawHack(ctx);
  drawBoardAds(ctx);

  ctx.strokeStyle = '#5d3d20';
  ctx.lineWidth = 3;
  roundRect(ctx, 18, 88, VIEW.width - 36, 544, 14);
  ctx.stroke();
  sheetCanvas = canvas;
  return canvas;
}

function drawHouse(ctx) {
  const { teeX, centerY, ringRadii, buttonRadius } = SHEET;
  const ringColours = ['#2b6cb8', '#f4f9fc', '#c93a2e', '#f4f9fc'];
  const radii = [...ringRadii, buttonRadius + 13];
  radii.forEach((radius, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(teeX, centerY, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,90,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  // The button itself, painted lantern-amber for our rink.
  ctx.fillStyle = '#f2a33c';
  ctx.beginPath(); ctx.arc(teeX, centerY, buttonRadius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,10,0.6)';
  ctx.stroke();
}

function drawSheetLines(ctx) {
  ctx.lineWidth = 3;
  // Centre line.
  ctx.strokeStyle = 'rgba(43,108,184,0.55)';
  ctx.beginPath(); ctx.moveTo(SHEET.left, SHEET.centerY); ctx.lineTo(SHEET.right, SHEET.centerY); ctx.stroke();
  // Tee line through the house.
  ctx.strokeStyle = 'rgba(43,108,184,0.8)';
  ctx.beginPath(); ctx.moveTo(SHEET.teeX, SHEET.top); ctx.lineTo(SHEET.teeX, SHEET.bottom); ctx.stroke();
  // Hog lines, bold red.
  ctx.strokeStyle = '#c93a2e';
  ctx.lineWidth = 7;
  for (const x of [SHEET.nearHogX, SHEET.farHogX]) {
    ctx.beginPath(); ctx.moveTo(x, SHEET.top); ctx.lineTo(x, SHEET.bottom); ctx.stroke();
  }
  // Back line.
  ctx.strokeStyle = 'rgba(43,108,184,0.8)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(SHEET.backLineX, SHEET.top); ctx.lineTo(SHEET.backLineX, SHEET.bottom); ctx.stroke();
  // Free guard zone shading between far hog and house.
  ctx.fillStyle = 'rgba(242,163,60,0.10)';
  ctx.fillRect(SHEET.farHogX, SHEET.top, SHEET.teeX - SHEET.houseRadius - SHEET.farHogX, SHEET.bottom - SHEET.top);
  ctx.fillStyle = 'rgba(140,90,20,0.75)';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('FREE GUARD ZONE', (SHEET.farHogX + SHEET.teeX - SHEET.houseRadius) / 2, SHEET.top + 36);
  ctx.fillText('HOG', SHEET.farHogX, SHEET.bottom - 24);
  ctx.fillText('BACK LINE', SHEET.backLineX, SHEET.top + 36);
}

function drawHack(ctx) {
  ctx.fillStyle = '#33424f';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centerY - 30, 16, 60, 5);
  ctx.fill();
  ctx.fillStyle = '#f2a33c';
  ctx.fillRect(SHEET.hackX - 22, SHEET.centerY - 4, 8, 8);
}

function drawBoardAds(ctx) {
  const ads = ['PEBBLE & LANTERN RINK', 'EMBER BAKERY', 'FJORD FERRY CO.', 'HOT COCOA — 2 COINS', 'LANTERN OIL & WICKS'];
  ctx.font = `bold 12.5px ${FONT}`;
  ctx.textAlign = 'center';
  ads.forEach((ad, i) => {
    const x = 170 + i * 240;
    ctx.fillStyle = i % 2 ? '#f6e3c2' : '#cfe6f5';
    roundRect(ctx, x - 108, SHEET.top - 17, 216, 15, 3); ctx.fill();
    roundRect(ctx, x - 108, SHEET.bottom + 3, 216, 15, 3); ctx.fill();
    ctx.fillStyle = '#3a2c1c';
    ctx.fillText(ad, x, SHEET.top - 5);
    ctx.fillText(ads[(i + 2) % ads.length], x, SHEET.bottom + 15);
  });
}

// ---- stones, sweepers, brush trail ---------------------------------------------

export function drawStone(ctx, stone, highlight = false) {
  const team = TEAMS[stone.team];
  // Shadow.
  ctx.fillStyle = 'rgba(40,70,95,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, STONE_RADIUS, STONE_RADIUS * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const granite = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_RADIUS);
  granite.addColorStop(0, '#f2f4f6');
  granite.addColorStop(0.65, '#c9d2d9');
  granite.addColorStop(1, '#8d9aa5');
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(50,65,80,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Coloured band over a pale granite crown.
  ctx.strokeStyle = team.stone;
  ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS - 4.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#e8edf1';
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS - 8, 0, Math.PI * 2); ctx.fill();
  // Handle: a gooseneck bar rotated by the stone's turn.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.handleAngle);
  ctx.fillStyle = team.stoneDark;
  roundRect(ctx, -11, -4.5, 22, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -11, -4.5, 15, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(7, 0, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = '#f2a33c';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_RADIUS + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// The polished streaks the brushes leave on the pebble.
export function drawBrushTrail(ctx, trail) {
  for (const mark of trail) {
    const fade = Math.max(0, 1 - mark.age / 2.6);
    if (fade <= 0) continue;
    ctx.fillStyle = `rgba(96,168,220,${0.42 * fade})`;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y, 30, 11, mark.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.55 * fade})`;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y, 24, 6, mark.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(52,120,180,${0.65 * fade})`;
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(mark.x - 20, mark.y + i * 4);
      ctx.lineTo(mark.x + 20, mark.y + i * 4 + mark.sway * 3);
      ctx.stroke();
    }
  }
}

// Two sweepers working the ice just ahead of the sliding stone.
export function drawSweepers(ctx, stone, effort, time) {
  if (!stone) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  const dirX = speed > 1 ? stone.vx / speed : 1;
  const dirY = speed > 1 ? stone.vy / speed : 0;
  const perpX = -dirY;
  const perpY = dirX;
  const team = TEAMS[stone.team];

  for (const side of [-1, 1]) {
    const brushX = stone.x + dirX * (STONE_RADIUS + 20) + perpX * side * 13;
    const brushY = stone.y + dirY * (STONE_RADIUS + 20) + perpY * side * 13;
    const sway = Math.sin(time * 16 + side * 1.7) * (4 + effort * 9);
    const bodyX = brushX + perpX * side * 34 + dirX * 6;
    const bodyY = brushY + perpY * side * 34 + dirY * 6;

    // Brush shaft and head, scrubbing side to side.
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bodyX, bodyY);
    ctx.lineTo(brushX + perpX * sway, brushY + perpY * sway);
    ctx.stroke();
    ctx.save();
    ctx.translate(brushX + perpX * sway, brushY + perpY * sway);
    ctx.rotate(Math.atan2(dirY, dirX));
    ctx.fillStyle = team.stone;
    roundRect(ctx, -5, -17, 10, 34, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -14; i <= 14; i += 5) ctx.fillRect(3, i, 5, 2.4);
    ctx.restore();

    // Sweeper from above: team jacket, head, swinging arms.
    ctx.fillStyle = 'rgba(40,70,95,0.28)';
    ctx.beginPath(); ctx.ellipse(bodyX + 3, bodyY + 5, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.banner;
    ctx.beginPath(); ctx.ellipse(bodyX, bodyY, 15, 12, Math.atan2(dirY, dirX), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.stone;
    ctx.beginPath(); ctx.ellipse(bodyX, bodyY, 15, 6, Math.atan2(dirY, dirX), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8b98d';
    ctx.beginPath(); ctx.arc(bodyX - dirX * 3, bodyY - dirY * 3, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath(); ctx.arc(bodyX - dirX * 5, bodyY - dirY * 5, 6.4, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- HUD ------------------------------------------------------------------------

export function drawHud(ctx, state) {
  // Top bar.
  ctx.fillStyle = '#101a24';
  ctx.fillRect(0, 0, VIEW.width, 88);
  ctx.fillStyle = '#f2a33c';
  ctx.fillRect(0, 86, VIEW.width, 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6e3c2';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('PEBBLE & LANTERN', 22, 32);
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('CURLING CLUB', 22, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(`END ${state.end} / ${state.totalEnds}`, 22, 80);

  drawScoreboard(ctx, state);
  drawStonesRemaining(ctx, state);
}

function drawScoreboard(ctx, state) {
  const x0 = 268;
  const labelW = 202;
  const colW = state.totalEnds > 6 ? 34 : 44;
  const totalW = 58;
  const width = labelW + colW * state.totalEnds + totalW;
  const y0 = 5;
  const rowH = 24;

  ctx.fillStyle = '#1b2a3a';
  roundRect(ctx, x0, y0, width, rowH * 3 + 6, 8);
  ctx.fill();
  ctx.strokeStyle = '#3d5a76';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText('SCORE', x0 + labelW / 2, y0 + 16);
  for (let e = 0; e < state.totalEnds; e++) {
    ctx.fillStyle = e + 1 === state.end ? '#f2a33c' : '#9fc3dd';
    ctx.fillText(String(e + 1), x0 + labelW + colW * e + colW / 2, y0 + 16);
  }
  ctx.fillStyle = '#f6e3c2';
  ctx.fillText('TOTAL', x0 + labelW + colW * state.totalEnds + totalW / 2, y0 + 16);

  TEAMS.forEach((team, t) => {
    const y = y0 + rowH * (t + 1) + 17;
    ctx.fillStyle = team.banner;
    roundRect(ctx, x0 + 5, y - 17, labelW - 10, rowH - 2, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(team.name, x0 + 14, y);
    // Hammer badge: last stone of the end.
    if (state.hammer === t) {
      const hx = x0 + labelW - 66;
      ctx.fillStyle = '#f2a33c';
      roundRect(ctx, hx, y - 16, 60, 19, 9);
      ctx.fill();
      ctx.fillStyle = '#2a1c08';
      ctx.font = `bold 10.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('HAMMER', hx + 37, y - 2);
      drawHammerIcon(ctx, hx + 9, y - 6);
    }
    ctx.textAlign = 'center';
    ctx.font = `bold 17px ${FONT}`;
    for (let e = 0; e < state.totalEnds; e++) {
      const value = state.endScores[t][e];
      ctx.fillStyle = value === null || value === undefined ? '#46617c' : '#ffffff';
      ctx.fillText(value === null || value === undefined ? '·' : String(value), x0 + labelW + colW * e + colW / 2, y);
    }
    ctx.fillStyle = '#f2a33c';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(String(state.score[t]), x0 + labelW + colW * state.totalEnds + totalW / 2, y + 1);
  });
}

function drawHammerIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#2a1c08';
  ctx.fillRect(-1.6, -2, 3.2, 10);
  ctx.fillRect(-6, -7, 12, 5.5);
  ctx.restore();
}

function drawStonesRemaining(ctx, state) {
  const x0 = 1006;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('STONES LEFT THIS END', x0, 24);
  TEAMS.forEach((team, t) => {
    const y = 44 + t * 30;
    ctx.fillStyle = team.stone;
    ctx.beginPath(); ctx.arc(x0 + 8, y - 5, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(team.short, x0 + 22, y);
    const left = 8 - state.thrown[t];
    for (let i = 0; i < 8; i++) {
      const sx = x0 + 66 + i * 23;
      ctx.globalAlpha = i < left ? 1 : 0.18;
      ctx.fillStyle = '#d7e2ea';
      ctx.beginPath(); ctx.arc(sx, y - 5, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = team.stone;
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(sx, y - 5, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (state.turnTeam === t && (state.phase === 'aim' || state.phase === 'sliding' || state.phase === 'cpuWait')) {
      ctx.fillStyle = '#f2a33c';
      ctx.beginPath();
      ctx.moveTo(x0 - 14, y - 13);
      ctx.lineTo(x0 - 4, y - 6);
      ctx.lineTo(x0 - 14, y + 1);
      ctx.closePath();
      ctx.fill();
    }
  });
}

// Bottom bar: turn message, weight meter, sweep meter, controls hint.
export function drawBottomBar(ctx, state) {
  ctx.fillStyle = '#101a24';
  ctx.fillRect(0, 632, VIEW.width, VIEW.height - 632);
  ctx.fillStyle = '#f2a33c';
  ctx.fillRect(0, 632, VIEW.width, 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(state.message || '', 22, 662);
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `14px ${FONT}`;
  ctx.fillText(state.subMessage || '', 22, 688);
  ctx.fillStyle = '#6d8aa5';
  ctx.font = `12.5px ${FONT}`;
  ctx.fillText('Mouse aim · A/D turn · hold = weight, release = deliver · sweep: wiggle/hold · 1-4 weights · P/R/M/H', 22, 712);

  drawWeightMeter(ctx, state);
  if (state.phase === 'sliding') drawSweepMeter(ctx, state);
}

function drawWeightMeter(ctx, state) {
  const x = 806;
  const y = 648;
  const w = 452;
  const h = 18;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText(`WEIGHT ${state.powerLabel || ''}`, x, y - 8);
  const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
  gradient.addColorStop(0, '#3f9e63');
  gradient.addColorStop(0.45, '#f2c33c');
  gradient.addColorStop(0.75, '#e07b2a');
  gradient.addColorStop(1, '#c93a2e');
  ctx.fillStyle = '#22364a';
  roundRect(ctx, x, y, w, h, 6); ctx.fill();
  if (state.power !== null && state.power !== undefined) {
    ctx.fillStyle = gradient;
    roundRect(ctx, x, y, Math.max(10, w * state.power), h, 6); ctx.fill();
  }
  ctx.strokeStyle = '#3d5a76';
  roundRect(ctx, x, y, w, h, 6); ctx.stroke();
  // Named weight ticks.
  ctx.font = `bold 11.5px ${FONT}`;
  ctx.textAlign = 'center';
  for (const weight of WEIGHTS) {
    const tx = x + w * weight.fraction;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx, y); ctx.lineTo(tx, y + h); ctx.stroke();
    ctx.fillStyle = '#cfe6f5';
    const labelShift = weight.label === 'Guard' ? -22 : weight.label === 'Draw' ? 20 : 0;
    ctx.fillText(`${weight.key} ${weight.label}`, tx + labelShift, y + h + 15);
  }
}

function drawSweepMeter(ctx, state) {
  const x = 806;
  const y = 702;
  const w = 452;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('SWEEP!', x, y + 4);
  ctx.fillStyle = '#22364a';
  roundRect(ctx, x + 62, y - 9, w - 62, 14, 5); ctx.fill();
  ctx.fillStyle = '#57b6e8';
  if (state.sweeping > 0.02) {
    roundRect(ctx, x + 62, y - 9, Math.max(8, (w - 62) * state.sweeping), 14, 5); ctx.fill();
  }
}

// Aim ghost: the predicted curling path and where the stone would rest.
export function drawAimGhost(ctx, state) {
  if (!state.ghostPath || state.ghostPath.length < 2) return;
  ctx.strokeStyle = 'rgba(242,163,60,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 8]);
  ctx.beginPath();
  state.ghostPath.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const rest = state.ghostPath[state.ghostPath.length - 1];
  ctx.strokeStyle = 'rgba(242,163,60,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(rest.x, rest.y, STONE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rest.x - 8, rest.y); ctx.lineTo(rest.x + 8, rest.y);
  ctx.moveTo(rest.x, rest.y - 8); ctx.lineTo(rest.x, rest.y + 8);
  ctx.stroke();
  // Turn indicator near the hack.
  ctx.fillStyle = '#7e4d10';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  const turnText = state.turn > 0 ? 'turn ↷ curls down' : 'turn ↶ curls up';
  ctx.fillText(turnText, SHEET.hackX + 66, SHEET.centerY - 52);
}

// Shot log panel used on the end-summary screenshot and between ends.
export function drawShotLog(ctx, state) {
  const x = 36;
  const y = 132;
  const w = 330;
  const lines = state.shotLog.slice(-9);
  ctx.fillStyle = 'rgba(16,26,36,0.88)';
  roundRect(ctx, x, y, w, 40 + lines.length * 24, 10);
  ctx.fill();
  ctx.strokeStyle = '#f2a33c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6e3c2';
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText(`END ${state.end} — SHOT LOG`, x + 16, y + 28);
  ctx.font = `14.5px ${FONT}`;
  lines.forEach((line, i) => {
    ctx.fillStyle = line.team === 0 ? '#ffb3a3' : '#a9d2ff';
    ctx.fillText(line.text, x + 16, y + 56 + i * 24);
  });
}

export function drawButtons(ctx, buttons, mouse) {
  for (const button of buttons) {
    const hover = mouse && mouse.x >= button.x && mouse.x <= button.x + button.w && mouse.y >= button.y && mouse.y <= button.y + button.h;
    ctx.fillStyle = button.selected ? '#f2a33c' : hover ? '#2c4a66' : '#1b2a3a';
    roundRect(ctx, button.x, button.y, button.w, button.h, 9);
    ctx.fill();
    ctx.strokeStyle = button.selected ? '#ffe1ae' : '#3d5a76';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = button.selected ? '#2a1c08' : '#ffffff';
    ctx.font = `bold ${button.fontSize || 18}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 6);
  }
}

export function drawOverlayPanel(ctx, title, lines) {
  ctx.fillStyle = 'rgba(10,17,25,0.72)';
  ctx.fillRect(0, 88, VIEW.width, 544);
  const w = 640;
  const h = 120 + lines.length * 30;
  const x = (VIEW.width - w) / 2;
  const y = 360 - h / 2;
  ctx.fillStyle = '#14222f';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#f2a33c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6e3c2';
  ctx.font = `bold 38px ${FONT}`;
  ctx.fillText(title, VIEW.width / 2, y + 58);
  ctx.font = `19px ${FONT}`;
  lines.forEach((line, i) => {
    ctx.fillStyle = line.colour || '#d7e6f2';
    ctx.fillText(line.text, VIEW.width / 2, y + 104 + i * 30);
  });
  return { x, y, w, h };
}

export function countingStoneIds(stones) {
  const inHouse = stones.filter(isInHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (inHouse.length === 0) return new Set();
  const winner = inHouse[0].team;
  const ids = new Set();
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    ids.add(stone.id);
  }
  return ids;
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

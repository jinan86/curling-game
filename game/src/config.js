// Pebble & Lantern Curling — sheet geometry, team colours and tuning constants.
// The sheet runs left to right: hack on the left, house on the right, seen from above.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 36,
  right: 1244,
  top: 118,
  bottom: 602,
  centerY: 360,
  hackX: 118,
  nearHogX: 318,
  farHogX: 812,
  teeX: 1046,
  backLineX: 1186,
  houseRadius: 132, // the 12-foot ring
  ringRadii: [132, 88, 44], // 12 ft, 8 ft, 4 ft
  buttonRadius: 15,
};

export const STONE_RADIUS = 17;
export const STONES_PER_END = 8;

export const TEAMS = [
  {
    id: 0,
    name: 'Cinder Reds',
    short: 'RED',
    stone: '#d93a2b',
    stoneDark: '#9c2115',
    handle: '#ff7a5c',
    banner: '#7e1d12',
  },
  {
    id: 1,
    name: 'Glacier Blues',
    short: 'BLU',
    stone: '#2266c9',
    stoneDark: '#14407f',
    handle: '#6db3ff',
    banner: '#123a6e',
  },
];

// Ice physics tuning, in pixels and seconds.
export const ICE = {
  friction: 62, // px/s^2 of sliding deceleration on unswept ice
  curlStrength: 16, // lateral acceleration scale; grows as the stone slows
  sweepFrictionFactor: 0.88, // sweeping melts a film: less friction, longer run
  sweepCurlFactor: 0.42, // ...and the stone runs straighter
  restitution: 0.93, // stone-on-stone bounciness
  stopSpeed: 4, // below this a stone is at rest
  minDeliverySpeed: 190,
  maxDeliverySpeed: 640,
};

// Named weights on the power meter, as fractions of the delivery range.
export const WEIGHTS = [
  { key: '1', label: 'Guard', fraction: 0.27 },
  { key: '2', label: 'Draw', fraction: 0.35 },
  { key: '3', label: 'Hit & roll', fraction: 0.56 },
  { key: '4', label: 'Take-out', fraction: 0.82 },
];

export const DIFFICULTIES = {
  easy: { label: 'Easy', aimError: 0.011, weightError: 26, sweepSkill: 0.25 },
  club: { label: 'Club', aimError: 0.005, weightError: 13, sweepSkill: 0.6 },
  championship: { label: 'Championship', aimError: 0.0022, weightError: 6, sweepSkill: 0.9 },
};

export function deliverySpeedForFraction(fraction) {
  return ICE.minDeliverySpeed + fraction * (ICE.maxDeliverySpeed - ICE.minDeliverySpeed);
}

export function fractionForDeliverySpeed(speed) {
  return (speed - ICE.minDeliverySpeed) / (ICE.maxDeliverySpeed - ICE.minDeliverySpeed);
}

// Deterministic little PRNG so pebble texture and screenshot scenes never change.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function gaussian(random) {
  // Box–Muller, one sample.
  const u = Math.max(random(), 1e-9);
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

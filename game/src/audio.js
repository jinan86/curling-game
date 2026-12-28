// Synthesised rink sounds with WebAudio: no audio files, everything is generated.
// A low rumble while a stone slides, granite clacks, brush swishes, a score chime.

let context = null;
let muted = false;
let rumbleNodes = null;

export function ensureAudio() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

export function setMuted(value) {
  muted = value;
  if (muted) stopSlideRumble();
}

export function isMuted() {
  return muted;
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Continuous pebbled-ice rumble; call updateSlideRumble(speed) each frame.
export function startSlideRumble() {
  const ctx = ensureAudio();
  if (!ctx || muted || rumbleNodes) return;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, 2);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  rumbleNodes = { source, filter, gain };
}

export function updateSlideRumble(speed) {
  if (!rumbleNodes || !context) return;
  const level = muted ? 0 : Math.min(0.16, speed / 2600);
  rumbleNodes.gain.gain.setTargetAtTime(level, context.currentTime, 0.08);
  rumbleNodes.filter.frequency.setTargetAtTime(240 + speed * 1.1, context.currentTime, 0.1);
}

export function stopSlideRumble() {
  if (!rumbleNodes || !context) return;
  const nodes = rumbleNodes;
  rumbleNodes = null;
  nodes.gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
  setTimeout(() => { try { nodes.source.stop(); } catch { /* already stopped */ } }, 220);
}

// Granite on granite: a short bright knock whose pitch rises with the hit.
export function playClack(strength) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1150 + strength * 900, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.05 + strength * 0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.14);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.05);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2400;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(strength * 0.12, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
  noise.connect(hp).connect(noiseGain).connect(ctx.destination);
  noise.start(now);
}

// One brush stroke across the pebble.
export function playSweepSwish(intensity) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.16);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(900, now);
  band.frequency.linearRampToValueAtTime(1700, now + 0.12);
  band.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.03 + intensity * 0.09, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  noise.connect(band).connect(gain).connect(ctx.destination);
  noise.start(now);
}

// Two soft bells when an end is scored; a lower pair for a blank.
export function playScoreChime(scored) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const notes = scored ? [784, 1047] : [523, 392];
  notes.forEach((freq, i) => {
    const now = ctx.currentTime + i * 0.16;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.75);
  });
}

export function playUiTick() {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 660;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.09);
}

// Soccer Strike — synthesised sounds with WebAudio, no audio files.
// Kick thump, bounce, trap tick, referee whistle, crowd cheer and goal horn
// are all built from oscillators and filtered noise at run time.

let ctx = null;
let noiseBuffer = null;
let crowdGain = null;
let crowdSource = null;
let muted = false;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  ctx = new AudioContext();
  // One shared noise buffer for kicks, whistles and the crowd bed.
  const len = ctx.sampleRate * 1.2;
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  // The crowd bed: looped noise through a band-pass, gain follows excitement.
  crowdSource = ctx.createBufferSource();
  crowdSource.buffer = noiseBuffer;
  crowdSource.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 700;
  band.Q.value = 0.6;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.0;
  crowdSource.connect(band);
  band.connect(crowdGain);
  crowdGain.connect(ctx.destination);
  crowdSource.start();
  return ctx;
}

// Call from the first user gesture so the browser allows audio.
export function unlockAudio() {
  ensureContext();
}

export function setMuted(value) {
  muted = value;
  if (crowdGain) crowdGain.gain.value = 0;
}

function noiseBurst(when, duration, filterFreq, volume) {
  const c = ensureContext();
  if (!c || muted) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  src.start(when);
  src.stop(when + duration + 0.05);
}

function tone(when, freq, duration, type, volume, slideTo) {
  const c = ensureContext();
  if (!c || muted) return;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, when + duration);
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(when);
  osc.stop(when + duration + 0.05);
}

export function playKick(power) {
  const c = ensureContext();
  if (!c || muted) return;
  const now = c.currentTime;
  tone(now, 150, 0.12, 'sine', 0.5 * power + 0.2, 55);
  noiseBurst(now, 0.06, 900, 0.25 * power);
}

export function playBounce() {
  const c = ensureContext();
  if (!c || muted) return;
  tone(c.currentTime, 220, 0.06, 'sine', 0.12, 140);
}

export function playTrap() {
  const c = ensureContext();
  if (!c || muted) return;
  noiseBurst(c.currentTime, 0.04, 1600, 0.1);
}

function whistleBlast(duration) {
  const c = ensureContext();
  if (!c || muted) return;
  const now = c.currentTime;
  // A pea whistle is two detuned square waves trilling.
  for (const f of [2350, 2510]) {
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(f, now);
    const lfo = c.createOscillator();
    lfo.frequency.value = 28;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
    gain.gain.setValueAtTime(0.07, now + duration - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
    lfo.start(now);
    lfo.stop(now + duration + 0.05);
  }
}

export function playWhistle(long) {
  if (long) {
    whistleBlast(0.35);
    setTimeout(() => whistleBlast(0.35), 420);
    setTimeout(() => whistleBlast(0.7), 840);
  } else {
    whistleBlast(0.4);
  }
}

export function playCheer() {
  const c = ensureContext();
  if (!c || muted) return;
  const now = c.currentTime;
  noiseBurst(now, 1.6, 1400, 0.4);
  noiseBurst(now + 0.1, 1.2, 2400, 0.2);
  tone(now, 392, 0.5, 'triangle', 0.1, 523);
}

export function playGoalHorn() {
  const c = ensureContext();
  if (!c || muted) return;
  const now = c.currentTime;
  for (const f of [220, 277, 330]) tone(now, f, 0.9, 'sawtooth', 0.06);
  tone(now, 110, 0.9, 'sine', 0.16, 110);
}

// The ambient crowd bed follows the world's excitement 0..1.
export function setCrowdLevel(level) {
  if (!ctx || muted || !crowdGain) return;
  const target = 0.015 + level * 0.05;
  crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
}

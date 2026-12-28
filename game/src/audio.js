// Synthesized rink sound: no audio files, everything is built from
// oscillators and filtered noise so the game stays a handful of static
// files. Granite rumble while a stone travels, a bright clack on contact,
// brush swish while sweeping, and a small crowd swell when an end is won.

let ctx = null;
let muted = false;
let rumbleGain = null;
let brushGain = null;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  rumbleGain = makeNoiseLoop(90, "lowpass", 0.0);
  brushGain = makeNoiseLoop(2400, "bandpass", 0.0);
}

function makeNoiseLoop(filterFreq, filterType, level) {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    // Brownish noise for rumble, whitened by the bandpass for brushes.
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = filterType === "lowpass" ? last * 3.2 : white * 0.5;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = level;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  return gain;
}

export function setMuted(value) {
  muted = value;
  if (muted) {
    setRumble(0);
    setBrush(0);
  }
}

export function isMuted() {
  return muted;
}

// speed in m/s of the fastest moving stone; sweep 0..1 brush intensity.
export function setRumble(speed) {
  if (!ctx || !rumbleGain) return;
  const level = muted ? 0 : Math.min(0.16, speed * 0.028);
  rumbleGain.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
}

export function setBrush(intensity) {
  if (!ctx || !brushGain) return;
  const level = muted ? 0 : intensity * 0.05;
  brushGain.gain.setTargetAtTime(level, ctx.currentTime, 0.05);
}

export function stoneClack(impact) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1900 + impact * 500, now);
  osc.frequency.exponentialRampToValueAtTime(700, now + 0.09);
  const gain = ctx.createGain();
  const peak = Math.min(0.32, 0.08 + impact * 0.16);
  gain.gain.setValueAtTime(peak, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

export function releaseWhoosh() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.25);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.32);
}

export function crowdSwell(big) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const length = ctx.sampleRate * (big ? 2.2 : 1.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / length;
    const envelope = Math.sin(Math.PI * Math.min(1, t * 1.15));
    data[i] = (Math.random() * 2 - 1) * envelope * 0.5;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = big ? 0.22 : 0.12;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(now);
}

export function uiClick() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "square";
  osc.frequency.value = 880;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.03, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.07);
}

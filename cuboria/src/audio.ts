/** Tiny procedural SFX via Web Audio — no asset files needed. */

let ctx: AudioContext | null = null;

function ac(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType,
  gain = 0.08,
  sweep = 0,
): void {
  const c = ac();
  const t0 = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur: number, gain = 0.05, filterFreq = 1200): void {
  const c = ac();
  const t0 = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(c.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export function unlockAudio(): void {
  try {
    ac();
  } catch {
    /* ignore */
  }
}

export function playDigHit(): void {
  noiseBurst(0.06, 0.07, 900);
  tone(180, 0.05, "triangle", 0.03, -80);
}

export function playBreak(): void {
  noiseBurst(0.12, 0.1, 700);
  tone(140, 0.1, "square", 0.04, -100);
  tone(90, 0.14, "sawtooth", 0.025, -50);
}

export function playPlace(): void {
  tone(220, 0.05, "triangle", 0.05, -40);
  noiseBurst(0.04, 0.04, 1400);
}

export function playPickup(): void {
  tone(520, 0.06, "sine", 0.05, 120);
  tone(780, 0.08, "sine", 0.035, 80);
}

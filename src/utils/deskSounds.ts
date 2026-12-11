/**
 * Small synthesized desk sounds (no audio files):
 *   - rub: leather / cloth sliding over leather, follows the drag speed
 *   - settle: a soft thud when a book lands on the pile
 */

type Ctx = AudioContext;
let shared: Ctx | null = null;

const getCtx = (): Ctx | null => {
  if (typeof window === 'undefined') return null;
  try {
    const AC =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!shared || shared.state === 'closed') shared = new AC();
    if (shared.state === 'suspended') void shared.resume().catch(() => {});
    return shared;
  } catch {
    return null;
  }
};

/** Brown-ish noise: rounder and warmer than white noise, closer to leather and cloth. */
const brownNoise = (ctx: Ctx, seconds: number) => {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.045 * white) / 1.045;
    // tiny grain "catches" like leather fibres
    const grain = Math.random() < 0.0016 ? (Math.random() * 2 - 1) * 0.9 : 0;
    d[i] = last * 3.2 + grain;
  }
  return buf;
};

export interface RubHandle {
  /** Pointer speed in px per ms (0 = still). */
  update: (speed: number) => void;
  stop: () => void;
}

/** Start a rubbing sound; call update() while dragging and stop() on release. */
export const startRub = (enabled: boolean): RubHandle => {
  const none: RubHandle = { update: () => {}, stop: () => {} };
  if (!enabled) return none;
  const ctx = getCtx();
  if (!ctx) return none;
  try {
    const src = ctx.createBufferSource();
    src.buffer = brownNoise(ctx, 2);
    src.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 520;
    band.Q.value = 0.8;

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 2200;
    shelf.gain.value = -8;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(band);
    band.connect(shelf);
    shelf.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    let stopped = false;
    return {
      update: (speed) => {
        if (stopped) return;
        const s = Math.min(1, Math.max(0, speed / 1.6));
        const t = ctx.currentTime;
        gain.gain.setTargetAtTime(0.02 + s * 0.32, t, 0.05);
        band.frequency.setTargetAtTime(420 + s * 520, t, 0.08);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        gain.gain.setTargetAtTime(0.0001, t, 0.06);
        window.setTimeout(() => {
          try {
            src.stop();
            src.disconnect();
          } catch {
            /* already stopped */
          }
        }, 320);
      },
    };
  } catch {
    return none;
  }
};

/** A soft thud of a book settling on the pile. */
export const playSettle = (enabled: boolean) => {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);

    // a short leather brush on landing
    const src = ctx.createBufferSource();
    src.buffer = brownNoise(ctx, 0.25);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 650;
    f.Q.value = 0.9;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(f);
    f.connect(g2);
    g2.connect(ctx.destination);
    src.start(t);
  } catch {
    /* sound is optional */
  }
};

import { Howl } from 'howler';

const RATE = 22050;

/** Renders a mono 16-bit WAV from a sample function and returns it as a data URI. */
function synth(seconds: number, fn: (t: number, k: number) => number): string {
  const n = Math.floor(seconds * RATE);
  const buf = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  buf.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVEfmt ');
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true);
  buf.setUint16(22, 1, true);
  buf.setUint32(24, RATE, true);
  buf.setUint32(28, RATE * 2, true);
  buf.setUint16(32, 2, true);
  buf.setUint16(34, 16, true);
  str(36, 'data');
  buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, fn(i / RATE, i / n)));
    buf.setInt16(44 + i * 2, v * 32767, true);
  }
  const bytes = new Uint8Array(buf.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

/** Sine sweep from f0 to f1 Hz with a decaying envelope. */
const sweep = (f0: number, f1: number, wave: 'sine' | 'square' = 'sine') => {
  let phase = 0;
  return (_t: number, k: number) => {
    phase += (2 * Math.PI * (f0 + (f1 - f0) * k)) / RATE;
    const s = wave === 'sine' ? Math.sin(phase) : Math.sign(Math.sin(phase)) * 0.6;
    return s * (1 - k) * (1 - k);
  };
};

const noise = (lowpass: number) => {
  let y = 0;
  return (_t: number, k: number) => {
    y += (Math.random() * 2 - 1 - y) * lowpass;
    return y * (1 - k) * 1.6;
  };
};

const mix =
  (...fns: ((t: number, k: number) => number)[]) =>
  (t: number, k: number) =>
    fns.reduce((s, f) => s + f(t, k), 0) / fns.length;

export type SfxName = 'shoot' | 'reflect' | 'burst' | 'break' | 'hit' | 'switch' | 'phase' | 'bomb' | 'life';

/** All sounds are synthesised at startup; there are no audio files. */
export class Sfx {
  muted = false;
  private sounds: Record<SfxName, Howl>;
  private lastTick: Partial<Record<SfxName, number>> = {};
  private static readonly GAP: Record<SfxName, number> = {
    shoot: 5, reflect: 3, burst: 4, break: 2, hit: 10, switch: 2, phase: 10, bomb: 10, life: 10,
  };

  constructor() {
    const h = (src: string, volume: number) => new Howl({ src: [src], format: ['wav'], volume });
    this.sounds = {
      shoot: h(synth(0.05, sweep(900, 600, 'square')), 0.05),
      reflect: h(synth(0.09, sweep(1300, 1900)), 0.18),
      burst: h(synth(0.3, mix(noise(0.25), sweep(700, 200))), 0.3),
      break: h(synth(0.45, mix(noise(0.12), sweep(320, 50, 'square'))), 0.45),
      hit: h(synth(0.6, mix(noise(0.06), sweep(180, 40))), 0.6),
      switch: h(synth(0.07, sweep(500, 800, 'square')), 0.12),
      phase: h(synth(0.5, mix(sweep(300, 600), sweep(450, 900))), 0.35),
      bomb: h(synth(0.8, mix(noise(0.1), sweep(900, 60))), 0.55),
      life: h(synth(0.6, mix(sweep(520, 1040), sweep(780, 1560))), 0.4),
    };
  }

  /** Plays a sound unless the same one played within its minimum gap (in ticks). */
  play(name: SfxName, tick: number): void {
    if (this.muted) return;
    const last = this.lastTick[name];
    if (last !== undefined && tick - last < Sfx.GAP[name] && tick >= last) return;
    this.lastTick[name] = tick;
    this.sounds[name].play();
  }
}

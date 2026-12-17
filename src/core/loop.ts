import { TICK_MS } from '../config';

/** Fixed-timestep driver: calls tick() at 60 Hz regardless of display refresh rate. */
export class FixedLoop {
  private acc = 0;
  /** Wall time spent in the last frame's ticks, for the debug overlay. */
  lastTickMs = 0;
  ticksLastFrame = 0;

  constructor(private tick: () => void) {}

  /** Feed elapsed real time in ms; runs as many ticks as are due. */
  advance(elapsedMs: number): void {
    // Clamp so a background tab doesn't try to catch up thousands of ticks.
    this.acc = Math.min(this.acc + elapsedMs, 250);
    const t0 = performance.now();
    let n = 0;
    while (this.acc >= TICK_MS) {
      this.tick();
      this.acc -= TICK_MS;
      n++;
    }
    this.ticksLastFrame = n;
    if (n > 0) this.lastTickMs = (performance.now() - t0) / n;
  }
}

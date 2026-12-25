import { H, W } from '../config';
import type { BulletPool } from './pool';

/** Ticks a wipe takes to cross the screen. */
export const WIPE_TICKS = 40;
/** Far enough to reach every corner from anywhere on the screen. */
export const WIPE_REACH = Math.hypot(W, H) + 60;

/** How far a ring that slows down as it spreads has come, from 0 to 1. */
export const spread = (k: number): number => 1 - (1 - k) * (1 - k);

/** Clears every enemy bullet at once, as a bomb or a lost life does. Lasers that relight stay, as a warning at first. */
export function clearEnemyFire(pool: BulletPool): void {
  pool.clear((b) => {
    if (b.faction !== 'enemy') return false;
    if (!b.relights || b.doomed) return true;
    b.arming = Math.max(b.arming, b.relights);
    return false;
  });
}

/**
 * A wave from a broken boss shield that takes every enemy bullet with it as it passes. They
 * are harmless from the start; whatever is fired after that is left alone.
 */
export class Wipe {
  private t = 0;

  constructor(
    private pool: BulletPool,
    readonly x: number,
    readonly y: number,
    /** Called where each bullet goes. */
    private gone: (x: number, y: number, color: number) => void,
  ) {
    for (let i = 0; i < pool.count; i++) {
      const b = pool.active[i];
      if (b.faction === 'enemy') b.doomed = true;
    }
  }

  /** Returns true when it is over. */
  step(): boolean {
    this.t++;
    const reach = spread(this.t / WIPE_TICKS) * WIPE_REACH;
    const done = this.t >= WIPE_TICKS;
    this.pool.clear((b) => {
      if (!b.doomed || (!done && Math.hypot(b.x - this.x, b.y - this.y) > reach)) return false;
      this.gone(b.x, b.y, b.tint);
      return true;
    });
    return done;
  }
}

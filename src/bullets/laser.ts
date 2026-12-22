import type { BulletPool } from './pool';

/** How long an enemy laser shows as a thin line before it fires, and how long it then stays (ticks). */
export const LASER_WARNING = 60;
const LASER_TICKS = 24;
/** Enough to cross the whole screen. */
const LASER_LENGTH = 800;
const LASER_RADIUS = 7;

/**
 * An enemy laser from (x, y): a thin line shows where it will be, then the whole length
 * fires at once. It stays where it was aimed, whatever happens to whoever fired it.
 */
export function fireLaser(pool: BulletPool, x: number, y: number, angle: number, tint: number, warning = LASER_WARNING): void {
  const b = pool.alloc();
  if (!b) return;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // (x, y) of a line is its far end. It hardly moves, only enough to have a direction.
  b.x = x + c * LASER_LENGTH;
  b.y = y + s * LASER_LENGTH;
  b.vx = c * 1e-4;
  b.vy = s * 1e-4;
  b.length = LASER_LENGTH;
  b.radius = LASER_RADIUS;
  b.tint = tint;
  b.arming = warning;
  b.life = warning + LASER_TICKS;
}

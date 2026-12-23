import type { Bullet } from './bullet';
import type { BulletPool } from './pool';

/** How long an enemy laser shows as a thin line before it fires, and how long it can then hit you (ticks). */
export const LASER_WARNING = 60;
const LASER_TICKS = 24;
/** It fades in over the last of the warning, and out again after: it can't hit you while it fades. */
const LASER_FADE = 16;
/** Enough to cross the whole screen. */
const LASER_LENGTH = 800;
const LASER_RADIUS = 7;

/**
 * An enemy laser from (x, y): a thin line shows where it will be, then the whole length
 * fires at once. It stays where it was aimed, whatever happens to whoever fired it.
 */
export function fireLaser(pool: BulletPool, x: number, y: number, angle: number, tint: number, warning = LASER_WARNING, ticks = LASER_TICKS): void {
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
  b.arming = Math.round(warning / pool.laserPace);
  b.life = b.arming + Math.round(ticks / pool.laserPace) + LASER_FADE;
}

/** How brightly a laser is drawn: 0 while it is only a warning line, 1 while it can hit you. */
export function laserStrength(b: Bullet): number {
  if (b.arming > 0) return Math.max(0, 1 - b.arming / LASER_FADE);
  return b.life > 0 ? Math.min(1, b.life / LASER_FADE) : 1;
}

/** Whether a bullet can hit you: all can, but a laser only while it is at full strength. */
export function canHit(b: Bullet): boolean {
  return b.length === 0 || laserStrength(b) === 1;
}

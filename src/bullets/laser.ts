import type { Bullet } from './bullet';
import type { BulletPool } from './pool';

/** How long an enemy laser shows as a thin line before it fires, and how long it can then hit you (ticks). */
export const LASER_WARNING = 60;
const LASER_TICKS = 24;
/** It fades in over the last of the warning, and out again after: it can't hit you while it fades. */
export const LASER_FADE = 16;
/** Enough to cross the whole screen. */
const LASER_LENGTH = 800;
export const LASER_RADIUS = 7;
/** How long one that a bullet turns into shows as a thin line, before it fades in (ticks). */
export const SHORT_WARNING = 30;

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

/** Turns a bullet into a laser from where it is to (x, y), at this pace. It shows as a thin line first, and only then fades in. */
export function becomeLaser(b: Bullet, x: number, y: number, tint: number, pace: number): void {
  b.motion = 'straight';
  b.radius = LASER_RADIUS;
  b.tint = tint;
  placeLaser(b, b.x, b.y, x, y);
  b.arming = Math.round(SHORT_WARNING / pace) + LASER_FADE;
  b.life = b.arming + Math.round(LASER_TICKS / pace) + LASER_FADE;
}

/** How brightly a laser is drawn: 0 while it is only a warning line, 1 while it can hit you. */
export function laserStrength(b: Bullet): number {
  if (b.arming > 0) return Math.max(0, 1 - b.arming / LASER_FADE);
  return b.life > 0 ? Math.min(1, b.life / LASER_FADE) : 1;
}

/** Whether a bullet can hit you: a laser only while it is at full strength, and any other once it is lit. */
export function canHit(b: Bullet): boolean {
  return b.length === 0 ? b.arming === 0 : laserStrength(b) === 1;
}

/**
 * A laser whose ends its pattern moves, for as long as it likes: a thin line that does no harm, or a
 * lit one. Start a lit one off the screen, since nothing warns of it. Null if there is no room for more.
 */
export function movingLaser(pool: BulletPool, tint: number, lit: boolean): Bullet | null {
  const b = pool.alloc();
  if (!b) return null;
  b.radius = LASER_RADIUS;
  b.tint = tint;
  b.length = 1;
  if (!lit) b.arming = Infinity;
  return b;
}

/** Puts a moving laser between two points. */
export function placeLaser(b: Bullet, x1: number, y1: number, x2: number, y2: number): void {
  b.length = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  b.x = x2;
  b.y = y2;
  // It hardly moves by itself, only enough to have a direction.
  b.vx = ((x2 - x1) / b.length) * 1e-4;
  b.vy = ((y2 - y1) / b.length) * 1e-4;
}

/** Marks a square, `half` px from (x, y) to each side, as unsafe for some ticks: a see-through patch that does no harm itself. */
export function warningPatch(pool: BulletPool, x: number, y: number, half: number, tint: number, ticks: number): void {
  // As wide as it is long, like a very wide laser that never fires.
  const b = movingLaser(pool, tint, false);
  if (!b) return;
  b.radius = half;
  b.life = ticks;
  placeLaser(b, x - half, y, x + half, y);
}

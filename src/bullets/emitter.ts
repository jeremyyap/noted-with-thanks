import { H, W } from '../config';
import type { Bullet, Motion } from './bullet';
import { fireLaser } from './laser';
import { slowFlight } from './motion';
import type { BulletPool } from './pool';
import type { ShotLook } from './shots';

const TAU = Math.PI * 2;

/** How a child bullet looks and moves. Anything left out is copied from its parent. */
export interface ChildStyle {
  speed: number;
  radius?: number;
  power?: number;
  tint?: number;
  motion?: Motion;
  accel?: number;
  maxSpeed?: number;
  amp?: number;
  freq?: number;
  /** Ticks it stays put first. */
  hold?: number;
  /** At the edge of the screen it becomes a laser to `short` px from where the first of its parents was fired. */
  beam?: { tint: number; short: number };
  look?: ShotLook;
  /** Children can fire bullets of their own (keep nesting shallow: counts multiply). */
  emit?: EmitterSpec;
}

/**
 * Makes a bullet fire bullets of its own while it flies.
 * - ring:  `count` bullets evenly around it, the whole ring turned by `turn` each time
 *          (count 1–3 with a turn makes a spinning sprinkler).
 * - aimed: a fan of `count` bullets, `spread` radians wide, aimed at the player.
 * - forward: a fan of `count` bullets, `spread` radians wide, along the bullet's heading.
 * - laser: one laser at the player, after its warning (`child` isn't used).
 */
export interface EmitterSpec {
  shape: 'ring' | 'aimed' | 'forward' | 'laser';
  count: number;
  /** Frames before the first volley (defaults to `every`). */
  delay?: number;
  /** Frames between volleys. */
  every: number;
  /** Number of volleys; 0 = keep firing until the bullet leaves the screen. */
  times: number;
  turn?: number;
  spread?: number;
  /** Aims this far beside the player instead (px), asked anew for each volley. */
  beside?: () => { x: number; y: number };
  child: ChildStyle;
  /** Fires off the screen too, and the parent isn't removed for being out there. */
  offScreen?: boolean;
  /** Remove the parent after its last volley, like a mine popping. */
  popAfter?: boolean;
}

/** Starts a bullet's emitter. Safe to call on a freshly allocated bullet. */
export function armEmitter(b: Bullet, spec: EmitterSpec): void {
  b.emit = spec;
  b.emitTimer = spec.delay ?? spec.every;
  b.emitLeft = spec.times > 0 ? spec.times : Infinity;
  b.emitAngle = 0;
}

/** True while the bullet's centre is inside the visible playfield. */
function onScreen(b: Bullet): boolean {
  return b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H;
}

/**
 * Advances a bullet's emitter by one tick, firing a volley when one is due.
 * A volley that falls due while the bullet is off screen is skipped (unless it is
 * `offScreen`) but still counts, so off-screen bullets don't fire, yet mines still pop on schedule.
 * Returns true when the parent should be removed (it popped). New bullets are
 * appended to the pool, so they start moving next tick.
 */
export function stepEmitter(b: Bullet, pool: BulletPool, target: { x: number; y: number }): boolean {
  const spec = b.emit;
  if (!spec) return false;
  if (--b.emitTimer > 0) return false;
  if (spec.offScreen || onScreen(b)) volley(b, spec, pool, target);
  b.emitTimer = Math.round(spec.every / paceOf(b, pool));
  if (--b.emitLeft > 0) return false;
  b.emit = null;
  return spec.popAfter === true;
}

function volley(b: Bullet, spec: EmitterSpec, pool: BulletPool, target: { x: number; y: number }): void {
  if (spec.shape === 'laser') {
    fireLaser(pool, b.x, b.y, Math.atan2(target.y - b.y, target.x - b.x), b.tint);
    return;
  }
  const n = Math.max(1, spec.count);
  if (spec.shape === 'aimed' || spec.shape === 'forward') {
    const off = spec.beside?.() ?? { x: 0, y: 0 };
    const aim =
      spec.shape === 'aimed' ? Math.atan2(target.y + off.y - b.y, target.x + off.x - b.x) : Math.atan2(b.vy, b.vx);
    const spread = spec.spread ?? 0;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      spawnChild(b, spec.child, aim + t * spread, pool);
    }
  } else {
    for (let i = 0; i < n; i++) spawnChild(b, spec.child, b.emitAngle + (i / n) * TAU, pool);
    b.emitAngle += spec.turn ?? 0;
  }
}

/** How fast a bullet's children fly: pushback's and the player's as they are, an enemy's own at the pool's pace. */
const paceOf = (b: Bullet, pool: BulletPool) => (b.faction === 'enemy' && !b.reflected ? pool.enemyPace : 1);

function spawnChild(parent: Bullet, c: ChildStyle, angle: number, pool: BulletPool): void {
  const b = pool.alloc();
  if (!b) return;
  b.x = parent.x;
  b.y = parent.y;
  b.vx = Math.cos(angle) * c.speed;
  b.vy = Math.sin(angle) * c.speed;
  b.radius = c.radius ?? parent.radius;
  b.tint = c.tint ?? parent.tint;
  b.motion = c.motion ?? 'straight';
  b.accel = c.accel ?? 0;
  b.maxSpeed = c.maxSpeed ?? 0;
  b.amp = c.amp ?? 0;
  b.freq = c.freq ?? 0;
  b.hold = c.hold ?? 0;
  b.look = c.look ?? null;
  b.anchorX = parent.anchorX;
  b.anchorY = parent.anchorY;
  if (c.beam) {
    b.beamPace = pool.laserPace;
    b.beamTint = c.beam.tint;
    b.beamShort = c.beam.short;
  }
  b.power = c.power ?? parent.power;
  b.faction = parent.faction;
  if (parent.reflected) pool.markReflected(b);
  if (c.emit) armEmitter(b, c.emit);
  // One with an anchor may go well off the screen.
  if (c.emit?.offScreen) b.anchor = 'point';
  slowFlight(b, paceOf(parent, pool));
}

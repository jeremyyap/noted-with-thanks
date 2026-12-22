import { TRAIL_LEN, type Bullet } from './bullet';

/** How quickly a bullet's drift catches up with the wind (fraction per tick). */
export const WIND_RESPONSE = 0.04;

export interface Vec {
  x: number;
  y: number;
}

/**
 * Advances one bullet by one tick: its motion pattern first, then wind.
 * Wind doesn't accelerate bullets forever: each bullet's drift eases toward
 * wind * windFactor, so heavy-drift bullets end up carried along at the wind's speed.
 */
export function stepBullet(b: Bullet, wind: Vec): void {
  b.age++;
  if (b.hold > 0) {
    b.hold--;
    return;
  }
  let mx = b.vx;
  let my = b.vy;
  switch (b.motion) {
    case 'sine': {
      const s = Math.hypot(b.vx, b.vy) || 1;
      const w = b.amp * Math.cos(b.age * b.freq + b.phase);
      // Wobble perpendicular to the direction of travel.
      mx += (-b.vy / s) * w;
      my += (b.vx / s) * w;
      break;
    }
    case 'accel': {
      const s = Math.hypot(b.vx, b.vy);
      if (s > 0 && s < b.maxSpeed) {
        const f = Math.min(b.maxSpeed, s + b.accel) / s;
        b.vx *= f;
        b.vy *= f;
      }
      mx = b.vx;
      my = b.vy;
      break;
    }
    case 'brake':
      b.vx *= 1 - b.accel;
      b.vy *= 1 - b.accel;
      mx = b.vx;
      my = b.vy;
      break;
    case 'boomerang':
      b.vy += b.accel;
      my = b.vy;
      break;
    case 'tide': {
      const reach = b.amp * Math.sin(b.age * b.freq);
      const a = b.phase + b.age * b.accel;
      mx = b.vx = b.anchorX + Math.cos(a) * reach - b.x;
      my = b.vy = b.anchorY + Math.sin(a) * reach - b.y;
      break;
    }
    case 'straight':
    case 'return': // steered by stepReturn; moves in a straight line between steps
      break;
  }
  applyWind(b, wind);
  b.x += mx + b.dx;
  b.y += my + b.dy;
}

export function applyWind(b: Bullet, wind: Vec): void {
  b.dx += (wind.x * b.windFactor - b.dx) * WIND_RESPONSE;
  b.dy += (wind.y * b.windFactor - b.dy) * WIND_RESPONSE;
}

/**
 * Homing: turns the bullet toward (tx, ty) by at most turnRate radians, keeping its
 * speed, while it has homing ticks left. Does nothing for non-homing bullets.
 */
export function steerToward(b: Bullet, tx: number, ty: number): void {
  if (b.turnRate <= 0 || b.homeTicks <= 0) return;
  b.homeTicks--;
  const s = Math.hypot(b.vx, b.vy);
  if (s === 0) return;
  const cur = Math.atan2(b.vy, b.vx);
  const want = Math.atan2(ty - b.y, tx - b.x);
  const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
  const a = cur + Math.max(-b.turnRate, Math.min(b.turnRate, diff));
  b.vx = Math.cos(a) * s;
  b.vy = Math.sin(a) * s;
}

/** Speed at which a returning bullet turns round. */
export const RETURN_TURN_SPEED = 0.3;
/** A returning bullet is caught this close to its anchor (plus its radius). */
export const RETURN_CATCH = 8;

/**
 * Return flight: on the way out the bullet loses `accel` speed a tick; once nearly
 * stopped it turns for the anchor (ax, ay) and speeds back up to maxSpeed, re-aiming
 * every tick so it follows a moving anchor. Wind drift still applies on top.
 * Returns true when it has arrived and should be removed.
 */
export function stepReturn(b: Bullet, ax: number, ay: number): boolean {
  const dx = ax - b.x;
  const dy = ay - b.y;
  const d = Math.hypot(dx, dy);
  if (!b.returning) {
    const s = Math.hypot(b.vx, b.vy);
    const next = s - b.accel;
    if (next > RETURN_TURN_SPEED) {
      b.vx *= next / s;
      b.vy *= next / s;
      return false;
    }
    b.returning = true;
    // Wind drift belongs to the outward leg; start the way back clean.
    b.dx = b.dy = 0;
  }
  if (d < b.radius + RETURN_CATCH) return true;
  const s = Math.min(b.maxSpeed, Math.max(RETURN_TURN_SPEED, Math.hypot(b.vx, b.vy)) + b.accel);
  b.vx = (dx / d) * s;
  b.vy = (dy / d) * s;
  return false;
}

/**
 * The other way: a bullet with bottom wraps left that has gone fully off the bottom
 * comes back in just above the top edge, same x, same velocity (Spam shells).
 */
export function wrapBottom(b: Bullet, height: number): boolean {
  if (b.wrapsBottom <= 0 || b.y <= height + b.radius) return false;
  b.wrapsBottom--;
  const shift = -(b.y + b.radius);
  b.y += shift;
  if (b.anchor === 'point') b.anchorY += shift;
  b.trailN = 0;
  return true;
}

/**
 * Screen wrap: a bullet with wraps left that has gone fully off the top comes back
 * in just below the bottom edge, same x, same velocity. Returns true if it wrapped.
 */
export function wrapTop(b: Bullet, height: number): boolean {
  if (b.wraps <= 0 || b.y >= -b.radius) return false;
  b.wraps--;
  const shift = height + b.radius - b.y;
  b.y += shift;
  // A returning bullet's anchor moves with the wrap, so it still comes back the way it went.
  if (b.anchor === 'point') b.anchorY += shift;
  // Don't draw a tail across the whole screen.
  b.trailN = 0;
  return true;
}

/**
 * Bounces a bouncing bullet off the left and right edges, and off the bottom while it
 * has bounces left; then it falls off. Returns true if it bounced.
 */
export function bounceEdges(b: Bullet, width: number, height: number): boolean {
  if (b.bounciness <= 0) return false;
  const r = b.radius;
  let hit = false;
  if ((b.x < r && b.vx < 0) || (b.x > width - r && b.vx > 0)) {
    b.x = Math.max(r, Math.min(width - r, b.x));
    b.vx = -b.vx;
    b.dx = -b.dx;
    hit = true;
  }
  if (b.bounces > 0 && b.y > height - r && b.vy > 0) {
    b.y = height - r;
    b.vy *= -b.bounciness;
    b.dy = -b.dy;
    b.bounces--;
    hit = true;
  }
  return hit;
}

/**
 * A ricochet falls at no less than this share of its speed after hitting a wall, so one
 * sent off nearly level doesn't fly from side to side for ever.
 */
export const RICOCHET_MIN_SLOPE = 0.35;

/**
 * Bounce: turns a ricochet back at the left, right and top edges, at the same speed. It
 * leaves by the bottom. One with a wrap left (a Disruption echo) goes out of the top
 * instead, and bounces off it the next time. Returns true if it bounced.
 */
export function ricochet(b: Bullet, width: number): boolean {
  if (!b.ricochet) return false;
  const r = b.radius;
  let hit = false;
  if ((b.x < r && b.vx < 0) || (b.x > width - r && b.vx > 0)) {
    b.x = Math.max(r, Math.min(width - r, b.x));
    b.vx = -b.vx;
    b.dx = -b.dx;
    hit = true;
  }
  if (b.y < r && b.vy < 0 && b.wraps === 0) {
    b.y = r;
    b.vy = -b.vy;
    b.dy = -b.dy;
    hit = true;
  }
  const s = Math.hypot(b.vx, b.vy);
  const least = s * RICOCHET_MIN_SLOPE;
  if (hit && Math.abs(b.vy) < least) {
    b.vy = b.vy < 0 ? -least : least;
    b.vx = Math.sign(b.vx) * Math.sqrt(s * s - least * least);
  }
  return hit;
}

/**
 * Squared distance from a point to a bullet's body: its centre for a round bullet,
 * or the nearest point of its line for a lance (which trails `length` px behind
 * its head, against the direction of travel).
 */
export function distSqToBullet(b: Bullet, px: number, py: number): number {
  if (b.length <= 0) return (px - b.x) ** 2 + (py - b.y) ** 2;
  const s = Math.hypot(b.vx, b.vy) || 1;
  // Tail end of the lance.
  const tx = b.x - (b.vx / s) * b.length;
  const ty = b.y - (b.vy / s) * b.length;
  const sx = b.x - tx;
  const sy = b.y - ty;
  const t = Math.max(0, Math.min(1, ((px - tx) * sx + (py - ty) * sy) / (sx * sx + sy * sy)));
  return (px - (tx + sx * t)) ** 2 + (py - (ty + sy * t)) ** 2;
}

/**
 * A lance still growing (Blitz lances, and echo lances cut off short): lengthens by its own speed each tick, so its
 * tail stays where it started, until it reaches its full length.
 */
export function growLance(b: Bullet): void {
  if (b.growTo <= 0) return;
  b.length = Math.min(b.growTo, b.length + Math.hypot(b.vx, b.vy));
  if (b.length >= b.growTo) b.growTo = 0;
}

/** Records the bullet's current position for its comet tail. */
export function pushTrail(b: Bullet): void {
  b.trailX[b.trailI] = b.x;
  b.trailY[b.trailI] = b.y;
  b.trailI = (b.trailI + 1) % TRAIL_LEN;
  if (b.trailN < TRAIL_LEN) b.trailN++;
}

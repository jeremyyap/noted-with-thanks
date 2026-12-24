import { TRAIL_LEN, type Bullet } from './bullet';
import { becomeLaser } from './laser';

/** A swirling bullet sets off straight, and winds round fully only this far from its anchor (px). */
const SWIRL_CORE = 20;

/** The speed of a bullet that brakes, a tick on. */
function braked(b: Bullet): number {
  const s = Math.hypot(b.vx, b.vy);
  return s - (s - b.maxSpeed) * b.accel;
}

/** Advances one bullet by one tick, by its motion pattern. */
export function stepBullet(b: Bullet): void {
  b.age++;
  if (b.grow > 0) b.radius = Math.min(b.maxRadius, b.radius * (1 + b.grow));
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
    case 'brake': {
      const f = braked(b) / (Math.hypot(b.vx, b.vy) || 1);
      mx = b.vx *= f;
      my = b.vy *= f;
      break;
    }
    case 'swirl': {
      const s = braked(b);
      const [dx, dy] = [b.x - b.anchorX, b.y - b.anchorY];
      const far = Math.hypot(dx, dy);
      // How far round it is depends only on how far out it is, so a slower one flies the same path.
      const next = far + s * Math.cos(b.amp);
      const a = (far > 0 ? Math.atan2(dy, dx) : Math.atan2(b.vy, b.vx)) + Math.tan(b.amp) * Math.log((next + SWIRL_CORE) / (far + SWIRL_CORE));
      mx = b.anchorX + Math.cos(a) * next - b.x;
      my = b.anchorY + Math.sin(a) * next - b.y;
      const step = Math.hypot(mx, my) || 1;
      b.vx = (mx / step) * s;
      b.vy = (my / step) * s;
      break;
    }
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
  b.x += mx;
  b.y += my;
}

/**
 * Homing: turns the bullet toward (tx, ty), keeping its speed, while it has homing distance
 * left. It turns by the distance it flies, not by the tick, so a slower bullet follows the
 * same curve, just later. One that speeds up homes at its top speed's pace all along, even
 * while it waits. Does nothing for non-homing bullets.
 */
export function steerToward(b: Bullet, tx: number, ty: number): void {
  if (b.turnRadius <= 0 || b.homeDist <= 0) return;
  const pace = b.motion === 'accel' ? b.maxSpeed : Math.hypot(b.vx, b.vy);
  // Only as far as it still homes, so where it stops doesn't depend on its speed either.
  const flown = Math.min(pace, b.homeDist);
  b.homeDist -= flown;
  // Sums of many small steps aren't exact.
  if (b.homeDist < 1e-6) b.homeDist = 0;
  const most = flown / b.turnRadius;
  const s = Math.hypot(b.vx, b.vy);
  if (s === 0) return;
  const cur = Math.atan2(b.vy, b.vx);
  const want = Math.atan2(ty - b.y, tx - b.x);
  const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
  const a = cur + Math.max(-most, Math.min(most, diff));
  b.vx = Math.cos(a) * s;
  b.vy = Math.sin(a) * s;
}

/**
 * Slows a freshly fired bullet to `k` times its speed (or speeds it up) along the very same path: it
 * curves, bounces, homes, stops, turns back and splits in the same places, only later. Not for lasers,
 * which don't fly.
 */
export function slowFlight(b: Bullet, k: number): void {
  if (k === 1) return;
  b.vx *= k;
  b.vy *= k;
  b.maxSpeed *= k;
  b.freq *= k;
  // As big at each point of its path, near enough.
  b.grow *= k;
  // A tide's amp is how far it goes, and a swirl's an angle, which stay; a sine's is a speed.
  if (b.motion !== 'tide' && b.motion !== 'swirl') b.amp *= k;
  // A tide's accel is how fast it turns, and a brake's or a swirl's the share of speed it loses; the rest gain speed.
  b.accel *= b.motion === 'tide' || b.motion === 'brake' || b.motion === 'swirl' ? k : k * k;
  // Homing needs nothing: it goes by the distance flown.
  const later = (ticks: number) => Math.round(ticks / k);
  b.hold = later(b.hold);
  b.life = later(b.life);
  b.emitTimer = later(b.emitTimer);
}

/** Speed at which a returning bullet turns round. */
const RETURN_TURN_SPEED = 0.3;
/** A returning bullet is caught this close to its anchor (plus its radius). */
export const RETURN_CATCH = 8;

/**
 * Return flight: on the way out the bullet loses `accel` speed a tick; once nearly
 * stopped it turns for the anchor (ax, ay) and speeds back up to maxSpeed, re-aiming
 * every tick so it follows a moving anchor.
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
  }
  if (d < b.radius + RETURN_CATCH) return true;
  const s = Math.min(b.maxSpeed, Math.max(RETURN_TURN_SPEED, Math.hypot(b.vx, b.vy)) + b.accel);
  b.vx = (dx / d) * s;
  b.vy = (dy / d) * s;
  return false;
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
 * Side wrap: a bullet that still has to wrap off the top, and has gone fully off one side,
 * comes back in from the other at the same height and velocity. Returns true if it wrapped.
 */
export function wrapSides(b: Bullet, width: number): boolean {
  if (b.sideWraps <= 0 || b.wraps <= 0) return false;
  const left = b.x < -b.radius;
  if (!left && b.x <= width + b.radius) return false;
  b.sideWraps--;
  const shift = (left ? 1 : -1) * (width + 2 * b.radius);
  b.x += shift;
  if (b.anchor === 'point') b.anchorX += shift;
  b.trailN = 0;
  return true;
}

/** Turns a bullet that does so at the edge of the screen into a laser from there. Returns true if it did. */
function beamBack(b: Bullet, width: number, height: number): boolean {
  const r = b.radius;
  if (!((b.x < r && b.vx < 0) || (b.x > width - r && b.vx > 0) || (b.y < r && b.vy < 0) || (b.y > height - r && b.vy > 0))) return false;
  const [dx, dy] = [b.anchorX - b.x, b.anchorY - b.y];
  const reach = 1 - b.beamShort / Math.hypot(dx, dy);
  becomeLaser(b, b.x + dx * reach, b.y + dy * reach, b.beamTint, b.beamPace);
  b.beamPace = 0;
  return true;
}

/**
 * Bounces a bouncing bullet off the left and right edges, and off the bottom while it
 * has bounces left; then it falls off. One that becomes a laser there does so instead.
 * Returns true if it did either.
 */
export function bounceEdges(b: Bullet, width: number, height: number): boolean {
  if (b.beamPace > 0) return beamBack(b, width, height);
  if (b.bounciness <= 0) return false;
  const r = b.radius;
  let hit = false;
  if ((b.x < r && b.vx < 0) || (b.x > width - r && b.vx > 0)) {
    b.x = Math.max(r, Math.min(width - r, b.x));
    b.vx = -b.vx;
    hit = true;
    if (b.sideBounces > 0 && --b.sideBounces === 0) b.bounciness = 0;
  }
  if (b.bounces > 0 && b.y > height - r && b.vy > 0) {
    b.y = height - r;
    b.vy *= -b.bounciness;
    b.bounces--;
    hit = true;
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

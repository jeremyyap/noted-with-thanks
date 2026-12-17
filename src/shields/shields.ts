import type { Bullet, WeaponId } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import type { Rng } from '../core/rng';
import { weaponById } from '../weapons/weapons';

export type ShieldId = 'normal' | 'amplify' | 'burst';

/** Everything a burst ring copies from the shot that set it off. */
export interface RingSpec {
  radius: number;
  speed: number;
  power: number;
  windFactor: number;
  motion: Bullet['motion'];
  amp: number;
  freq: number;
  weapon: Bullet['weapon'];
  color: number;
}

/** A burst in progress: its remaining rings fire a few ticks apart. */
export interface PendingBurst {
  ring: RingSpec;
  ringsLeft: number;
  timer: number;
  /** Angle of the next ring; each ring turns half a gap so it covers the last one's gaps. */
  angle: number;
}

export interface Shield {
  type: ShieldId;
  value: number;
  max: number;
  radius: number;
  /** Burst shields: damage stored toward the next burst. */
  charge: number;
  /** Burst shields: bursts still firing their follow-up rings. */
  bursts: PendingBurst[];
  /** Ticks during which hits are absorbed and do nothing (boss phase changes). */
  locked: number;
}

export interface ShieldCtx {
  pool: BulletPool;
  rng: Rng;
  /** Where reflected shots are aimed: the player. */
  target: { x: number; y: number };
}

/** What a hit did, so the game can play the right effect. */
export type HitResult = 'reflect' | 'absorb' | 'burst' | 'locked';

export interface ShieldDef {
  id: ShieldId;
  name: string;
  color: number;
  onHit(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult;
}

export const AMPLIFY_SIZE = 1.8;
export const AMPLIFY_SPEED = 1.15;
export const AMPLIFY_MAX_RADIUS = 26;
export const BURST_THRESHOLD = 12;
/** Bullets in each ring. */
export const BURST_COUNT = 12;
/** Rings per burst, fired BURST_RING_GAP ticks apart. */
export const BURST_RINGS = 3;
export const BURST_RING_GAP = 14;
/** Reflected shots come back slower than they went out, so they stay dodgeable. */
export const REFLECT_SPEED_SCALE = 0.4;
export const REFLECT_MIN_SPEED = 2;
export const REFLECT_MAX_SPEED = 5;

/** Reflected shots aim at the player, off by up to this many radians either way. */
export const REFLECT_SPREAD = 0.12;

/**
 * Weapons whose shots come back as a fan instead of a single bullet: `count` bullets
 * centred on the aim at the player, `gap` radians apart.
 */
export const ECHO_FANS: Partial<Record<WeaponId, { count: number; gap: number }>> = {
  spread: { count: 3, gap: 0.2 },
};

/** Speed of a reflected shot (or burst ring bullet) made from a shot of this speed. */
export function reflectSpeed(outgoing: number): number {
  return Math.min(REFLECT_MAX_SPEED, Math.max(REFLECT_MIN_SPEED, outgoing * REFLECT_SPEED_SCALE));
}

export function makeShield(type: ShieldId, max: number, radius: number): Shield {
  return { type, value: max, max, radius, charge: 0, bursts: [], locked: 0 };
}

/** Advances a shield one tick; burst shields fire any rings that are due. */
export function tickShield(s: Shield, cx: number, cy: number, ctx: ShieldCtx): void {
  if (s.locked > 0) s.locked--;
  for (let i = s.bursts.length - 1; i >= 0; i--) {
    const p = s.bursts[i];
    if (--p.timer > 0) continue;
    fireRing(p.ring, p.angle, cx, cy, s, ctx);
    p.angle += Math.PI / BURST_COUNT;
    p.timer = BURST_RING_GAP;
    if (--p.ringsLeft === 0) s.bursts.splice(i, 1);
  }
}

/** Shared start of every hit: locked shields swallow the shot, otherwise take damage. */
function drain(s: Shield, b: Bullet, ctx: ShieldCtx): boolean {
  if (s.locked > 0) {
    ctx.pool.release(b);
    return false;
  }
  s.value = Math.max(0, s.value - b.power);
  return true;
}

/**
 * Turns a player bullet into an enemy bullet sent back at the player: it leaves the
 * shield's edge on the side facing the player, aimed at them with a small random
 * spread, slowed to reflectSpeed() (times speedScale). Standing still is never safe;
 * moving makes the returns trail behind you. Shots from a weapon in ECHO_FANS come
 * back as a fan of copies centred on that aim.
 */
export function reflectAtTarget(
  b: Bullet,
  cx: number,
  cy: number,
  s: Shield,
  color: number,
  ctx: ShieldCtx,
  speedScale = 1,
): void {
  const { target } = ctx;
  b.faction = 'enemy';
  ctx.pool.markReflected(b);
  b.tint = 0xffffff;
  b.outline = color;
  // A boomerang shot should keep falling toward the player, not curve back up.
  if (b.motion === 'boomerang') b.accel = Math.abs(b.accel);
  const speed = reflectSpeed(b.speed()) * speedScale;
  // Start just outside the shield, on the line from its centre toward the player,
  // so the bullet can't clip the shield or the player's next shots.
  const toward = Math.atan2(target.y - cy, target.x - cx);
  const reach = s.radius + b.radius + 1;
  b.x = cx + Math.cos(toward) * reach;
  b.y = cy + Math.sin(toward) * reach;
  const aim = Math.atan2(target.y - b.y, target.x - b.x) + ctx.rng.range(-REFLECT_SPREAD, REFLECT_SPREAD);

  const fan = b.weapon ? ECHO_FANS[b.weapon] : undefined;
  const count = fan ? fan.count : 1;
  const gap = fan ? fan.gap : 0;
  for (let i = 0; i < count; i++) {
    // The original bullet takes the first slot; the rest are copies of it.
    const e = i === 0 ? b : copyOf(b, ctx.pool);
    if (!e) break;
    const a = aim + (i - (count - 1) / 2) * gap;
    e.vx = Math.cos(a) * speed;
    e.vy = Math.sin(a) * speed;
  }
}

/** A new live bullet with the same state as `src` (null if the pool is full). */
function copyOf(src: Bullet, pool: BulletPool): Bullet | null {
  const b = pool.alloc();
  if (!b) return null;
  b.x = src.x;
  b.y = src.y;
  b.dx = src.dx;
  b.dy = src.dy;
  b.radius = src.radius;
  b.power = src.power;
  b.windFactor = src.windFactor;
  b.motion = src.motion;
  b.amp = src.amp;
  b.freq = src.freq;
  b.phase = src.phase;
  b.accel = src.accel;
  b.maxSpeed = src.maxSpeed;
  b.age = src.age;
  b.faction = src.faction;
  b.amplified = src.amplified;
  b.weapon = src.weapon;
  b.tint = src.tint;
  b.outline = src.outline;
  if (src.reflected) pool.markReflected(b);
  return b;
}

/** Plain mirror: the shot comes back at you, slowed, with the same size and movement. */
export const NORMAL: ShieldDef = {
  id: 'normal',
  name: 'Mirror',
  color: 0x4fc3ff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

/** Mirrors the shot and makes it bigger and a bit faster than a plain reflection. */
export const AMPLIFY: ShieldDef = {
  id: 'amplify',
  name: 'Amplify',
  color: 0xffb02e,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    // Grow first so the bigger bullet is placed clear of the shield.
    b.radius = Math.min(AMPLIFY_MAX_RADIUS, b.radius * AMPLIFY_SIZE);
    b.amplified = true;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, AMPLIFY_SPEED);
    return 'reflect';
  },
};

/**
 * Swallows every shot and stores its power. Each time the store passes the threshold
 * it bursts: BURST_RINGS rings in quick succession, built from the shot that tipped it
 * over. Orb makes slow rings of big wobbling bullets, Needle fast rings of thin ones.
 */
export const BURST: ShieldDef = {
  id: 'burst',
  name: 'Burst',
  color: 0xff4fd8,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    s.charge += b.power;
    let fired = false;
    while (s.charge >= BURST_THRESHOLD) {
      s.charge -= BURST_THRESHOLD;
      startBurst(ringFrom(b, this.color), cx, cy, s, ctx);
      fired = true;
    }
    ctx.pool.release(b);
    return fired ? 'burst' : 'absorb';
  },
};

function ringFrom(src: Bullet, color: number): RingSpec {
  const spec = src.weapon ? weaponById(src.weapon).bullet : null;
  return {
    radius: spec ? spec.radius : src.radius,
    speed: reflectSpeed(spec ? spec.speed : src.speed()),
    power: src.power,
    windFactor: src.windFactor,
    motion: src.motion,
    amp: src.amp,
    freq: src.freq,
    weapon: src.weapon,
    color,
  };
}

/** Fires the first ring now and queues the rest, which tickShield releases. */
function startBurst(ring: RingSpec, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  const angle = ctx.rng.range(0, Math.PI * 2);
  fireRing(ring, angle, cx, cy, s, ctx);
  if (BURST_RINGS > 1) {
    s.bursts.push({ ring, ringsLeft: BURST_RINGS - 1, timer: BURST_RING_GAP, angle: angle + Math.PI / BURST_COUNT });
  }
}

function fireRing(r: RingSpec, angle: number, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  for (let i = 0; i < BURST_COUNT; i++) {
    const b = ctx.pool.alloc();
    if (!b) return;
    const a = angle + (i / BURST_COUNT) * Math.PI * 2;
    b.x = cx + Math.cos(a) * (s.radius + 2);
    b.y = cy + Math.sin(a) * (s.radius + 2);
    b.vx = Math.cos(a) * r.speed;
    b.vy = Math.sin(a) * r.speed;
    b.radius = r.radius;
    b.power = r.power;
    b.windFactor = r.windFactor;
    b.motion = r.motion;
    b.amp = r.amp;
    b.freq = r.freq;
    b.weapon = r.weapon;
    b.faction = 'enemy';
    b.tint = 0xffffff;
    b.outline = r.color;
    ctx.pool.markReflected(b);
  }
}

export const SHIELDS: Record<ShieldId, ShieldDef> = { normal: NORMAL, amplify: AMPLIFY, burst: BURST };

import type { Bullet, ShotType } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { CREAM, echoOf, SHOTS } from '../bullets/shots';
import type { Rng } from '../core/rng';

/**
 * The shields: Plain, the everyday mirror, and seven named for the ways a department
 * deals with your email.
 */
export type ShieldId = 'plain' | 'alignment' | 'leverage' | 'blitz' | 'granularity' | 'resilience' | 'disruption' | 'synergy';

/** Everything a burst ring copies from the shot that set it off. */
export interface RingSpec {
  radius: number;
  speed: number;
  power: number;
  windFactor: number;
  motion: Bullet['motion'];
  amp: number;
  freq: number;
  accel: number;
  maxSpeed: number;
  shot: Bullet['shot'];
  color: number;
  /** Stream: each spoke is a lance this long (px), its tail at the shield's edge. */
  length?: number;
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
  /** Blitz shields: damage stored toward the next burst. */
  charge: number;
  /** Blitz shields: bursts still firing their follow-up rings. */
  bursts: PendingBurst[];
  /** Ticks during which hits are absorbed and do nothing (boss phase changes). */
  locked: number;
  /** Ticks since it last took a hit (Resilience regenerates once this passes its delay). */
  sinceHit: number;
  /** Blitz shields: damage needed to set off a burst; also sets its rings and lance length. */
  burstThreshold: number;
}

export interface ShieldCtx {
  pool: BulletPool;
  rng: Rng;
  /** Where reflected shots are aimed: the player. */
  target: { x: number; y: number };
  /** Multiplies every echo's speed (the Slow reply upgrade); 1 if unset. */
  echoScale?: number;
  /** If set, every echo a reflection makes is listed here (for Alignment to copy). */
  echoes?: EchoOut[];
}

/** An echo just sent by a shield, and whether it was aimed at the player. */
export interface EchoOut {
  b: Bullet;
  /** False for one sent through (Disruption), back the way it came (Spam) or bounced off the shield (Bounce). */
  aimed: boolean;
}

/** What a hit did, so the game can play the right effect. */
export type HitResult = 'reflect' | 'absorb' | 'burst' | 'locked';

export interface ShieldDef {
  id: ShieldId;
  name: string;
  /**
   * Plain is cream, and the seven special shields are the colours of the rainbow: Leverage red,
   * Disruption orange, Granularity yellow, Resilience green, Blitz blue, Alignment indigo, Synergy violet.
   */
  color: number;
  onHit(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult;
  /** Regenerates `perSecond` of its max each second once it hasn't been hit for `delay` ticks. */
  regen?: { delay: number; perSecond: number };
}

export const LEVERAGE_SIZE = 1.8;
export const LEVERAGE_SPEED = 1.15;
export const LEVERAGE_MAX_RADIUS = 26;
export const BLITZ_THRESHOLD = 12;
/** Bullets in each ring. */
export const BLITZ_COUNT = 12;
/** Damage per ring: a burst fires one ring per this much of its threshold (12 → 3). */
export const BLITZ_DAMAGE_PER_RING = 4;
/** Rings in one burst, from the shield's threshold. */
export function burstRings(threshold: number): number {
  return Math.max(1, Math.round(threshold / BLITZ_DAMAGE_PER_RING));
}
/** Rings in a burst at the default threshold. */
export const BLITZ_RINGS = burstRings(BLITZ_THRESHOLD);
/**
 * Length of a laser-triggered burst's lances: as long as a laser echo lance grows
 * while the beam deals the threshold's worth of damage (12 → 160 px).
 */
export function burstLanceLength(threshold: number): number {
  const beam = SHOTS.stream.beam!;
  // Kept in an echo lance's limits, so a high threshold means more rings, not longer lances.
  const length = (threshold / beam.damagePerTick) * reflectSpeed(SHOTS.stream.spec.speed);
  return Math.max(beam.echoMin, Math.min(beam.echoMax, length));
}
export const BLITZ_RING_GAP = 14;
/** Random turn of each Blitz wave after the first, either way (radians): a quarter spoke. */
export const BLITZ_WAVE_JITTER = Math.PI / BLITZ_COUNT / 2;
/** Reflected shots come back slower than they went out, so they stay dodgeable. */
export const REFLECT_SPEED_SCALE = 0.4;
export const REFLECT_MIN_SPEED = 2;
export const REFLECT_MAX_SPEED = 5;

/**
 * Echoes replay the original shot's flight at a slower pace: when an echo moves at
 * k times the shot's speed, its wobble frequency and speed scale by k and its
 * acceleration by k², so it traces the same path, just slower. A Payload echo
 * therefore weaves as widely as the Payload itself.
 */
export function timeScale(b: Bullet, k: number): void {
  b.amp *= k;
  b.freq *= k;
  b.accel *= k * k;
  b.maxSpeed *= k;
}

/** Gap between the aim points of a homing fan's members, beside the player (px). */
export const HOME_FAN_SPACING = 28;

/**
 * Reflected shots aim at the player, off by up to this many radians either way. The
 * whole wave turns together (a fan keeps its shape); Blitz rings get a random
 * rotation instead. No bullet is turned on its own.
 */
export const REFLECT_SPREAD = 0.12;

/** Stream echoes are aimed exactly: no reflection spread. */
function exact(shot: ShotType | null): boolean {
  return !!shot && !!SHOTS[shot].beam;
}

/** Speed of a reflected shot (or burst ring bullet) made from a shot of this speed. */
export function reflectSpeed(outgoing: number): number {
  return Math.min(REFLECT_MAX_SPEED, Math.max(REFLECT_MIN_SPEED, outgoing * REFLECT_SPEED_SCALE));
}

export function makeShield(
  type: ShieldId,
  max: number,
  radius: number,
  burstThreshold = BLITZ_THRESHOLD,
): Shield {
  return { type, value: max, max, radius, charge: 0, bursts: [], locked: 0, sinceHit: 0, burstThreshold };
}

/** Advances a shield one tick; burst shields fire any rings that are due. */
export function tickShield(s: Shield, cx: number, cy: number, ctx: ShieldCtx): void {
  if (s.locked > 0) s.locked--;
  s.sinceHit++;
  const regen = SHIELDS[s.type].regen;
  if (regen && s.sinceHit > regen.delay && s.value > 0 && s.value < s.max) {
    s.value = Math.min(s.max, s.value + (s.max * regen.perSecond) / 60);
  }
  for (let i = s.bursts.length - 1; i >= 0; i--) {
    const p = s.bursts[i];
    if (--p.timer > 0) continue;
    // Waves after the first turn by a random bit on top of their half-spoke step, so
    // a burst isn't a perfectly regular lattice. Each wave still keeps its shape.
    fireRing(p.ring, p.angle + ctx.rng.range(-BLITZ_WAVE_JITTER, BLITZ_WAVE_JITTER), cx, cy, s, ctx);
    p.angle += Math.PI / BLITZ_COUNT;
    p.timer = BLITZ_RING_GAP;
    if (--p.ringsLeft === 0) s.bursts.splice(i, 1);
  }
}

/** Damage this close to emptying a shield, or to setting off a burst, does it: sums of many small hits aren't exact. */
const ROUNDING = 1e-6;

/** Takes `amount` off a shield. */
function damage(s: Shield, amount: number): void {
  s.value -= amount;
  if (s.value < ROUNDING) s.value = 0;
  s.sinceHit = 0;
}

/**
 * The size a shield really gets: a Blitz one is rounded up to a whole number of bursts,
 * so that the hit that empties it also sets one off.
 */
export function shieldSize(type: ShieldId, max: number, burstThreshold = BLITZ_THRESHOLD): number {
  return type === 'blitz' ? Math.ceil(max / burstThreshold - ROUNDING) * burstThreshold : max;
}

/** Shared start of every hit: locked shields swallow the shot, otherwise take damage. */
function drain(s: Shield, b: Bullet, ctx: ShieldCtx): boolean {
  if (s.locked > 0) {
    ctx.pool.release(b);
    return false;
  }
  damage(s, b.power);
  return true;
}

export interface ReflectOptions {
  /** Multiplies the echo's speed (Leverage: faster, Granularity: slower). */
  speedScale?: number;
  /** Replaces the shot type's echo fan (Granularity: many bullets for every shot). */
  fan?: { count: number; gap: number };
  /** Disruption: send the shot on the way it was going (through the shield) instead of at the player. */
  through?: boolean;
}

/** True if this echo goes back the way its shot came (Spam), rather than at the player. */
function goesBack(b: Bullet, opts: ReflectOptions): boolean {
  return !opts.through && !!b.shot && !!SHOTS[b.shot].echoBack;
}

/** The direction a ball flying at `heading` takes off a round shield it hits on the side at angle `side`. */
function rebound(heading: number, side: number): number {
  // Already on its way out (it only grazed the shield): it carries on.
  if (Math.cos(heading - side) >= 0) return heading;
  return 2 * side + Math.PI - heading;
}

/**
 * A player bullet touching a shield. Usually the shield's own onHit, but a drain-only
 * bullet (Spam fragments, Broadcast's side pellets) just drains it: it is never
 * reflected and charges no Blitz burst, though it can still set off the final one.
 */
export function hitShield(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult {
  if (b.drainOnly) {
    if (!drain(s, b, ctx)) return 'locked';
    const last = s.type === 'blitz' && s.value === 0;
    if (last) startBurst(ringFrom(b, BLITZ.color), cx, cy, s, ctx);
    ctx.pool.release(b);
    return last ? 'burst' : 'absorb';
  }
  return SHIELDS[s.type].onHit(s, b, cx, cy, ctx);
}

/**
 * Turns a player bullet into an enemy bullet sent back at the player: it leaves the
 * shield's edge on the side facing the player, aimed at them with a small random
 * spread, slowed to reflectSpeed() (times speedScale). Standing still is never safe;
 * moving makes the returns trail behind you. The shot type's echo rule decides
 * whether it comes back as one bullet or a fan of copies centred on that aim.
 * With `through`, it instead carries on the way it was heading, out the far side.
 * A pinball's echo (Bounce) isn't aimed either: it rebounds off the shield where it hit.
 */
export function reflectAtTarget(
  b: Bullet,
  cx: number,
  cy: number,
  s: Shield,
  color: number,
  ctx: ShieldCtx,
  opts: ReflectOptions = {},
): void {
  const { target } = ctx;
  const heading = Math.atan2(b.vy, b.vx);
  const back = goesBack(b, opts);
  const side = Math.atan2(b.y - cy, b.x - cx);
  const bounces = !!b.shot && !!SHOTS[b.shot].pinball && !opts.through;
  b.faction = 'enemy';
  // An echo never inherits the shell's bottom wrap. One sent back the way it came
  // may leave the top once and come in from the bottom, like the shell did the other way.
  b.wrapsBottom = 0;
  // Nor a ball's rebounds.
  b.walls = b.hits = 0;
  if (back) b.wraps = 1;
  ctx.pool.markReflected(b);
  b.tint = color;
  // A boomerang shot should keep falling toward the player, not curve back up.
  if (b.motion === 'boomerang') b.accel = Math.abs(b.accel);
  const def = b.shot ? SHOTS[b.shot] : null;
  const outSpeed = b.speed();
  const speed = reflectSpeed(outSpeed) * (opts.speedScale ?? 1) * (def?.echoSpeed ?? 1) * (ctx.echoScale ?? 1);
  // Same path as the shot, played slower. Done before the fan copies are made.
  timeScale(b, outSpeed > 0 ? speed / outSpeed : 1);
  // Start just outside the shield, on the line from its centre toward the player
  // (or, going through, on the far side), so the bullet can't clip the shield.
  const toward = opts.through ? heading : bounces ? side : back ? heading + Math.PI : Math.atan2(target.y - cy, target.x - cx);
  const reach = s.radius + b.radius + 1;
  b.x = cx + Math.cos(toward) * reach;
  b.y = cy + Math.sin(toward) * reach;
  const aim =
    (opts.through ? heading : bounces ? rebound(heading, side) : back ? heading + Math.PI : Math.atan2(target.y - b.y, target.x - b.x)) +
    (exact(b.shot) || bounces ? 0 : ctx.rng.range(-REFLECT_SPREAD, REFLECT_SPREAD));

  const { count, gap } = opts.fan ?? echoOf(b.shot);
  for (let i = 0; i < count; i++) {
    // The original bullet takes the first slot; the rest are copies of it.
    const e = i === 0 ? b : copyOf(b, ctx.pool);
    if (!e) break;
    const a = aim + (i - (count - 1) / 2) * gap;
    e.vx = Math.cos(a) * speed;
    e.vy = Math.sin(a) * speed;
    armEcho(e);
    // A homing fan member homes on its own point beside the player, spread across
    // the direction it was sent, so the fan arrives as a line rather than a clump.
    const off = (i - (count - 1) / 2) * HOME_FAN_SPACING;
    e.homeDX = -Math.sin(aim) * off;
    e.homeDY = Math.cos(aim) * off;
    // Spam: each echo bursts after its own random distance.
    const burst = def?.echoBurst;
    e.fuse = burst && speed > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / speed)) : 0;
    ctx.echoes?.push({ b: e, aimed: !opts.through && !back && !bounces });
  }
}

/** Alignment shields copy the echoes of enemies (any shield, Alignment too) this close. */
export const ALIGNMENT_RANGE = 110;

/**
 * Alignment: an echo sent from `from` is copied from `to`'s shield (radius `toRadius`).
 * An aimed echo is turned to aim at the player from there (a fan keeps its shape);
 * one sent through or back is copied parallel. The copy keeps the echo's look, and
 * is never copied again. Returns null if the pool is full.
 */
export function copyEcho(
  o: EchoOut,
  from: { x: number; y: number },
  to: { x: number; y: number },
  toRadius: number,
  ctx: ShieldCtx,
): Bullet | null {
  const c = copyOf(o.b, ctx.pool);
  if (!c) return null;
  const { target } = ctx;
  const turn = o.aimed
    ? Math.atan2(target.y - to.y, target.x - to.x) - Math.atan2(target.y - from.y, target.x - from.x)
    : 0;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const rot = (x: number, y: number): [number, number] => [x * cos - y * sin, x * sin + y * cos];
  // Same side of the shield as the original left from, just outside this one.
  const [ox, oy] = rot(o.b.x - from.x, o.b.y - from.y);
  const len = Math.hypot(ox, oy) || 1;
  const reach = toRadius + c.radius + 1;
  c.x = to.x + (ox / len) * reach;
  c.y = to.y + (oy / len) * reach;
  [c.vx, c.vy] = rot(o.b.vx, o.b.vy);
  [c.dx, c.dy] = rot(o.b.dx, o.b.dy);
  [c.homeDX, c.homeDY] = rot(o.b.homeDX, o.b.homeDY);
  return c;
}

/**
 * Gives a bullet that just became an echo its shot type's echo behaviour:
 * player homing stops; a type with echoHoming homes on the player instead.
 */
function armEcho(e: Bullet): void {
  const def = e.shot ? SHOTS[e.shot] : null;
  const h = def?.echoHoming;
  e.homeDX = e.homeDY = 0;
  if (h && def) {
    // echoHoming is tuned for a plain echo. A slower or faster echo turns in
    // proportion to its speed, so it curves the same way (and homes over the same
    // distance), just slower or faster: the replay rule applied to homing.
    const plain = reflectSpeed(def.spec.speed) * (def.echoSpeed ?? 1);
    const k = plain > 0 ? Math.hypot(e.vx, e.vy) / plain : 1;
    e.turnRate = h.turnRate * k;
    e.homeTicks = k > 0 ? Math.round(h.ticks / k) : h.ticks;
  } else {
    e.turnRate = 0;
    e.homeTicks = 0;
  }
}

/**
 * One tick of laser contact: drains `amount` (unless the shield is locked). Blitz
 * shields also store it, and burst into rings of laser dots like any other shot.
 * The echo lance is sent separately when contact ends (see the game's beam code).
 */
export function beamHit(s: Shield, amount: number, cx: number, cy: number, ctx: ShieldCtx): HitResult {
  if (s.locked > 0) return 'locked';
  damage(s, amount);
  if (s.type !== 'blitz') return 'absorb';
  const spec = SHOTS.stream.spec;
  const ring: RingSpec = {
    radius: spec.radius,
    speed: reflectSpeed(spec.speed),
    power: 0,
    windFactor: 0,
    motion: 'straight',
    amp: 0,
    freq: 0,
    accel: 0,
    maxSpeed: 0,
    shot: 'stream',
    color: BLITZ.color,
    length: burstLanceLength(s.burstThreshold),
  };
  return chargeBlitz(s, amount, ring, cx, cy, ctx) ? 'burst' : 'absorb';
}

/**
 * A pinball (Bounce) about to hit the shield at (cx, cy) with hits to spare: makes the
 * ball that carries on, rebounding off the shield's edge at full speed. Call it before
 * hitShield, which uses up the ball itself. Does nothing for other shots.
 */
export function reboundBall(b: Bullet, cx: number, cy: number, radius: number, pool: BulletPool): Bullet | null {
  if (b.hits <= 1) return null;
  const c = copyOf(b, pool);
  if (!c) return null;
  const side = Math.atan2(b.y - cy, b.x - cx);
  const out = rebound(Math.atan2(b.vy, b.vx), side);
  const speed = b.speed();
  const reach = radius + b.radius + 1;
  c.x = cx + Math.cos(side) * reach;
  c.y = cy + Math.sin(side) * reach;
  c.vx = Math.cos(out) * speed;
  c.vy = Math.sin(out) * speed;
  c.hits--;
  return c;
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
  b.shot = src.shot;
  b.tint = src.tint;
  b.emit = src.emit;
  b.turnRate = src.turnRate;
  b.homeTicks = src.homeTicks;
  b.anchor = src.anchor;
  b.anchorX = src.anchorX;
  b.anchorY = src.anchorY;
  b.returning = src.returning;
  b.wraps = src.wraps;
  b.wrapsBottom = src.wrapsBottom;
  b.bounciness = src.bounciness;
  b.bounces = src.bounces;
  b.walls = src.walls;
  b.hits = src.hits;
  b.fuse = src.fuse;
  b.growTo = src.growTo;
  b.length = src.length;
  b.emitTimer = src.emitTimer;
  b.emitLeft = src.emitLeft;
  b.emitAngle = src.emitAngle;
  if (src.reflected) pool.markReflected(b);
  return b;
}

/** Plain, the everyday mirror: the shot comes back at you, slowed, with the same size and movement. */
export const PLAIN: ShieldDef = {
  id: 'plain',
  name: 'Plain',
  color: CREAM,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

/**
 * Alignment: a plain mirror that also copies every echo sent by an enemy within
 * ALIGNMENT_RANGE, firing it at you from its own position (the game does the
 * copying; see copyEcho). Harmless alone, dangerous in company.
 */
export const ALIGNMENT: ShieldDef = {
  id: 'alignment',
  name: 'Alignment',
  color: 0x836fff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

/** Mirrors the shot and makes it bigger and a bit faster than a plain reflection. */
export const LEVERAGE: ShieldDef = {
  id: 'leverage',
  name: 'Leverage',
  color: 0xff4f5e,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    // Grow first so the bigger bullet is placed clear of the shield.
    b.radius = Math.min(LEVERAGE_MAX_RADIUS, b.radius * LEVERAGE_SIZE);
    b.amplified = true;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, { speedScale: LEVERAGE_SPEED });
    return 'reflect';
  },
};

/**
 * Swallows every shot and stores its power. Each time the store passes the threshold
 * it bursts: BLITZ_RINGS rings in quick succession, built from the shot that tipped it
 * over. Payload makes slow rings of big wobbling bullets, Ping fast rings of thin ones,
 * and Broadcast rings whose every bullet is a small fan (its shot type's echo rule).
 * The hit that empties it always sets off a final burst, which outlives the shield.
 */
export const BLITZ: ShieldDef = {
  id: 'blitz',
  name: 'Blitz',
  color: 0x38a8ff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    const fired = chargeBlitz(s, b.power, ringFrom(b, this.color), cx, cy, ctx);
    ctx.pool.release(b);
    return fired ? 'burst' : 'absorb';
  },
};

/**
 * Stores damage just done to a Blitz shield and fires a burst for each threshold's worth.
 * If that emptied the shield there is always one, even if drain-only hits, which charge
 * nothing, left the store short. Returns true if it burst.
 */
function chargeBlitz(s: Shield, amount: number, ring: RingSpec, cx: number, cy: number, ctx: ShieldCtx): boolean {
  s.charge += amount;
  let fired = false;
  while (s.charge >= s.burstThreshold - ROUNDING || (s.value === 0 && !fired)) {
    s.charge = Math.max(0, s.charge - s.burstThreshold);
    startBurst(ring, cx, cy, s, ctx);
    fired = true;
  }
  return fired;
}

/** A burst ring built from the shot that set it off: its size and flight, played slower. */
function ringFrom(src: Bullet, color: number): RingSpec {
  const spec = src.shot ? SHOTS[src.shot].spec : null;
  const out = spec ? spec.speed : src.speed();
  // Same speed as the shot type's echo (Ping and Broadcast are slowed, Chaser sped up).
  const speed = reflectSpeed(out) * ((src.shot && SHOTS[src.shot].echoSpeed) || 1);
  const k = out > 0 ? speed / out : 1;
  return {
    radius: spec ? spec.radius : src.radius,
    speed,
    power: src.power,
    windFactor: src.windFactor,
    motion: src.motion,
    amp: (spec ? (spec.amp ?? 0) : src.amp) * k,
    freq: (spec ? (spec.freq ?? 0) : src.freq) * k,
    accel: (spec ? (spec.accel ?? 0) : src.accel) * k * k,
    maxSpeed: (spec ? (spec.maxSpeed ?? 0) : src.maxSpeed) * k,
    shot: src.shot,
    color,
  };
}

/**
 * Fires the first ring now and queues the rest, which tickShield releases. The burst of
 * a shield that has just been emptied is queued whole, for finalBurst to take over.
 */
function startBurst(ring: RingSpec, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  const angle = ctx.rng.range(0, Math.PI * 2);
  const rings = burstRings(s.burstThreshold);
  if (s.value === 0) {
    s.bursts.push({ ring, ringsLeft: rings, timer: 1, angle });
    return;
  }
  fireRing(ring, angle, cx, cy, s, ctx);
  if (rings > 1) {
    s.bursts.push({ ring, ringsLeft: rings - 1, timer: BLITZ_RING_GAP, angle: angle + Math.PI / BLITZ_COUNT });
  }
}

/**
 * The rings a shield that has just been emptied still has to fire, as a shield of their
 * own: its enemy is gone, or on to its next one. Null if there are none. Tick it with
 * tickShield, where the enemy was, until its bursts run out.
 */
export function finalBurst(s: Shield): Shield | null {
  return s.bursts.length ? { ...s, bursts: s.bursts.splice(0) } : null;
}

/** One ring: BLITZ_COUNT spokes, each a single bullet or a fan per the shot type's echo rule. */
function fireRing(r: RingSpec, angle: number, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  const { count, gap } = echoOf(r.shot);
  // Spam: the whole ring bursts at once, after one random distance.
  const burst = r.shot ? SHOTS[r.shot].echoBurst : undefined;
  const fuse =
    burst && r.speed > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / r.speed)) : 0;
  for (let i = 0; i < BLITZ_COUNT; i++) {
    const spoke = angle + (i / BLITZ_COUNT) * Math.PI * 2;
    const x = cx + Math.cos(spoke) * (s.radius + 2);
    const y = cy + Math.sin(spoke) * (s.radius + 2);
    for (let k = 0; k < count; k++) {
      const b = ctx.pool.alloc();
      if (!b) return;
      const a = spoke + (k - (count - 1) / 2) * gap;
      b.x = x;
      b.y = y;
      b.vx = Math.cos(a) * r.speed;
      b.vy = Math.sin(a) * r.speed;
      b.radius = r.radius;
      b.power = r.power;
      b.windFactor = r.windFactor;
      b.motion = r.motion;
      b.amp = r.amp;
      b.freq = r.freq;
      b.accel = r.accel;
      b.maxSpeed = r.maxSpeed;
      b.shot = r.shot;
      b.faction = 'enemy';
      b.tint = r.color;
      ctx.pool.markReflected(b);
      armEcho(b);
      b.fuse = fuse;
      if (r.length) {
        // Starts as a stub at the shield's edge and grows out to full length.
        b.length = 1;
        b.growTo = r.length;
      }
    }
  }
}

/** Granularity sends every shot back as this many slow bullets, in a fan this wide apart. */
export const GRANULARITY_COUNT = 5;
export const GRANULARITY_GAP = 0.16;
/** Speed of Granularity's echoes, relative to a plain reflection. */
export const GRANULARITY_SPEED = 0.5;

/**
 * Granularity: every shot comes back as GRANULARITY_COUNT slow bullets fanned at the player.
 * Each is easy to dodge; together they pile up into a slow field. This replaces
 * the shot type's own fan (a Broadcast hit is 5 bullets, not 15).
 */
export const GRANULARITY: ShieldDef = {
  id: 'granularity',
  name: 'Granularity',
  color: 0xffd447,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx, {
      speedScale: GRANULARITY_SPEED,
      fan: { count: GRANULARITY_COUNT, gap: GRANULARITY_GAP },
    });
    return 'reflect';
  },
};

/** Resilience: a mirror that regenerates once you stop attacking it. */
export const RESILIENCE: ShieldDef = {
  id: 'resilience',
  name: 'Resilience',
  color: 0x7fd18b,
  regen: { delay: 60, perSecond: 0.15 },
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

/**
 * Disruption: sends the shot on the way it was going, out the far side, slowed. It
 * leaves the top of the screen and comes back in from the bottom, behind you.
 */
export const DISRUPTION: ShieldDef = {
  id: 'disruption',
  name: 'Disruption',
  color: 0xff9a3c,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    b.wraps = 1;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, { through: true });
    return 'reflect';
  },
};

/** Synergy: a mirror, and nearby enemies take little damage while it lives (see SYNERGY_DAMAGE). */
export const SYNERGY: ShieldDef = {
  id: 'synergy',
  name: 'Synergy',
  color: 0xe46bff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

export const SHIELDS: Record<ShieldId, ShieldDef> = {
  plain: PLAIN,
  alignment: ALIGNMENT,
  leverage: LEVERAGE,
  blitz: BLITZ,
  granularity: GRANULARITY,
  resilience: RESILIENCE,
  disruption: DISRUPTION,
  synergy: SYNERGY,
};

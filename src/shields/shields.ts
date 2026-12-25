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
interface RingSpec {
  radius: number;
  speed: number;
  power: number;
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
interface PendingBurst {
  ring: RingSpec;
  ringsLeft: number;
  timer: number;
  /** Angle of the next ring; each ring turns half a gap so it covers the last one's gaps. */
  angle: number;
}

/** Regenerating: how long after the last hit it starts (ticks), and the share of its whole that comes back each second. */
export interface Regen {
  delay: number;
  perSecond: number;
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
  /** How it regenerates while it is a Resilience shield, if not as usual (bosses' wait longer and are slower). */
  regen: Regen | null;
  /** Ticks since it last took a hit (Resilience regenerates once this passes its delay). */
  sinceHit: number;
  /** How much of its value has healed back, by itself or by a Resilience shield nearby: draining that again scores nothing. */
  healed: number;
  /** Blitz shields: damage needed to set off a burst; also sets its rings and lance length. */
  burstThreshold: number;
  /** The colour of what it sends back, if not its own (bosses': white). */
  echoColor?: number;
}

export interface ShieldCtx {
  pool: BulletPool;
  rng: Rng;
  /** Where reflected shots are aimed: the player. */
  target: { x: number; y: number };
  /** Multiplies every echo's speed (upgrades: Slow reply, Work-life balance); 1 if unset. */
  echoScale?: number;
  /** How much bigger than usual your shots are (Strongly worded email), which a burst's rings copy; 1 if unset. */
  shotSize?: number;
  /** Chance that an echo bullet never appears (Spam filter); 0 if unset. */
  filtered?: number;
  /** If set, every echo a reflection makes is listed here (for Alignment to copy). */
  echoes?: EchoOut[];
}

/** An echo just sent by a shield, and whether it was aimed at the player. */
export interface EchoOut {
  b: Bullet;
  /** False for one sent through (Disruption) or back the way it came (Spam). */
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
  /**
   * Regenerates `perSecond` of its max each second once it hasn't been hit for `delay` ticks.
   * Enemies near it get back `nearby` of theirs, after the same wait (see healNearby).
   */
  regen?: { delay: number; perSecond: number; nearby: number };
}

export const LEVERAGE_SIZE = 1.8;
const LEVERAGE_SPEED = 1.2;
const LEVERAGE_MAX_RADIUS = 26;
export const BLITZ_THRESHOLD = 12;
/** Speed of Blitz's rings, lances too, relative to a plain reflection. */
export const BLITZ_SPEED = 0.8;
/** Bullets in each ring. */
export const BLITZ_COUNT = 12;
/** Damage per ring: a burst fires one ring per this much of its threshold (12 → 3). */
const BLITZ_DAMAGE_PER_RING = 4;
/** Rings in one burst, from the shield's threshold. */
export function burstRings(threshold: number): number {
  return Math.max(1, Math.round(threshold / BLITZ_DAMAGE_PER_RING));
}
/** How long a laser-triggered burst's lances are for each tick of beam it takes to set the burst off (px). */
const BURST_LANCE_GROWTH = 4;
/** Length of a laser-triggered burst's lances, from the shield's threshold (12 → 160 px). */
export function burstLanceLength(threshold: number): number {
  const beam = SHOTS.stream.beam!;
  // Kept in an echo lance's limits, so a high threshold means more rings, not longer lances.
  const length = (threshold / beam.damagePerTick) * BURST_LANCE_GROWTH;
  return Math.max(beam.echoMin, Math.min(beam.echoMax, length));
}
export const BLITZ_RING_GAP = 14;
/** Random turn of each Blitz wave after the first, either way (radians): a quarter spoke. */
export const BLITZ_WAVE_JITTER = Math.PI / BLITZ_COUNT / 2;
/** Reflected shots come back slower than they went out, so they stay dodgeable. */
export const REFLECT_SPEED_SCALE = 0.3;
const REFLECT_MIN_SPEED = 1.5;
const REFLECT_MAX_SPEED = 3.75;

/**
 * Echoes replay the original shot's flight at a slower pace: when an echo moves at
 * k times the shot's speed, its wobble frequency and speed scale by k and its
 * acceleration by k², so it traces the same path, just slower. A Payload echo
 * therefore weaves as widely as the Payload itself.
 */
function timeScale(b: Bullet, k: number): void {
  b.amp *= k;
  b.freq *= k;
  b.accel *= k * k;
  b.maxSpeed *= k;
}

/** Share of homing echoes that home on the player exactly; the rest on a random point around them. */
export const HOME_EXACT = 0.25;

/** Where a homing echo of this shot type homes, from the player: a point picked at random, so a stream of them doesn't clump. */
function homePoint(shot: ShotType | null, rng: Rng): [number, number] {
  const h = shot ? SHOTS[shot].echoHoming : undefined;
  if (!h || rng.next() < HOME_EXACT) return [0, 0];
  const a = rng.range(0, Math.PI * 2);
  // The square root spreads the points evenly over the circle.
  const r = h.scatter * Math.sqrt(rng.next());
  return [Math.cos(a) * r, Math.sin(a) * r];
}

/** How far beside the player a homing fan's member aims, for each radian it is turned from the middle of the fan (px). */
export const HOME_FAN_REACH = 175;

/**
 * Reflected shots aim at the player, off by up to this many radians either way. The
 * whole wave turns together; Blitz rings get a random rotation instead. Only
 * Granularity's bullets are also turned on their own, each within its share of the fan.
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
  regen: Regen | null = null,
): Shield {
  return { type, value: max, max, radius, charge: 0, bursts: [], locked: 0, sinceHit: 0, healed: 0, burstThreshold, regen };
}

/** How it regenerates, if it does. */
export const regenOf = (s: Shield): Regen | undefined => SHIELDS[s.type].regen && (s.regen ?? SHIELDS[s.type].regen);

/** The part of `damage` just done to a shield that scores: none for what had healed back, so a shield is worth its size once. */
export function scoringDamage(s: Shield, damage: number): number {
  const again = Math.min(s.healed, damage);
  s.healed -= again;
  return damage - again;
}

/**
 * Heals a shield for one tick, by `perSecond` of its max each second, if it is damaged but not
 * broken and hasn't been hit for `delay` ticks. Returns whether it did.
 */
export function heal(s: Shield, delay: number, perSecond: number): boolean {
  if (s.sinceHit <= delay || s.value <= 0 || s.value >= s.max) return false;
  const before = s.value;
  s.value = Math.min(s.max, s.value + (s.max * perSecond) / 60);
  s.healed += s.value - before;
  return true;
}

/** Advances a shield one tick; burst shields fire any rings that are due. */
export function tickShield(s: Shield, cx: number, cy: number, ctx: ShieldCtx): void {
  if (s.locked > 0) s.locked--;
  s.sinceHit++;
  const regen = regenOf(s);
  if (regen) heal(s, regen.delay, regen.perSecond);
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

/** A Blitz shield too small for the usual threshold would die before its first burst, so it bursts at half. */
export function blitzThreshold(max: number): number {
  return Math.min(BLITZ_THRESHOLD, Math.ceil(max / 2));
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

/**
 * A fan that is never quite the same twice: it is `spread` radians wide, split into equal
 * shares, and each bullet flies at a random angle within its own share, at a random speed
 * up to `pace` (a share of the usual speed) faster or slower.
 */
interface LooseFan {
  count: number;
  spread: number;
  pace: number;
}

interface ReflectOptions {
  /** Multiplies the echo's speed (Leverage: faster, Granularity and Disruption: slower; Blitz's rings have BLITZ_SPEED). */
  speedScale?: number;
  /** Replaces the shot type's echo fan (Granularity: several bullets for every shot). */
  fan?: LooseFan;
  /** Disruption: send the shot on the way it was going (through the shield) instead of at the player. */
  through?: boolean;
}

/** True if this echo goes back the way its shot came (Spam), rather than at the player. */
function goesBack(b: Bullet, opts: ReflectOptions): boolean {
  return !opts.through && !!b.shot && !!SHOTS[b.shot].echoBack;
}

/**
 * A player bullet touching a shield. Usually the shield's own onHit, but a drain-only
 * bullet (Spam fragments) just drains it: it is never
 * reflected and charges no Blitz burst, though it can still set off the final one.
 */
export function hitShield(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult {
  if (b.drainOnly) {
    if (!drain(s, b, ctx)) return 'locked';
    const last = s.type === 'blitz' && s.value === 0;
    if (last) startBurst(ringFrom(b, s.echoColor ?? BLITZ.color), cx, cy, s, ctx);
    ctx.pool.release(b);
    return last ? 'burst' : 'absorb';
  }
  return SHIELDS[s.type].onHit(s, b, cx, cy, ctx);
}

/** Whether the Spam filter stops the next echo bullet. */
function isFiltered(ctx: ShieldCtx): boolean {
  return !!ctx.filtered && ctx.rng.next() < ctx.filtered;
}

/**
 * Turns a player bullet into an enemy bullet sent back at the player: it leaves the
 * shield's edge on the side facing the player, aimed at them with a small random
 * spread, slowed to reflectSpeed() (times speedScale). Standing still is never safe;
 * moving makes the returns trail behind you. The shot type's echo rule decides
 * whether it comes back as one bullet or a fan of copies centred on that aim.
 * With `through`, it instead carries on the way it was heading, out the far side.
 */
function reflectAtTarget(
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
  b.faction = 'enemy';
  // A saved draft that an enemy flew into sets off too.
  b.hold = 0;
  // One sent back the way it came may leave the top once and come in from the bottom.
  if (back) b.wraps = 1;
  ctx.pool.markReflected(b);
  b.tint = s.echoColor ?? color;
  // A boomerang shot should keep falling toward the player, not curve back up.
  if (b.motion === 'boomerang') b.accel = Math.abs(b.accel);
  const def = b.shot ? SHOTS[b.shot] : null;
  const outSpeed = b.speed();
  const speed = reflectSpeed(outSpeed) * (opts.speedScale ?? 1) * (ctx.echoScale ?? 1);
  // Same path as the shot, played slower. Done before the fan copies are made.
  timeScale(b, outSpeed > 0 ? speed / outSpeed : 1);
  // Start just outside the shield, on the line from its centre toward the player
  // (or, going through, on the far side), so the bullet can't clip the shield.
  const toward = opts.through ? heading : back ? heading + Math.PI : Math.atan2(target.y - cy, target.x - cx);
  const reach = s.radius + b.radius + 1;
  b.x = cx + Math.cos(toward) * reach;
  b.y = cy + Math.sin(toward) * reach;
  const spread = exact(b.shot) ? 0 : (def?.echoSpread ?? REFLECT_SPREAD);
  const aim =
    (opts.through ? heading : back ? heading + Math.PI : Math.atan2(target.y - b.y, target.x - b.x)) +
    (spread > 0 ? ctx.rng.range(-spread, spread) : 0);

  const { fan } = opts;
  const { count, gap } = fan ? { count: fan.count, gap: fan.spread / fan.count } : echoOf(b.shot);
  const [homeX, homeY] = homePoint(b.shot, ctx.rng);
  /** Those the Spam filter stops. Released last, since the rest are copied from the first. */
  const stopped: Bullet[] = [];
  // The original bullet takes the first slot; the rest are copies of it, made before it gets its own pace.
  const members = [b];
  while (members.length < count) {
    const c = copyOf(b, ctx.pool);
    if (!c) break;
    members.push(c);
  }
  members.forEach((e, i) => {
    const turn = (i - (count - 1) / 2 + (fan ? ctx.rng.range(-0.5, 0.5) : 0)) * gap;
    const pace = fan ? ctx.rng.range(1 - fan.pace, 1 + fan.pace) : 1;
    timeScale(e, pace);
    const own = speed * pace;
    e.vx = Math.cos(aim + turn) * own;
    e.vy = Math.sin(aim + turn) * own;
    armEcho(e);
    // A homing fan member homes on its own point beside the shot's, spread across
    // the direction it was sent, so the fan arrives as a line rather than a clump.
    const off = turn * HOME_FAN_REACH;
    e.homeDX = homeX - Math.sin(aim) * off;
    e.homeDY = homeY + Math.cos(aim) * off;
    // Spam: each echo bursts after its own random distance.
    const burst = def?.echoBurst;
    e.fuse = burst && own > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / own)) : 0;
    if (isFiltered(ctx)) stopped.push(e);
    else ctx.echoes?.push({ b: e, aimed: !opts.through && !back });
  });
  for (const e of stopped) ctx.pool.release(e);
}

/** Alignment shields copy the echoes of enemies (any shield, Alignment too) this close. */
export const ALIGNMENT_RANGE = 110;

/**
 * Alignment: an echo sent from `from` is copied from `to`'s shield (radius `toRadius`).
 * An aimed echo is turned to aim at the player from there (a fan keeps its shape);
 * one sent through or back is copied parallel. The copy keeps the echo's look, and
 * is never copied again. Returns null if the pool is full or the Spam filter stops it.
 */
export function copyEcho(
  o: EchoOut,
  from: { x: number; y: number },
  to: { x: number; y: number },
  toRadius: number,
  ctx: ShieldCtx,
): Bullet | null {
  if (isFiltered(ctx)) return null;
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
  [c.homeDX, c.homeDY] = rot(o.b.homeDX, o.b.homeDY);
  return c;
}

/**
 * Gives a bullet that just became an echo its shot type's echo behaviour:
 * player homing stops; a type with echoHoming homes on the player instead.
 */
function armEcho(e: Bullet): void {
  const h = e.shot ? SHOTS[e.shot].echoHoming : undefined;
  e.homeDX = e.homeDY = 0;
  e.turnRadius = h?.turnRadius ?? 0;
  e.homeDist = h?.dist ?? 0;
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
    speed: reflectSpeed(spec.speed) * BLITZ_SPEED,
    power: 0,
    motion: 'straight',
    amp: 0,
    freq: 0,
    accel: 0,
    maxSpeed: 0,
    shot: 'stream',
    color: s.echoColor ?? BLITZ.color,
    length: burstLanceLength(s.burstThreshold),
  };
  return chargeBlitz(s, amount, ring, cx, cy, ctx) ? 'burst' : 'absorb';
}

/** A new live bullet with the same state as `src` (null if the pool is full). */
function copyOf(src: Bullet, pool: BulletPool): Bullet | null {
  const b = pool.alloc();
  if (!b) return null;
  b.x = src.x;
  b.y = src.y;
  b.radius = src.radius;
  b.power = src.power;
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
  b.turnRadius = src.turnRadius;
  b.homeDist = src.homeDist;
  b.anchor = src.anchor;
  b.anchorX = src.anchorX;
  b.anchorY = src.anchorY;
  b.returning = src.returning;
  b.wraps = src.wraps;
  b.sideWraps = src.sideWraps;
  b.bounciness = src.bounciness;
  b.bounces = src.bounces;
  b.sideBounces = src.sideBounces;
  b.fuse = src.fuse;
  b.growTo = src.growTo;
  b.length = src.length;
  b.emitTimer = src.emitTimer;
  b.emitLeft = src.emitLeft;
  b.emitAngle = src.emitAngle;
  if (src.reflected) pool.markReflected(b);
  return b;
}

/** How most shields take a hit: it drains them, and they send the shot back. */
function mirror(opts?: ReflectOptions): ShieldDef['onHit'] {
  return function (this: ShieldDef, s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx, opts);
    return 'reflect';
  };
}

/** Plain, the everyday mirror: the shot comes back at you, slowed, with the same size and movement. */
export const PLAIN: ShieldDef = {
  id: 'plain',
  name: 'Plain',
  color: CREAM,
  onHit: mirror(),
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
  onHit: mirror(),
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
 * it bursts: burstRings() rings in quick succession, built from the shot that tipped it
 * over. Payload makes slow rings of big wobbling bullets, Ping fast rings of thin ones.
 * The hit that empties it always sets off a final burst, which outlives the shield.
 */
export const BLITZ: ShieldDef = {
  id: 'blitz',
  name: 'Blitz',
  color: 0x38a8ff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    const fired = chargeBlitz(s, b.power, ringFrom(b, s.echoColor ?? this.color), cx, cy, ctx);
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
  const speed = reflectSpeed(out) * BLITZ_SPEED;
  const k = out > 0 ? speed / out : 1;
  return {
    radius: spec ? spec.radius : src.radius,
    speed,
    power: src.power,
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
  // Slowed like any echo: the same flight, played slower.
  const k = ctx.echoScale ?? 1;
  const speed = r.speed * k;
  // Spam: the whole ring bursts at once, after one random distance.
  const burst = r.shot ? SHOTS[r.shot].echoBurst : undefined;
  const fuse =
    burst && speed > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / speed)) : 0;
  for (let i = 0; i < BLITZ_COUNT; i++) {
    const spoke = angle + (i / BLITZ_COUNT) * Math.PI * 2;
    const x = cx + Math.cos(spoke) * (s.radius + 2);
    const y = cy + Math.sin(spoke) * (s.radius + 2);
    for (let j = 0; j < count; j++) {
      if (isFiltered(ctx)) continue;
      const b = ctx.pool.alloc();
      if (!b) return;
      const a = spoke + (j - (count - 1) / 2) * gap;
      b.x = x;
      b.y = y;
      b.vx = Math.cos(a) * speed;
      b.vy = Math.sin(a) * speed;
      b.radius = r.radius * (ctx.shotSize ?? 1);
      b.power = r.power;
      b.motion = r.motion;
      b.amp = r.amp;
      b.freq = r.freq;
      b.accel = r.accel;
      b.maxSpeed = r.maxSpeed;
      timeScale(b, k);
      b.shot = r.shot;
      b.faction = 'enemy';
      b.tint = r.color;
      ctx.pool.markReflected(b);
      armEcho(b);
      [b.homeDX, b.homeDY] = homePoint(r.shot, ctx.rng);
      b.fuse = fuse;
      if (r.length) {
        // Starts as a stub at the shield's edge and grows out to full length.
        b.length = 1;
        b.growTo = r.length;
      }
    }
  }
}

/** Granularity sends every shot back as this many slow bullets, in a loose fan this wide (radians). */
export const GRANULARITY_COUNT = 3;
export const GRANULARITY_SPREAD = 0.42;
/** Speed of Granularity's echoes, relative to a plain reflection, and how much faster or slower each may be. */
export const GRANULARITY_SPEED = 0.5;
export const GRANULARITY_PACE = 0.2;

/**
 * Granularity: every shot comes back as GRANULARITY_COUNT slow bullets fanned at the player,
 * each a little off in direction and speed. Each is easy to dodge; together they pile up into a
 * slow, uneven field. This replaces
 * the shot type's own echo rule.
 */
export const GRANULARITY: ShieldDef = {
  id: 'granularity',
  name: 'Granularity',
  color: 0xffd447,
  onHit: mirror({ speedScale: GRANULARITY_SPEED, fan: { count: GRANULARITY_COUNT, spread: GRANULARITY_SPREAD, pace: GRANULARITY_PACE } }),
};

/** Resilience: a mirror that regenerates once you stop attacking it, and slowly heals the enemies near it. */
export const RESILIENCE: ShieldDef = {
  id: 'resilience',
  name: 'Resilience',
  color: 0x7fd18b,
  regen: { delay: 60, perSecond: 0.15, nearby: 0.05 },
  onHit: mirror(),
};

/** Speed of Disruption's echoes, relative to a plain reflection. */
export const DISRUPTION_SPEED = 0.8;

/**
 * Disruption: sends the shot on the way it was going, out the far side, slowed. It
 * leaves the top of the screen and comes back in from the bottom, behind you. Before
 * that, one that leaves by a side comes back in from the other, once.
 */
export const DISRUPTION: ShieldDef = {
  id: 'disruption',
  name: 'Disruption',
  color: 0xff9a3c,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    b.wraps = 1;
    b.sideWraps = 1;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, { through: true, speedScale: DISRUPTION_SPEED });
    return 'reflect';
  },
};

/** Synergy: a mirror, and nearby enemies take little damage while it lives (see SYNERGY_DAMAGE). */
export const SYNERGY: ShieldDef = {
  id: 'synergy',
  name: 'Synergy',
  color: 0xe46bff,
  onHit: mirror(),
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

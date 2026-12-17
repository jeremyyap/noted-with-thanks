import type { Bullet, ShotType } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { echoOf, SHOTS } from '../bullets/shots';
import type { Rng } from '../core/rng';

/** The seven sins: normal = Envy (Mirror), amplify = Wrath, burst = Greed, then the rest by name. */
export type ShieldId = 'normal' | 'amplify' | 'burst' | 'sloth' | 'gluttony' | 'pride' | 'lust';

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
  /** Laser: each spoke is a lance this long (px), its tail at the shield's edge. */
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
  /** Burst shields: damage stored toward the next burst. */
  charge: number;
  /** Burst shields: bursts still firing their follow-up rings. */
  bursts: PendingBurst[];
  /** Ticks during which hits are absorbed and do nothing (boss phase changes). */
  locked: number;
  /** Ticks since it last took a hit (Gluttony regenerates once this passes its delay). */
  sinceHit: number;
  /** Burst shields: damage needed to set off a burst; also sets its rings and lance length. */
  burstThreshold: number;
  /** Volley of the last pellet it reflected (Spread pellets of that volley just drain it). */
  lastVolley: number;
}

export interface ShieldCtx {
  pool: BulletPool;
  rng: Rng;
  /** Where reflected shots are aimed: the player. */
  target: { x: number; y: number };
  /** Max random turn per reflected bullet, in radians (the game uses REFLECT_JITTER). */
  jitter: number;
}

/** What a hit did, so the game can play the right effect. */
export type HitResult = 'reflect' | 'absorb' | 'burst' | 'locked';

export interface ShieldDef {
  id: ShieldId;
  name: string;
  color: number;
  onHit(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult;
  /** Regenerates `perSecond` of its max each second once it hasn't been hit for `delay` ticks. */
  regen?: { delay: number; perSecond: number };
}

export const AMPLIFY_SIZE = 1.8;
export const AMPLIFY_SPEED = 1.15;
export const AMPLIFY_MAX_RADIUS = 26;
export const BURST_THRESHOLD = 12;
/** Bullets in each ring. */
export const BURST_COUNT = 12;
/** Damage per ring: a burst fires one ring per this much of its threshold (12 → 3). */
export const BURST_DAMAGE_PER_RING = 4;
/** Rings in one burst, from the shield's threshold. */
export function burstRings(threshold: number): number {
  return Math.max(1, Math.round(threshold / BURST_DAMAGE_PER_RING));
}
/** Rings in a burst at the default threshold. */
export const BURST_RINGS = burstRings(BURST_THRESHOLD);
/**
 * Length of a laser-triggered burst's lances: as long as a laser echo lance grows
 * while the beam deals the threshold's worth of damage (12 → about 126 px).
 */
export function burstLanceLength(threshold: number): number {
  const beam = SHOTS.laser.beam!;
  return (threshold / beam.damagePerTick) * reflectSpeed(SHOTS.laser.spec.speed);
}
export const BURST_RING_GAP = 14;
/** Reflected shots come back slower than they went out, so they stay dodgeable. */
export const REFLECT_SPEED_SCALE = 0.4;
export const REFLECT_MIN_SPEED = 2;
export const REFLECT_MAX_SPEED = 5;

/**
 * Echoes replay the original shot's flight at a slower pace: when an echo moves at
 * k times the shot's speed, its wobble frequency and speed scale by k and its
 * acceleration by k², so it traces the same path, just slower. A boomerang echo
 * therefore turns round as far out as the boomerang itself would have.
 */
export function timeScale(b: Bullet, k: number): void {
  b.amp *= k;
  b.freq *= k;
  b.accel *= k * k;
  b.maxSpeed *= k;
}

/** Gap between the aim points of a homing fan's members, beside the player (px). */
export const HOME_FAN_SPACING = 28;

/** Reflected shots aim at the player, off by up to this many radians either way. */
export const REFLECT_SPREAD = 0.12;
/**
 * On top of that, every reflected bullet (each fan member, each burst ring bullet)
 * gets its own random turn of up to this many radians, so patterns never repeat exactly.
 */
export const REFLECT_JITTER = 0.09;

function jitter(ctx: ShieldCtx, shot: ShotType | null): number {
  return exact(shot) ? 0 : ctx.rng.range(-ctx.jitter, ctx.jitter);
}

/** Laser echoes are aimed exactly: no reflection spread and no per-bullet jitter. */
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
  burstThreshold = BURST_THRESHOLD,
): Shield {
  return { type, value: max, max, radius, charge: 0, bursts: [], locked: 0, sinceHit: 0, burstThreshold, lastVolley: 0 };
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
  s.sinceHit = 0;
  return true;
}

export interface ReflectOptions {
  /** Multiplies the echo's speed (Amplify: faster, Sloth: slower). */
  speedScale?: number;
  /** Replaces the shot type's echo fan (Sloth: many bullets for every shot). */
  fan?: { count: number; gap: number };
  /** Pride: send the shot on the way it was going (through the shield) instead of at the player. */
  through?: boolean;
}

/** True if this echo goes back the way its shot came (Cluster), rather than at the player. */
function goesBack(b: Bullet, opts: ReflectOptions): boolean {
  return !opts.through && !!b.shot && !!SHOTS[b.shot].echoBack;
}

/**
 * A player bullet touching a shield. Usually the shield's own onHit, but:
 * - Cluster splash fragments only drain it; they are never reflected;
 * - a Spread pellet from a volley this shield has already reflected only drains it,
 *   so one volley makes one echo fan per shield.
 */
export function hitShield(s: Shield, b: Bullet, cx: number, cy: number, ctx: ShieldCtx): HitResult {
  const merges = b.volley > 0 && !!b.shot && !!SHOTS[b.shot].mergeVolley;
  if (b.splash || (merges && s.lastVolley === b.volley)) {
    if (!drain(s, b, ctx)) return 'locked';
    ctx.pool.release(b);
    return 'absorb';
  }
  const volley = b.volley;
  const result = SHIELDS[s.type].onHit(s, b, cx, cy, ctx);
  if (merges && result === 'reflect') s.lastVolley = volley;
  return result;
}

/**
 * Turns a player bullet into an enemy bullet sent back at the player: it leaves the
 * shield's edge on the side facing the player, aimed at them with a small random
 * spread, slowed to reflectSpeed() (times speedScale). Standing still is never safe;
 * moving makes the returns trail behind you. The shot type's echo rule decides
 * whether it comes back as one bullet or a fan of copies centred on that aim.
 * With `through`, it instead carries on the way it was heading, out the far side.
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
  b.faction = 'enemy';
  b.volley = 0;
  // An echo never inherits the shell's bottom wrap. One sent back the way it came
  // may leave the top once and come in from the bottom, like the shell did the other way.
  b.wrapsBottom = 0;
  if (back) b.wraps = 1;
  // A fading fragment's echo lasts until it leaves the screen, like any other.
  b.life = 0;
  ctx.pool.markReflected(b);
  b.tint = color;
  // A boomerang shot should keep falling toward the player, not curve back up.
  if (b.motion === 'boomerang') b.accel = Math.abs(b.accel);
  const def = b.shot ? SHOTS[b.shot] : null;
  // A returning shot has slowed on its way out; its echo replays it from launch, so
  // it starts from the launch speed and the shot's own acceleration.
  const returning = b.motion === 'return' && def;
  const outSpeed = returning ? def.spec.speed : b.speed();
  if (returning) {
    b.accel = def.spec.accel ?? 0;
    b.maxSpeed = def.spec.maxSpeed ?? 0;
  }
  const speed = reflectSpeed(outSpeed) * (opts.speedScale ?? 1) * (def?.echoSpeed ?? 1);
  // Same path as the shot, played slower. Done before the fan copies are made.
  timeScale(b, outSpeed > 0 ? speed / outSpeed : 1);
  // Start just outside the shield, on the line from its centre toward the player
  // (or, going through, on the far side), so the bullet can't clip the shield.
  const toward = opts.through ? heading : back ? heading + Math.PI : Math.atan2(target.y - cy, target.x - cx);
  const reach = s.radius + b.radius + 1;
  b.x = cx + Math.cos(toward) * reach;
  b.y = cy + Math.sin(toward) * reach;
  const aim =
    (opts.through ? heading : back ? heading + Math.PI : Math.atan2(target.y - b.y, target.x - b.x)) +
    (exact(b.shot) ? 0 : ctx.rng.range(-REFLECT_SPREAD, REFLECT_SPREAD));

  const { count, gap } = opts.fan ?? echoOf(b.shot);
  for (let i = 0; i < count; i++) {
    // The original bullet takes the first slot; the rest are copies of it.
    const e = i === 0 ? b : copyOf(b, ctx.pool);
    if (!e) break;
    const a = aim + (i - (count - 1) / 2) * gap + jitter(ctx, b.shot);
    e.vx = Math.cos(a) * speed;
    e.vy = Math.sin(a) * speed;
    armEcho(e, cx, cy);
    // A homing fan member homes on its own point beside the player, spread across
    // the direction it was sent, so the fan arrives as a line rather than a clump.
    const off = (i - (count - 1) / 2) * HOME_FAN_SPACING;
    e.homeDX = -Math.sin(aim) * off;
    e.homeDY = Math.cos(aim) * off;
    // Cluster: each echo bursts after its own random distance.
    const burst = def?.echoBurst;
    e.fuse = burst && speed > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / speed)) : 0;
  }
}

/**
 * Gives a bullet that just became an echo its shot type's echo behaviour:
 * - player homing stops; a type with echoHoming homes on the player instead;
 * - a returning (boomerang) bullet flies back to the shield at (cx, cy), not the ship.
 *   (Its slowing and speed cap were already time-scaled from the shot's.)
 */
function armEcho(e: Bullet, cx: number, cy: number): void {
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
  if (e.motion === 'return') {
    e.anchor = 'point';
    e.anchorX = cx;
    e.anchorY = cy;
    e.returning = false;
  }
}

/**
 * One tick of laser contact: drains `amount` (unless the shield is locked). Burst
 * shields also store it, and burst into rings of laser dots like any other shot.
 * The echo lance is sent separately when contact ends (see the game's beam code).
 */
export function beamHit(s: Shield, amount: number, cx: number, cy: number, ctx: ShieldCtx): HitResult {
  if (s.locked > 0) return 'locked';
  s.value = Math.max(0, s.value - amount);
  s.sinceHit = 0;
  if (s.type !== 'burst') return 'absorb';
  s.charge += amount;
  let fired = false;
  while (s.charge >= s.burstThreshold) {
    s.charge -= s.burstThreshold;
    const spec = SHOTS.laser.spec;
    startBurst(
      {
        radius: spec.radius,
        speed: reflectSpeed(spec.speed),
        power: 0,
        windFactor: 0,
        motion: 'straight',
        amp: 0,
        freq: 0,
        accel: 0,
        maxSpeed: 0,
        shot: 'laser',
        color: BURST.color,
        length: burstLanceLength(s.burstThreshold),
      },
      cx,
      cy,
      s,
      ctx,
    );
    fired = true;
  }
  return fired ? 'burst' : 'absorb';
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
  b.fuse = src.fuse;
  b.growTo = src.growTo;
  b.length = src.length;
  b.emitTimer = src.emitTimer;
  b.emitLeft = src.emitLeft;
  b.emitAngle = src.emitAngle;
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
  color: 0xff4f5e,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    // Grow first so the bigger bullet is placed clear of the shield.
    b.radius = Math.min(AMPLIFY_MAX_RADIUS, b.radius * AMPLIFY_SIZE);
    b.amplified = true;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, { speedScale: AMPLIFY_SPEED });
    return 'reflect';
  },
};

/**
 * Swallows every shot and stores its power. Each time the store passes the threshold
 * it bursts: BURST_RINGS rings in quick succession, built from the shot that tipped it
 * over. Orb makes slow rings of big wobbling bullets, Needle fast rings of thin ones,
 * and Spread rings whose every bullet is a small fan (its shot type's echo rule).
 */
export const BURST: ShieldDef = {
  id: 'burst',
  name: 'Burst',
  color: 0xe46bff,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    s.charge += b.power;
    let fired = false;
    while (s.charge >= s.burstThreshold) {
      s.charge -= s.burstThreshold;
      startBurst(ringFrom(b, this.color), cx, cy, s, ctx);
      fired = true;
    }
    ctx.pool.release(b);
    return fired ? 'burst' : 'absorb';
  },
};

/** A burst ring built from the shot that set it off: its size and flight, played slower. */
function ringFrom(src: Bullet, color: number): RingSpec {
  const spec = src.shot ? SHOTS[src.shot].spec : null;
  const out = spec ? spec.speed : src.speed();
  const speed = reflectSpeed(out);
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

/** Fires the first ring now and queues the rest, which tickShield releases. */
function startBurst(ring: RingSpec, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  const angle = ctx.rng.range(0, Math.PI * 2);
  fireRing(ring, angle, cx, cy, s, ctx);
  const rings = burstRings(s.burstThreshold);
  if (rings > 1) {
    s.bursts.push({ ring, ringsLeft: rings - 1, timer: BURST_RING_GAP, angle: angle + Math.PI / BURST_COUNT });
  }
}

/** One ring: BURST_COUNT spokes, each a single bullet or a fan per the shot type's echo rule. */
function fireRing(r: RingSpec, angle: number, cx: number, cy: number, s: Shield, ctx: ShieldCtx): void {
  const { count, gap } = echoOf(r.shot);
  // Cluster: the whole ring bursts at once, after one random distance.
  const burst = r.shot ? SHOTS[r.shot].echoBurst : undefined;
  const fuse =
    burst && r.speed > 0 ? Math.max(1, Math.round(ctx.rng.range(burst.minDist, burst.maxDist) / r.speed)) : 0;
  for (let i = 0; i < BURST_COUNT; i++) {
    const spoke = angle + (i / BURST_COUNT) * Math.PI * 2;
    const x = cx + Math.cos(spoke) * (s.radius + 2);
    const y = cy + Math.sin(spoke) * (s.radius + 2);
    for (let k = 0; k < count; k++) {
      const b = ctx.pool.alloc();
      if (!b) return;
      const a = spoke + (k - (count - 1) / 2) * gap + jitter(ctx, r.shot);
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
      armEcho(b, cx, cy);
      b.fuse = fuse;
      if (r.length) {
        // Starts as a stub at the shield's edge and grows out to full length.
        b.length = 1;
        b.growTo = r.length;
      }
    }
  }
}

/** Sloth sends every shot back as this many slow bullets, in a fan this wide apart. */
export const SLOTH_COUNT = 5;
export const SLOTH_GAP = 0.16;
/** Speed of Sloth's echoes, relative to a plain reflection. */
export const SLOTH_SPEED = 0.5;

/**
 * Sloth: every shot comes back as SLOTH_COUNT slow bullets fanned at the player.
 * Each is easy to dodge; together they pile up into a slow field. This replaces
 * the shot type's own fan (a Spread hit is 5 bullets, not 15).
 */
export const SLOTH: ShieldDef = {
  id: 'sloth',
  name: 'Sloth',
  color: 0x7fd18b,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx, {
      speedScale: SLOTH_SPEED,
      fan: { count: SLOTH_COUNT, gap: SLOTH_GAP },
    });
    return 'reflect';
  },
};

/** Gluttony: a mirror that regenerates once you stop attacking it. */
export const GLUTTONY: ShieldDef = {
  id: 'gluttony',
  name: 'Gluttony',
  color: 0xffd447,
  regen: { delay: 60, perSecond: 0.15 },
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    reflectAtTarget(b, cx, cy, s, this.color, ctx);
    return 'reflect';
  },
};

/**
 * Pride: sends the shot on the way it was going, out the far side, slowed. It
 * leaves the top of the screen and comes back in from the bottom, behind you.
 */
export const PRIDE: ShieldDef = {
  id: 'pride',
  name: 'Pride',
  color: 0xf5ecd0,
  onHit(s, b, cx, cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    b.wraps = 1;
    reflectAtTarget(b, cx, cy, s, this.color, ctx, { through: true });
    return 'reflect';
  },
};

/** Lust: swallows every shot, and nearby enemies can't be damaged while it lives. */
export const LUST: ShieldDef = {
  id: 'lust',
  name: 'Lust',
  color: 0xff6fae,
  onHit(s, b, _cx, _cy, ctx) {
    if (!drain(s, b, ctx)) return 'locked';
    ctx.pool.release(b);
    return 'absorb';
  },
};

export const SHIELDS: Record<ShieldId, ShieldDef> = {
  normal: NORMAL,
  amplify: AMPLIFY,
  burst: BURST,
  sloth: SLOTH,
  gluttony: GLUTTONY,
  pride: PRIDE,
  lust: LUST,
};

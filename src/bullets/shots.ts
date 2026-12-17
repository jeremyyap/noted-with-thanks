import { armEmitter, type EmitterSpec } from './emitter';
import type { Bullet, BulletSpec, ShotType } from './bullet';
import type { BulletPool } from './pool';
import type { Rng } from '../core/rng';

/**
 * How a shot comes back when a shield returns it: `count` bullets in a fan,
 * `gap` radians apart, centred on the direction it's sent. count 1 = a single bullet.
 */
export interface EchoFan {
  count: number;
  gap: number;
}

export interface Homing {
  /** Max turn per tick, in radians. */
  turnRate: number;
  /** How many ticks it keeps homing. */
  ticks: number;
}

/**
 * The laser: a beam, not a bullet. Its echo is a lance that leaves the shield as soon
 * as the beam starts doing damage and keeps growing (its tail stays at the shield)
 * for as long as the beam stays on, up to echoMax; then a new one starts.
 */
export interface BeamSpec {
  /** Shield damage per tick of contact. */
  damagePerTick: number;
  /** Half the beam's width, in px; also how close to a shield's edge it still hits. */
  halfWidth: number;
  /** Longest an echo lance can grow, in px. */
  echoMax: number;
}

/** Cluster: when the shell hits a shield it bursts into short-lived fragments that splash around. */
/**
 * A Cluster echo's mid-air burst: after flying a random distance between minDist and
 * maxDist (px, along its path) it bursts into a ring of `count` fragments that fly
 * on until they leave the screen.
 */
export interface EchoBurstSpec {
  minDist: number;
  maxDist: number;
  count: number;
  speed: number;
  radius: number;
}

export interface ImpactSpec {
  count: number;
  /** Angle the fragments cover, centred on the outward direction from the shield (radians). */
  arc: number;
  speed: number;
  radius: number;
  power: number;
  /** Ticks before a fragment fades out, so the splash stays local. */
  life: number;
}

/** A kind of shot: its stats, how it flies, and the rules shields apply when they send it back. */
export interface ShotDef {
  id: ShotType;
  spec: BulletSpec;
  echo: EchoFan;
  /** Homes on the nearest enemy after launch. */
  homing?: Homing;
  /** Its echo homes on the player. */
  echoHoming?: Homing;
  /** Multiplies its echo's speed (1 = a normal reflection). */
  echoSpeed?: number;
  /** Flies out, slows (spec.accel) and comes back to the ship; its echo does the same to the shield. */
  returns?: boolean;
  /** Fires bullets of its own in flight (Cluster splits). */
  emit?: EmitterSpec;
  /** A continuous beam instead of bullets. */
  beam?: BeamSpec;
  /** Bursts into fragments when it hits a shield. */
  impact?: ImpactSpec;
  /** Times the shot may leave the bottom and come back in at the top (Cluster). */
  wrapsBottom?: number;
  /**
   * Its echo goes back the way the shot came instead of at the player, and may wrap
   * once off the top to come in from the bottom (Cluster). Disruption still sends it on.
   */
  echoBack?: boolean;
  /**
   * Pellets of one volley that hit the same shield share one echo: the first is
   * reflected (with its fan), the rest just drain it (Spread).
   */
  mergeVolley?: boolean;
  /** Its echoes burst in mid-air after a random distance into a ring (Cluster). */
  echoBurst?: EchoBurstSpec;
  /**
   * Extra drawing behind the orb: 'comet' = a short fading tail along the path it
   * actually flew (so turns show); 'boomerang' = two arms trailing back in a V.
   */
  look?: 'comet' | 'boomerang';
}

/** All player shots share one muted colour: they can't hurt you, so they shouldn't draw the eye. */
export const PLAYER_SHOT = 0xbfd4ff;

const SINGLE: EchoFan = { count: 1, gap: 0 };

export const SHOTS: Record<ShotType, ShotDef> = {
  /** Fast, thin, barely moved by wind. Comes back as single fast bullets. */
  needle: {
    id: 'needle',
    spec: { radius: 3, speed: 14, power: 0.9, windFactor: 0.1, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
  },
  /** Medium pellet with some drift. Comes back as a 5-way fan like its own, from mirrors and bursts alike. */
  spread: {
    id: 'spread',
    spec: { radius: 4, speed: 9, power: 0.8, windFactor: 0.5, motion: 'straight', tint: PLAYER_SHOT },
    mergeVolley: true,
    echo: { count: 5, gap: (8 * Math.PI) / 180 },
  },
  /** Slow, big, wobbling, carried by the wind. Comes back as single big bullets. */
  orb: {
    id: 'orb',
    spec: {
      radius: 9,
      speed: 5,
      power: 8,
      windFactor: 1,
      motion: 'sine',
      amp: 1.2,
      freq: 0.15,
      tint: PLAYER_SHOT,
    },
    echo: SINGLE,
  },
  /** Homes on the nearest enemy: easy to aim, low damage. Its echo is quicker and homes on you, gently. */
  seeker: {
    id: 'seeker',
    spec: { radius: 5.5, speed: 7, power: 1.4, windFactor: 0.2, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'comet',
    homing: { turnRate: 0.09, ticks: 90 },
    echoHoming: { turnRate: 0.02, ticks: 60 },
    echoSpeed: 1.35,
  },
  /**
   * Heavy, flies out, slows and comes back to the ship, bent by the wind both ways.
   * Its echo comes at you, overshoots, and returns to the shield: it passes you twice.
   */
  boomerang: {
    id: 'boomerang',
    spec: {
      radius: 7,
      speed: 9,
      power: 14,
      windFactor: 0.6,
      motion: 'return',
      accel: 0.1,
      maxSpeed: 9,
      tint: PLAYER_SHOT,
    },
    echo: SINGLE,
    look: 'boomerang',
    returns: true,
  },
  /**
   * A shell the wind carries. When it hits a shield it bursts into 6 short-lived
   * fragments that splash the enemies packed around the one it hit: for groups.
   */
  cluster: {
    id: 'cluster',
    spec: { radius: 6, speed: 6, power: 4, windFactor: 0.9, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    wrapsBottom: 1,
    echoBack: true,
    echoBurst: { minDist: 90, maxDist: 380, count: 6, speed: 2.2, radius: 3.5 },
    impact: { count: 6, arc: (Math.PI * 4) / 3, speed: 3.5, radius: 3.5, power: 1.5, life: 32 },
  },
  /** A continuous beam: easiest to aim. Its echo is a lance, longer the longer you held it on. */
  laser: {
    id: 'laser',
    spec: { radius: 3, speed: 10, power: 0, windFactor: 0, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    beam: { damagePerTick: 0.3, halfWidth: 3, echoMax: 200 },
  },
};

/** The echo rule for a bullet: its shot type's, or a single bullet for untyped (enemy) shots. */
export function echoOf(shot: ShotType | null): EchoFan {
  return shot ? SHOTS[shot].echo : SINGLE;
}

/** Gives a freshly fired player shot its type's flight behaviour (homing, return, splitting). */
export function launchShot(b: Bullet, def: ShotDef): void {
  b.wrapsBottom = def.wrapsBottom ?? 0;
  b.shot = def.id;
  if (def.homing) {
    b.turnRate = def.homing.turnRate;
    b.homeTicks = def.homing.ticks;
  }
  if (def.returns) {
    b.anchor = 'player';
    b.returning = false;
  }
  if (def.emit) armEmitter(b, def.emit);
}

/**
 * A Cluster shell has hit the shield centred on (cx, cy) with radius `shieldR` at
 * (hx, hy): spawns its fragments just outside the shield, fanned around the
 * outward direction, as player shots that fade after `life` ticks.
 */
export function spawnImpact(
  pool: BulletPool,
  impact: ImpactSpec,
  cx: number,
  cy: number,
  shieldR: number,
  hx: number,
  hy: number,
): void {
  const out = Math.atan2(hy - cy, hx - cx);
  const reach = shieldR + impact.radius + 2;
  for (let i = 0; i < impact.count; i++) {
    const t = impact.count === 1 ? 0 : i / (impact.count - 1) - 0.5;
    const a = out + t * impact.arc;
    const b = pool.alloc();
    if (!b) return;
    b.x = cx + Math.cos(a) * reach;
    b.y = cy + Math.sin(a) * reach;
    b.vx = Math.cos(a) * impact.speed;
    b.vy = Math.sin(a) * impact.speed;
    b.radius = impact.radius;
    b.power = impact.power;
    b.windFactor = 0;
    b.motion = 'straight';
    b.tint = PLAYER_SHOT;
    b.faction = 'player';
    b.life = impact.life;
    // Fragments are plain splash: they don't burst again, and shields soak them up.
    b.shot = null;
    b.splash = true;
  }
}

/**
 * Counts down a bullet's fuse. When it runs out on screen, the bullet bursts into a
 * ring of plain enemy fragments in its colour (random rotation), which fly on until
 * they leave the screen, and is released. Off screen it waits until it is back on
 * (a wrapping echo), so the burst is never wasted. Returns true if it burst.
 */
export function tickFuse(
  b: Bullet,
  pool: BulletPool,
  spec: EchoBurstSpec,
  width: number,
  height: number,
  rng: Rng,
): boolean {
  if (b.fuse <= 0) return false;
  if (b.fuse > 1) {
    b.fuse--;
    return false;
  }
  if (b.x < 0 || b.x > width || b.y < 0 || b.y > height) return false;
  b.fuse = 0;
  const { x, y, tint, faction } = b;
  const rotation = rng.range(0, Math.PI * 2);
  pool.release(b);
  for (let i = 0; i < spec.count; i++) {
    const a = rotation + (i / spec.count) * Math.PI * 2;
    const f = pool.alloc();
    if (!f) return true;
    f.x = x;
    f.y = y;
    f.vx = Math.cos(a) * spec.speed;
    f.vy = Math.sin(a) * spec.speed;
    f.radius = spec.radius;
    f.power = 1;
    f.windFactor = 0;
    f.motion = 'straight';
    f.tint = tint;
    f.faction = faction;
    f.shot = null;
  }
  return true;
}

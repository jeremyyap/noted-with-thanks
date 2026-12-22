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
  /** Shortest an echo lance can be, in px: one cut off sooner goes on growing to this. */
  echoMin: number;
  /** Longest an echo lance can grow, in px. */
  echoMax: number;
}

/**
 * A Spam echo's mid-air burst into a ring of `count` fragments that fly on until they
 * leave the screen. An echo aimed at the player bursts part of the way there (`near`, the
 * least and most, as shares of the distance), and one fragment flies straight at them.
 * One that isn't (Disruption, Blitz rings) bursts after a random minDist to maxDist px.
 */
export interface EchoBurstSpec {
  near: { min: number; max: number };
  minDist: number;
  maxDist: number;
  count: number;
  speed: number;
  radius: number;
}

/** Spam: when the shell hits a shield it bursts into fragments that fly on to the edge of the screen. */
export interface ImpactSpec {
  count: number;
  /** Angle the fragments cover, centred on the outward direction from the shield (radians). */
  arc: number;
  speed: number;
  radius: number;
  power: number;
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
  /** Fires bullets of its own in flight. */
  emit?: EmitterSpec;
  /** A continuous beam instead of bullets. */
  beam?: BeamSpec;
  /** Bursts into fragments when it hits a shield. */
  impact?: ImpactSpec;
  /** One that reaches the bottom of the screen bursts there, its impact fragments fanned upward (Spam). */
  burstsAtBottom?: boolean;
  /** Its echoes burst in mid-air into a ring (Spam). */
  echoBurst?: EchoBurstSpec;
  /**
   * How it is drawn, if not as a plain orb. Extras behind the orb: 'comet' = a short
   * fading tail along the path it actually flew (so turns show). In place of the
   * orb, always a circle the size of the hitbox: 'ring' = hollow; 'rim' = a thick dark
   * rim; 'mine' = a studded rim; 'spin' = a dark body with a lighter spot
   * orbiting its centre.
   */
  look?: ShotLook;
}

export type ShotLook =
  | 'comet' | 'ring' | 'rim' | 'mine' | 'spin'
  // Escorts' own (see escortPatterns.ts).
  | 'square' | 'hexagon' | RoundMark | SquareMark;

/** Escorts' round and square bullets with a mark that suits them (see bulletMarks.ts). */
export type RoundMark = 'pie' | 'screw' | 'recycle' | 'biscuit' | 'bubble' | 'target' | 'ball' | 'arrow';
export type SquareMark = 'letter' | 'parcel' | 'dollar' | 'brick';

/** Looks drawn instead of the orb (the rest are drawn behind it). */
export const ORB_LOOKS: ReadonlySet<ShotLook> = new Set<ShotLook>([
  'ring', 'rim', 'mine', 'spin', 'square', 'hexagon',
  'pie', 'screw', 'recycle', 'biscuit', 'bubble', 'target', 'ball', 'arrow',
  'letter', 'parcel', 'dollar', 'brick',
]);

/** Mines smaller than this are drawn as plain orbs (studs would be invisible). */
export const MINE_MIN_RADIUS = 5;

/**
 * How an enemy's own bullet is drawn: like the weapon that behaves the same way.
 * Exploding or splitting = Spam's mine, bouncing = a spinning spot, homing = Chaser's
 * comet, wobbling = Payload's rim. One that has finished homing is plain, and one waiting to
 * move is hollow. A bullet's own look comes first.
 */
function behaviourLook(b: Bullet): ShotLook | undefined {
  if (b.faction !== 'enemy') return undefined;
  if (b.hold > 0) return 'ring';
  if (b.look) return b.look;
  if (b.emit?.popAfter) return 'mine';
  if (b.bounciness > 0) return 'spin';
  if (b.homeTicks > 0) return 'comet';
  if (b.motion === 'sine') return 'rim';
  return undefined;
}

/**
 * How this bullet is drawn: by its shot type, or by its behaviour if it is an enemy's own. Drain-only bullets (Broadcast's side pellets, Spam's
 * impact fragments) are always plain, so only Broadcast's centre pellet is a ring.
 */
export function lookOf(b: Bullet): ShotLook | undefined {
  const look = b.shot ? SHOTS[b.shot].look : behaviourLook(b);
  if (!look || b.drainOnly) return undefined;
  if (look === 'mine' && b.radius < MINE_MIN_RADIUS) return undefined;
  return look;
}

/** All player shots share one muted colour: they can't hurt you, so they shouldn't draw the eye. */
export const PLAYER_SHOT = 0x7f9ce0;

/** Enemies' own bullets. */
export const WHITE = 0xffffff;
/** The Plain shield and what it sends back: a pale cream, away from Granularity's yellow. */
export const CREAM = 0xffefc4;
/** Whether a bullet is so pale that its glow and trail have to be toned down. */
export const isPale = (tint: number): boolean => tint === WHITE || tint === CREAM;

const SINGLE: EchoFan = { count: 1, gap: 0 };

export const SHOTS: Record<ShotType, ShotDef> = {
  /** Fast, barely moved by wind. Bigger than any drain-only bullet, since it echoes: single bullets, the quickest echoes but dodgeable. */
  ping: {
    id: 'ping',
    spec: { radius: 5, speed: 14, power: 0.9, windFactor: 0.1, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    // A plain reflection would be 5 (the cap): too fast to dodge (playtest). 3.5.
    echoSpeed: 0.7,
  },
  /** Medium pellet with some drift. Comes back as a 5-way fan like its own, from mirrors and bursts alike. */
  broadcast: {
    id: 'broadcast',
    spec: { radius: 3.5, speed: 9, power: 0.8, windFactor: 0.5, motion: 'straight', tint: PLAYER_SHOT },
    echo: { count: 5, gap: (8 * Math.PI) / 180 },
    look: 'ring',
    // A plain reflection would be 3.6, and 3.0 was still too fast to slip a 5-wide fan (playtest). 2.5.
    echoSpeed: 2.5 / 3.6,
  },
  /** Slow, big, weaving widely (30 px either way), carried by the wind. Comes back as single big bullets that weave as widely. */
  payload: {
    id: 'payload',
    spec: {
      radius: 14,
      speed: 5,
      power: 8,
      windFactor: 1,
      motion: 'sine',
      amp: 3,
      freq: 0.1,
      tint: PLAYER_SHOT,
    },
    echo: SINGLE,
    look: 'rim',
  },
  /** Homes on the nearest enemy: big, slow and easy to aim. Its echo homes on you, gently. */
  chaser: {
    id: 'chaser',
    spec: { radius: 8, speed: 5, power: 2.8, windFactor: 0.2, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'comet',
    homing: { turnRate: 0.09, ticks: 126 },
    // The echo is a plain reflection: 40% of the shot's speed (playtest). These two go with
    // that speed: slower means turning less a tick, for longer, to fly the same curve.
    echoHoming: { turnRate: 0.015, ticks: 81 },
  },
  /**
   * Saved in the air while you hold fire, then all sent at once when you let go, each at
   * the enemy nearest to it (see weapons/drafts.ts). So the echoes come in one wave.
   */
  draft: {
    id: 'draft',
    spec: { radius: 6.5, speed: 12, power: 2.5, windFactor: 0.2, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'letter',
    // A plain reflection would be 4.8: too fast for a whole wave. 3.4.
    echoSpeed: 0.7,
  },
  /**
   * Big shells the wind carries, one forward and one backward. The backward one bursts at the
   * bottom of the screen if it hits nothing. When it hits a shield it bursts into 6 fragments
   * that fly on to the edge of the screen, hitting enemies on the way: for groups.
   */
  spam: {
    id: 'spam',
    spec: { radius: 10, speed: 6, power: 4, windFactor: 0.9, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'mine',
    burstsAtBottom: true,
    // A plain reflection would be 2.4: too easy to dodge (playtest). 3.2.
    echoSpeed: 1.35,
    echoBurst: { near: { min: 0.5, max: 0.8 }, minDist: 90, maxDist: 380, count: 10, speed: 3, radius: 3.5 },
    impact: { count: 6, arc: (Math.PI * 4) / 3, speed: 3.5, radius: 3.5, power: 1.5 },
  },
  /** A continuous beam: easiest to aim. Its echo is a lance, longer the longer you held it on. */
  stream: {
    id: 'stream',
    spec: { radius: 3, speed: 10, power: 0, windFactor: 0, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    beam: { damagePerTick: 0.3, halfWidth: 3, echoMin: 80, echoMax: 200 },
  },
};

/** The echo rule for a bullet: its shot type's, or a single bullet for untyped (enemy) shots. */
export function echoOf(shot: ShotType | null): EchoFan {
  return shot ? SHOTS[shot].echo : SINGLE;
}

/** Gives a freshly fired player shot its type's flight behaviour (homing, splitting). */
export function launchShot(b: Bullet, def: ShotDef): void {
  b.shot = def.id;
  if (def.homing) {
    b.turnRate = def.homing.turnRate;
    b.homeTicks = def.homing.ticks;
  }
  if (def.emit) armEmitter(b, def.emit);
}

/** Angle covered by the fragments of a shell that bursts at the bottom of the screen, centred on straight up (radians). */
export const BOTTOM_BURST_ARC = (Math.PI * 7) / 9;

/**
 * A player shell that has reached the bottom of the screen without hitting anything
 * bursts there, its impact fragments fanned upward. Returns true if it burst (the shell
 * is released).
 */
export function tickBottomBurst(b: Bullet, pool: BulletPool, height: number): boolean {
  if (b.faction !== 'player' || !b.shot || b.vy <= 0 || b.y < height - b.radius) return false;
  const { burstsAtBottom, impact } = SHOTS[b.shot];
  if (!burstsAtBottom || !impact) return false;
  const { x, y } = b;
  pool.release(b);
  for (let i = 0; i < impact.count; i++) {
    fragment(pool, impact, x, y, -Math.PI / 2 + (i / (impact.count - 1) - 0.5) * BOTTOM_BURST_ARC);
  }
  return true;
}

/** One impact fragment at (x, y), flying at angle a: a drain-only player shot that lasts until it leaves the screen. */
function fragment(pool: BulletPool, impact: ImpactSpec, x: number, y: number, a: number): void {
  const b = pool.alloc();
  if (!b) return;
  b.x = x;
  b.y = y;
  b.vx = Math.cos(a) * impact.speed;
  b.vy = Math.sin(a) * impact.speed;
  b.radius = impact.radius;
  b.power = impact.power;
  b.windFactor = 0;
  b.motion = 'straight';
  b.tint = PLAYER_SHOT;
  b.faction = 'player';
  // Fragments are plain splash: they don't burst again, and shields soak them up.
  b.shot = null;
  b.drainOnly = true;
}

/**
 * A Spam shell has hit the shield centred on (cx, cy) with radius `shieldR` at
 * (hx, hy): spawns its fragments just outside the shield, fanned around the
 * outward direction, as player shots.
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
    fragment(pool, impact, cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, a);
  }
}

/**
 * Counts down a bullet's fuse. When it runs out on screen, the bullet bursts into a
 * ring of plain enemy fragments in its colour (turned at random, or so that one flies at
 * the player), which fly on until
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
  player: { x: number; y: number },
): boolean {
  if (b.fuse <= 0) return false;
  if (b.fuse > 1) {
    b.fuse--;
    return false;
  }
  if (b.x < 0 || b.x > width || b.y < 0 || b.y > height) return false;
  b.fuse = 0;
  const { x, y, tint, faction } = b;
  const rotation = b.burstAimed ? Math.atan2(player.y - y, player.x - x) : rng.range(0, Math.PI * 2);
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

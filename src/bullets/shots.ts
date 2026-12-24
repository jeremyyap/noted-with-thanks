import { armEmitter, type EmitterSpec } from './emitter';
import type { Bullet, BulletSpec, ShotType } from './bullet';
import type { BulletPool } from './pool';
import { H } from '../config';
import type { Rng } from '../core/rng';

/**
 * How a shot comes back when a shield returns it: `count` bullets in a fan,
 * `gap` radians apart, centred on the direction it's sent. count 1 = a single bullet.
 */
export interface EchoFan {
  count: number;
  gap: number;
}

interface Homing {
  /** The tightest it can turn: the radius of the circle, in px. */
  turnRadius: number;
  /** How far it flies before it stops homing, in px. */
  dist: number;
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
 * A Spam echo's mid-air burst: after flying a random distance between minDist and
 * maxDist (px, along its path) it bursts into a ring of `count` fragments that fly
 * `reach` px and then vanish.
 */
export interface EchoBurstSpec {
  minDist: number;
  maxDist: number;
  count: number;
  speed: number;
  reach: number;
  radius: number;
}

/** Spam: when the shell hits a shield it bursts into fragments that fly `reach` px and then vanish. */
export interface ImpactSpec {
  count: number;
  /** Angle the fragments cover, centred on the outward direction from the shield (radians). */
  arc: number;
  speed: number;
  reach: number;
  radius: number;
  power: number;
}

/** A kind of shot: its stats, how it flies, and the rules shields apply when they send it back. */
export interface ShotDef {
  id: ShotType;
  spec: BulletSpec;
  echo: EchoFan;
  /** Homes after launch: on the nearest enemy, or for Draft on the one it flies at. */
  homing?: Homing;
  /** Its echo homes on the player, or on a random point up to `scatter` px from them that moves with them. */
  echoHoming?: Homing & { scatter: number };
  /** How far off the player its echo may be aimed, either way (radians), if not REFLECT_SPREAD. */
  echoSpread?: number;
  /** Fires bullets of its own in flight. */
  emit?: EmitterSpec;
  /** A continuous beam instead of bullets. */
  beam?: BeamSpec;
  /** Bursts into fragments when it hits a shield. */
  impact?: ImpactSpec;
  /** One that reaches the top or bottom of the screen bursts there, its impact fragments fanned back in (Spam). */
  burstsAtEdge?: boolean;
  /**
   * Its echo goes back the way the shot came instead of at the player, and may wrap
   * once off the top to come in from the bottom (Spam). Disruption still sends it on.
   */
  echoBack?: boolean;
  /** Its echoes burst in mid-air after a random distance into a ring (Spam). */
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
  // Squads' and bosses' own (see squadPatterns.ts and bossMoves.ts).
  | 'square' | 'hexagon' | RoundMark | SquareMark | Silhouette;

/** Squads' round and square bullets with a mark that suits them (see bulletMarks.ts). */
export type RoundMark = 'pie' | 'screw' | 'recycle' | 'biscuit' | 'bubble' | 'target' | 'ball' | 'arrow' | 'coin';
export type SquareMark = 'letter' | 'parcel' | 'dollar' | 'brick';
/** Bosses' bullets that are neither round nor square (see bulletShapes.ts). Their hitbox is still a circle. */
export type Silhouette = 'leaf' | 'drop' | 'heart' | 'star' | 'triangle' | 'slip' | 'diamond' | 'rocket';

/** Looks drawn instead of the orb (the rest are drawn behind it). */
export const ORB_LOOKS: ReadonlySet<ShotLook> = new Set<ShotLook>([
  'ring', 'rim', 'mine', 'spin', 'square', 'hexagon',
  'pie', 'screw', 'recycle', 'biscuit', 'bubble', 'target', 'ball', 'arrow', 'coin',
  'letter', 'parcel', 'dollar', 'brick',
  'leaf', 'drop', 'heart', 'star', 'triangle', 'slip', 'diamond', 'rocket',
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
  if (b.homeDist > 0) return 'comet';
  if (b.motion === 'sine') return 'rim';
  return undefined;
}

/**
 * How this bullet is drawn: by its shot type, or by its behaviour if it is an enemy's own. Drain-only bullets (Spam's
 * impact fragments) are always plain.
 */
export function lookOf(b: Bullet): ShotLook | undefined {
  const look = b.shot ? SHOTS[b.shot].look : behaviourLook(b);
  if (!look || b.drainOnly) return undefined;
  if (look === 'mine' && b.radius < MINE_MIN_RADIUS) return undefined;
  return look;
}

/** Whether it leaves a comet's tail: Chaser's shots do, and every enemy bullet that is homing, whatever it looks like. */
export function hasTail(b: Bullet): boolean {
  return lookOf(b) === 'comet' || (b.faction === 'enemy' && b.homeDist > 0 && b.hold === 0 && !b.shot);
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

/**
 * Every echo flies at 30% of its shot's speed (REFLECT_SPEED_SCALE), so a shot's speed
 * also sets how hard its echo is to dodge.
 */
export const SHOTS: Record<ShotType, ShotDef> = {
  /** The fastest bullet. Bigger than any drain-only bullet, since it echoes: single bullets, the quickest echoes but dodgeable. */
  ping: {
    id: 'ping',
    spec: { radius: 5, speed: 8.75, power: 0.9, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
  },
  /** Hollow pellets, 20% bigger than Ping's, fired as a fan of 3. Each comes back as a single bullet like itself, sprayed wide: unlike Ping's, which come straight at you. */
  broadcast: {
    id: 'broadcast',
    spec: { radius: 6, speed: 6.25, power: 1.4, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'ring',
    // 35° either way.
    echoSpread: 0.61,
  },
  /** Slow, big, weaving widely (30 px either way), each shot the other way from the last. Comes back as single big bullets that weave as widely. */
  payload: {
    id: 'payload',
    spec: {
      radius: 14,
      speed: 5,
      power: 3.4,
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
    spec: { radius: 8, speed: 5, power: 2.8, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'comet',
    homing: { turnRadius: 55.56, dist: 630 },
    echoHoming: { turnRadius: 133.3, dist: 162, scatter: 100 },
  },
  /**
   * Saved in the air while you hold fire, then all sent at once when you let go, each at
   * the enemy nearest to it (see weapons/drafts.ts). So the echoes come in one wave.
   */
  draft: {
    id: 'draft',
    spec: { radius: 6.5, speed: 8.4, power: 1.5, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'letter',
    // Barely: enough for an enemy that sways, but not for one that dashes. Starts when it is sent.
    homing: { turnRadius: 1600, dist: 400 },
    // Aimed tightly, the whole wave misses after one sidestep (playtest).
    echoSpread: 0.35,
  },
  /**
   * Big shells, one forward and one backward. Each bursts at the edge of
   * the screen, top or bottom, if it hits nothing. When it hits a shield it bursts into 6 fragments
   * that fly half the screen's height, hitting enemies on the way: for groups.
   */
  spam: {
    id: 'spam',
    spec: { radius: 10, speed: 6, power: 6, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    look: 'mine',
    burstsAtEdge: true,
    echoBack: true,
    echoBurst: { minDist: 80, maxDist: 340, count: 6, speed: 1.65, reach: (H * 3) / 8, radius: 3.5 },
    impact: { count: 6, arc: (Math.PI * 4) / 3, speed: 3.5, reach: H / 2, radius: 3.5, power: 3 },
  },
  /** A continuous beam: easiest to aim. Its echo is a lance, longer the longer you held it on. */
  stream: {
    id: 'stream',
    spec: { radius: 3, speed: 10, power: 0, motion: 'straight', tint: PLAYER_SHOT },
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
    b.turnRadius = def.homing.turnRadius;
    b.homeDist = def.homing.dist;
  }
  if (def.emit) armEmitter(b, def.emit);
}

/** Angle covered by the fragments of a shell that bursts at the top or bottom of the screen, centred on straight back in (radians). */
const EDGE_BURST_ARC = (Math.PI * 7) / 9;

/**
 * A player shell that has reached the top or bottom of the screen without hitting anything
 * bursts there, its impact fragments fanned back in. Returns true if it burst (the shell
 * is released).
 */
export function tickEdgeBurst(b: Bullet, pool: BulletPool, height: number): boolean {
  if (b.faction !== 'player' || !b.shot) return false;
  const top = b.vy < 0 && b.y <= b.radius;
  if (!top && !(b.vy > 0 && b.y >= height - b.radius)) return false;
  const { burstsAtEdge, impact } = SHOTS[b.shot];
  if (!burstsAtEdge || !impact) return false;
  const { x, y, boost } = b;
  const size = sizeOf(b);
  pool.release(b);
  const inward = top ? Math.PI / 2 : -Math.PI / 2;
  for (let i = 0; i < impact.count; i++) {
    fragment(pool, impact, x, y, inward + (i / (impact.count - 1) - 0.5) * EDGE_BURST_ARC, boost, size);
  }
  return true;
}

/** How much bigger than usual a player shot was fired (Strongly worded email). */
export function sizeOf(b: Bullet): number {
  return b.shot ? b.radius / SHOTS[b.shot].spec.radius : 1;
}

/** One impact fragment at (x, y), flying at angle a: a drain-only player shot that vanishes after its reach. */
function fragment(pool: BulletPool, impact: ImpactSpec, x: number, y: number, a: number, boost: number, size: number): void {
  const b = pool.alloc();
  if (!b) return;
  b.x = x;
  b.y = y;
  b.vx = Math.cos(a) * impact.speed;
  b.vy = Math.sin(a) * impact.speed;
  b.life = Math.round(impact.reach / impact.speed);
  b.radius = impact.radius * size;
  b.boost = boost;
  b.power = impact.power * boost;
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
 * outward direction, as player shots with the shell's own damage and size multipliers.
 */
export function spawnImpact(
  pool: BulletPool,
  impact: ImpactSpec,
  cx: number,
  cy: number,
  shieldR: number,
  hx: number,
  hy: number,
  boost = 1,
  size = 1,
): void {
  const out = Math.atan2(hy - cy, hx - cx);
  const reach = shieldR + impact.radius * size + 2;
  for (let i = 0; i < impact.count; i++) {
    const t = impact.count === 1 ? 0 : i / (impact.count - 1) - 0.5;
    const a = out + t * impact.arc;
    fragment(pool, impact, cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, a, boost, size);
  }
}

/**
 * Counts down a bullet's fuse. When it runs out on screen, the bullet bursts into a
 * ring of plain enemy fragments in its colour (random rotation), which vanish after
 * the spec's reach, and is released. Off screen it waits until it is back on
 * (a wrapping echo), so the burst is never wasted. `size` and `pace` multiply the
 * fragments' size and speed (upgrades). Returns true if it burst.
 */
export function tickFuse(
  b: Bullet,
  pool: BulletPool,
  spec: EchoBurstSpec,
  width: number,
  height: number,
  rng: Rng,
  size = 1,
  pace = 1,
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
    f.vx = Math.cos(a) * spec.speed * pace;
    f.vy = Math.sin(a) * spec.speed * pace;
    // The same reach at any pace.
    f.life = Math.round(spec.reach / (spec.speed * pace));
    f.radius = spec.radius * size;
    f.power = 1;
    f.motion = 'straight';
    f.tint = tint;
    f.faction = faction;
    f.shot = null;
  }
  return true;
}

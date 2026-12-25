import type { EmitterSpec } from './emitter';
import type { ShotLook } from './shots';

export type Faction = 'player' | 'enemy';

/**
 * Positions kept for a comet tail (one per tick): enough for a tail of a few radii
 * even on a big, slow echo. The view draws only as much of it as it needs.
 */
export const TRAIL_LEN = 16;
export type Motion = 'straight' | 'sine' | 'accel' | 'boomerang' | 'brake' | 'return' | 'tide' | 'swirl';
/** Kinds of player shot; each carries its own stats and reflection rules (see shots.ts). */
export type ShotType = 'ping' | 'broadcast' | 'payload' | 'chaser' | 'draft' | 'spam' | 'stream';

/**
 * One bullet slot. Player shots, enemy shots and reflected shots all share this shape,
 * which is what lets a shield turn a player shot into an enemy shot in place.
 *
 * vx/vy is the bullet's own (base) velocity; motion patterns add to it.
 */
export class Bullet {
  alive = false;
  /** Position in the pool's active list; maintained by BulletPool. */
  activeIdx = -1;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  radius = 4;
  /** About to be wiped off the screen: it still flies, but can't hurt you or fire anything (see wipe.ts). */
  doomed = false;
  /** The share its radius grows by each tick, up to maxRadius (0 = stays the same size). */
  grow = 0;
  maxRadius = 0;
  power = 1;
  /** Player shots: the damage multiplier it was fired with, already in `power` (its fragments get it too). */
  boost = 1;

  motion: Motion = 'straight';
  /** sine: wobble amplitude (px/tick) and angular frequency (rad/tick). */
  amp = 0;
  freq = 0;
  phase = 0;
  /**
   * accel: speed gained per tick, up to maxSpeed. boomerang: vy gained per tick.
   * brake: fraction of speed lost per tick, so the bullet glides to a stop, or down to maxSpeed.
   * swirl: brakes too, and winds out from its anchor in a spiral, in the end `amp` radians off from straight away from it.
   * return: speed lost per tick on the way out, then gained on the way back (up to maxSpeed).
   * tide: how far it turns about its anchor per tick (radians). It goes `amp` px out and back, `freq` radians of
   * half a turn per tick, setting off at angle `phase`, and eases to a stop in between.
   */
  accel = 0;
  maxSpeed = 0;

  age = 0;
  faction: Faction = 'enemy';
  reflected = false;
  amplified = false;
  /** Player shot type (kept through reflection, so echoes and bursts follow its rules); null for enemy shots. */
  shot: ShotType | null = null;
  /** Colour says what the bullet is: yours, an enemy's, or reflected (its shield's colour). */
  tint = 0xffffff;

  /**
   * Homing: turns toward its target along a circle of radius turnRadius (px) at the tightest,
   * for homeDist more px of flight (0 = not homing). Both are distances, so its path doesn't
   * depend on its speed. Player shots home on the nearest enemy, enemy bullets on the player.
   */
  turnRadius = 0;
  homeDist = 0;
  /** Enemy bullets home on the player plus this offset (fanned echoes keep their spread). */
  homeDX = 0;
  homeDY = 0;

  /**
   * Return flight (motion 'return'): slows down, then flies back to its anchor (the
   * point anchorX/anchorY) and is removed on arrival.
   */
  anchor: 'point' | null = null;
  anchorX = 0;
  anchorY = 0;
  returning = false;
  /** Becomes a laser from the edge of the screen when it gets there, to `beamShort` px from its anchor, in this colour, `beamPace` times as quick as usual (0 = doesn't). */
  beamPace = 0;
  beamTint = 0;
  beamShort = 0;
  /** Its glow while it can't hurt you yet: the colour, and how many times its radius it reaches (0 = none). */
  warnTint = 0;
  warnReach = 0;

  /** Times it can still leave the top of the screen and come back in from the bottom. */
  wraps = 0;
  /** Times it can still leave one side and come back in from the other, until it has used up its wraps off the top (Disruption). */
  sideWraps = 0;
  /**
   * Bouncing: the share of its falling speed it keeps when it bounces off the bottom of
   * the screen (0 = doesn't bounce), and how many of those bounces it has left. It
   * bounces off the sides for as long as it lives, unless `sideBounces` limits that.
   */
  bounciness = 0;
  bounces = 0;
  /** How many times it bounces off a side before it flies on out (0 = no limit). */
  sideBounces = 0;
  /** Ticks until it bursts into a ring of fragments (Spam echoes); 0 = never. */
  fuse = 0;
  /** A lance still growing to this length (Blitz lances); 0 = done. */
  growTo = 0;
  /** Drains shields but is never reflected (Spam fragments). */
  drainOnly = false;

  /**
   * Lances (laser echoes) and lasers: a line this long trailing behind (x, y) against the
   * direction of travel, `radius` thick. 0 for ordinary round bullets.
   */
  length = 0;

  /** Ticks left as a warning that can't hurt you: a thin line for an enemy laser (see laser.ts), and faint for any other. */
  arming = 0;
  /** A laser that a bomb or a lost life doesn't take away: it goes back to a warning for this many ticks (0 = it does). */
  relights = 0;

  /** Ticks it stays where it is before it starts to move; Infinity for a saved draft (Draft), until it is sent. */
  hold = 0;
  /** An enemy bullet drawn some other way than its behaviour says (see lookOf). */
  look: ShotLook | null = null;

  /** Ticks left before it is removed; 0 = lasts until it leaves the screen. */
  life = 0;

  /** Recent positions for a comet tail: a ring buffer, newest at trailI - 1. */
  readonly trailX = new Float32Array(TRAIL_LEN);
  readonly trailY = new Float32Array(TRAIL_LEN);
  trailN = 0;
  trailI = 0;

  /** Makes this bullet fire bullets of its own (see emitter.ts); null for none. */
  emit: EmitterSpec | null = null;
  /** Ticks until the next volley, volleys left, and the ring's current turn. */
  emitTimer = 0;
  emitLeft = 0;
  emitAngle = 0;

  constructor(readonly id: number) {}

  reset(): void {
    this.x = this.y = this.vx = this.vy = 0;
    this.radius = 4;
    this.doomed = false;
    this.grow = this.maxRadius = 0;
    this.power = 1;
    this.boost = 1;
    this.motion = 'straight';
    this.amp = this.freq = this.phase = this.accel = this.maxSpeed = 0;
    this.age = 0;
    this.faction = 'enemy';
    this.reflected = false;
    this.amplified = false;
    this.shot = null;
    this.tint = 0xffffff;
    this.emit = null;
    this.turnRadius = this.homeDist = 0;
    this.homeDX = this.homeDY = 0;
    this.anchor = null;
    this.anchorX = this.anchorY = 0;
    this.returning = false;
    this.beamPace = this.beamTint = this.beamShort = 0;
    this.warnTint = this.warnReach = 0;
    this.wraps = this.sideWraps = 0;
    this.bounciness = this.bounces = this.sideBounces = 0;
    this.fuse = 0;
    this.growTo = 0;
    this.drainOnly = false;
    this.length = 0;
    this.arming = this.relights = this.hold = 0;
    this.look = null;
    this.life = 0;
    this.trailN = this.trailI = 0;
    this.emitTimer = this.emitLeft = this.emitAngle = 0;
  }

  speed(): number {
    return Math.hypot(this.vx, this.vy);
  }
}

/** Everything needed to spawn a bullet of a given kind; used by weapons and bursts. */
export interface BulletSpec {
  radius: number;
  speed: number;
  power: number;
  motion: Motion;
  amp?: number;
  freq?: number;
  accel?: number;
  maxSpeed?: number;
  tint: number;
}

export function applySpec(b: Bullet, spec: BulletSpec, angle: number, speed = spec.speed): void {
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.radius = spec.radius;
  b.power = spec.power;
  b.motion = spec.motion;
  b.amp = spec.amp ?? 0;
  b.freq = spec.freq ?? 0;
  b.accel = spec.accel ?? 0;
  b.maxSpeed = spec.maxSpeed ?? 0;
  b.tint = spec.tint;
}

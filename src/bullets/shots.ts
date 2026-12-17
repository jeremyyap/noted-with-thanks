import { armEmitter, type EmitterSpec } from './emitter';
import type { Bullet, BulletSpec, ShotType } from './bullet';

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

/** The laser: a beam, not a bullet. Its echo is a lance whose length grows with contact time. */
export interface BeamSpec {
  /** Shield damage per tick of contact. */
  damagePerTick: number;
  /** Half the beam's width, in px; also how close to a shield's edge it still hits. */
  halfWidth: number;
  /** Echo lance length: echoMin plus echoPerTick for each tick of contact, up to echoMax. */
  echoMin: number;
  echoPerTick: number;
  echoMax: number;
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
  /** Flies out, slows (spec.accel) and comes back to the ship; its echo does the same to the shield. */
  returns?: boolean;
  /** Fires bullets of its own in flight (Cluster splits). */
  emit?: EmitterSpec;
  /** A continuous beam instead of bullets. */
  beam?: BeamSpec;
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
  /** Medium pellet with some drift. Comes back as a 3-way fan, from mirrors and bursts alike. */
  spread: {
    id: 'spread',
    spec: { radius: 4, speed: 9, power: 0.8, windFactor: 0.5, motion: 'straight', tint: PLAYER_SHOT },
    echo: { count: 3, gap: 0.2 },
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
  /** Homes on the nearest enemy: easy to aim, low damage. Its echo homes on you for a while. */
  seeker: {
    id: 'seeker',
    spec: { radius: 3.5, speed: 7, power: 0.8, windFactor: 0.2, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    homing: { turnRate: 0.09, ticks: 90 },
    echoHoming: { turnRate: 0.035, ticks: 90 },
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
    returns: true,
  },
  /** A light shell the wind carries, which splits forward into 6 fragments: for groups. */
  cluster: {
    id: 'cluster',
    spec: { radius: 6, speed: 6, power: 2, windFactor: 0.9, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    emit: {
      shape: 'forward',
      count: 6,
      spread: 1.1,
      delay: 40,
      every: 1,
      times: 1,
      popAfter: true,
      child: { speed: 5, radius: 3.5, power: 1.5 },
    },
  },
  /** A continuous beam: easiest to aim. Its echo is a lance, longer the longer you held it on. */
  laser: {
    id: 'laser',
    spec: { radius: 3, speed: 10, power: 0, windFactor: 0, motion: 'straight', tint: PLAYER_SHOT },
    echo: SINGLE,
    beam: { damagePerTick: 0.38, halfWidth: 3, echoMin: 14, echoPerTick: 2.2, echoMax: 200 },
  },
};

/** The echo rule for a bullet: its shot type's, or a single bullet for untyped (enemy) shots. */
export function echoOf(shot: ShotType | null): EchoFan {
  return shot ? SHOTS[shot].echo : SINGLE;
}

/** Gives a freshly fired player shot its type's flight behaviour (homing, return, splitting). */
export function launchShot(b: Bullet, def: ShotDef): void {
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

/** Lance length for a laser echo after `ticks` of contact. */
export function lanceLength(beam: BeamSpec, ticks: number): number {
  return Math.min(beam.echoMax, beam.echoMin + beam.echoPerTick * ticks);
}

import type { BulletSpec, ShotType } from './bullet';

/**
 * How a shot comes back when a shield returns it: `count` bullets in a fan,
 * `gap` radians apart, centred on the direction it's sent. count 1 = a single bullet.
 */
export interface EchoFan {
  count: number;
  gap: number;
}

/** A kind of shot: its stats, and the rules shields apply when they send it back. */
export interface ShotDef {
  id: ShotType;
  spec: BulletSpec;
  echo: EchoFan;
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
};

/** The echo rule for a bullet: its shot type's, or a single bullet for untyped (enemy) shots. */
export function echoOf(shot: ShotType | null): EchoFan {
  return shot ? SHOTS[shot].echo : SINGLE;
}

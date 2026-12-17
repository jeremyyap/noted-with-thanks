import { applySpec, type BulletSpec, type ShotType } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { launchShot, SHOTS } from '../bullets/shots';

export type WeaponId = ShotType;

export interface FireContext {
  x: number;
  y: number;
  focus: boolean;
  pool: BulletPool;
  /** Id of this trigger pull, given to every bullet it fires (0 = none). */
  volley?: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** Ticks between shots. */
  fireInterval: number;
  color: number;
  /** The shot type it fires; stats and reflection rules live there. */
  shot: ShotType;
  /** Shorthand for SHOTS[shot].spec. */
  bullet: BulletSpec;
  /** What it means for the player, shown in the HUD. */
  blurb: string;
  fire(ctx: FireContext): void;
}

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;
const DEG = Math.PI / 180;

function shoot(ctx: FireContext, def: WeaponDef, x: number, angle: number): void {
  const b = ctx.pool.alloc();
  if (!b) return;
  applySpec(b, def.bullet, angle);
  b.x = x;
  // From the nose, or the tail for shots fired backward.
  b.y = ctx.y + (Math.sin(angle) > 0 ? 12 : -12);
  b.faction = 'player';
  b.volley = ctx.volley ?? 0;
  launchShot(b, SHOTS[def.shot]);
}

/** Twin streams of needle shots. */
export const NEEDLE: WeaponDef = {
  id: 'needle',
  name: 'Needle',
  fireInterval: 5,
  color: 0x7fd8ff,
  blurb: 'fast · thin · ignores wind',
  shot: 'needle',
  bullet: SHOTS.needle.spec,
  fire(ctx) {
    const gap = ctx.focus ? 5 : 9;
    shoot(ctx, this, ctx.x - gap, UP);
    shoot(ctx, this, ctx.x + gap, UP);
  },
};

/** A 5-way fan of spread shots: lots of hits, and each comes back as a fan. */
export const SPREAD: WeaponDef = {
  id: 'spread',
  name: 'Spread',
  fireInterval: 7,
  color: 0x9dff8a,
  blurb: 'wide fan · many hits · some drift',
  shot: 'spread',
  bullet: SHOTS.spread.spec,
  fire(ctx) {
    const step = (ctx.focus ? 4 : 11) * DEG;
    for (let i = -2; i <= 2; i++) shoot(ctx, this, ctx.x, UP + i * step);
  },
};

/** One orb shot at a time: big and slow, so its echoes are big but easy to read. */
export const ORB: WeaponDef = {
  id: 'orb',
  name: 'Orb',
  fireInterval: 16,
  color: 0xd59bff,
  blurb: 'slow · heavy · rides the wind',
  shot: 'orb',
  bullet: SHOTS.orb.spec,
  fire(ctx) {
    shoot(ctx, this, ctx.x, UP);
  },
};

/** Two homing shots angled outward: they find their own way to the nearest enemy. */
export const SEEKER: WeaponDef = {
  id: 'seeker',
  name: 'Seeker',
  shot: 'seeker',
  fireInterval: 12,
  color: 0x6fffd2,
  blurb: 'homing · easy to aim · echoes chase you',
  bullet: SHOTS.seeker.spec,
  fire(ctx) {
    const out = (ctx.focus ? 12 : 26) * DEG;
    shoot(ctx, this, ctx.x - 6, UP - out);
    shoot(ctx, this, ctx.x + 6, UP + out);
  },
};

/** One heavy boomerang at a time-ish: it comes back to you, and so does its echo. */
export const BOOMERANG: WeaponDef = {
  id: 'boomerang',
  name: 'Boomerang',
  shot: 'boomerang',
  fireInterval: 28,
  color: 0xffc46b,
  blurb: 'heavy · comes back · echo passes you twice',
  bullet: SHOTS.boomerang.spec,
  fire(ctx) {
    shoot(ctx, this, ctx.x, UP);
  },
};

/** A shell that rides the wind and bursts on impact, splashing the enemies around: for groups. */
export const CLUSTER: WeaponDef = {
  id: 'cluster',
  name: 'Cluster',
  shot: 'cluster',
  fireInterval: 24,
  color: 0xff8fd0,
  blurb: 'fires backward · wraps to the top · bursts on impact',
  bullet: SHOTS.cluster.spec,
  fire(ctx) {
    // Backward: it hits what's behind you, then leaves the bottom and falls from the top.
    shoot(ctx, this, ctx.x, DOWN);
  },
};

/** A continuous beam straight up. The game handles it (see Game.updateBeam); fire() spawns nothing. */
export const LASER: WeaponDef = {
  id: 'laser',
  name: 'Laser',
  shot: 'laser',
  fireInterval: 1,
  color: 0xff6b6b,
  blurb: 'beam · easiest to aim · echo lance grows while you hold',
  bullet: SHOTS.laser.spec,
  fire() {},
};

export const WEAPONS: WeaponDef[] = [NEEDLE, SPREAD, ORB, SEEKER, BOOMERANG, CLUSTER, LASER];

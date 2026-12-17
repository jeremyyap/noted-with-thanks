import { applySpec, type BulletSpec, type ShotType } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { SHOTS } from '../bullets/shots';

export type WeaponId = 'needle' | 'spread' | 'orb';

export interface FireContext {
  x: number;
  y: number;
  focus: boolean;
  pool: BulletPool;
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
const DEG = Math.PI / 180;

function shoot(ctx: FireContext, def: WeaponDef, x: number, angle: number): void {
  const b = ctx.pool.alloc();
  if (!b) return;
  applySpec(b, def.bullet, angle);
  b.x = x;
  b.y = ctx.y - 12;
  b.faction = 'player';
  b.shot = def.shot;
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

export const WEAPONS: WeaponDef[] = [NEEDLE, SPREAD, ORB];

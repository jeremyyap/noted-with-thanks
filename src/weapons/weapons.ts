import { applySpec, type BulletSpec, type WeaponId } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';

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
  bullet: BulletSpec;
  /** What it means for the player, shown in the HUD. */
  blurb: string;
  fire(ctx: FireContext): void;
}

/** All player shots share one muted colour: they can't hurt you, so they shouldn't draw the eye. */
export const PLAYER_SHOT = 0xbfd4ff;

const UP = -Math.PI / 2;
const DEG = Math.PI / 180;

function shoot(ctx: FireContext, def: WeaponDef, x: number, angle: number): void {
  const b = ctx.pool.alloc();
  if (!b) return;
  applySpec(b, def.bullet, angle);
  b.x = x;
  b.y = ctx.y - 12;
  b.faction = 'player';
  b.weapon = def.id;
}

/** Fast, thin, barely moved by wind: reflections come back fast but as narrow lines. */
export const NEEDLE: WeaponDef = {
  id: 'needle',
  name: 'Needle',
  fireInterval: 4,
  color: 0x7fd8ff,
  blurb: 'fast · thin · ignores wind',
  bullet: { radius: 3, speed: 14, power: 1, windFactor: 0.1, motion: 'straight', tint: PLAYER_SHOT },
  fire(ctx) {
    const gap = ctx.focus ? 5 : 9;
    shoot(ctx, this, ctx.x - gap, UP);
    shoot(ctx, this, ctx.x + gap, UP);
  },
};

/** Wide fan: lots of hits, so lots of reflections that keep spreading outward. */
export const SPREAD: WeaponDef = {
  id: 'spread',
  name: 'Spread',
  fireInterval: 7,
  color: 0x9dff8a,
  blurb: 'wide fan · many hits · some drift',
  bullet: { radius: 4, speed: 9, power: 0.8, windFactor: 0.5, motion: 'straight', tint: PLAYER_SHOT },
  fire(ctx) {
    const step = (ctx.focus ? 4 : 11) * DEG;
    for (let i = -2; i <= 2; i++) shoot(ctx, this, ctx.x, UP + i * step);
  },
};

/** Slow, heavy, wobbling and carried by wind: reflections are big but easy to read. */
export const ORB: WeaponDef = {
  id: 'orb',
  name: 'Orb',
  fireInterval: 16,
  color: 0xd59bff,
  blurb: 'slow · heavy · rides the wind',
  bullet: {
    radius: 9,
    speed: 5,
    power: 8,
    windFactor: 1,
    motion: 'sine',
    amp: 1.2,
    freq: 0.15,
    tint: PLAYER_SHOT,
  },
  fire(ctx) {
    shoot(ctx, this, ctx.x, UP);
  },
};

export const WEAPONS: WeaponDef[] = [NEEDLE, SPREAD, ORB];

export function weaponById(id: WeaponId): WeaponDef {
  return WEAPONS.find((w) => w.id === id)!;
}

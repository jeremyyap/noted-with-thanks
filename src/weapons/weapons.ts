import { applySpec, type Bullet, type BulletSpec, type ShotType } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { launchShot, SHOTS } from '../bullets/shots';
import { MAX_DRAFTS, savedDrafts } from './drafts';

export type WeaponId = ShotType;

interface FireContext {
  x: number;
  y: number;
  focus: boolean;
  pool: BulletPool;
  /** Multiplies each shot's damage (weapon level, upgrades). */
  power?: number;
  /** Multiplies each shot's size (Strongly worded email). */
  size?: number;
  /** Shots fired before this one (Payload's weave alternates). */
  fired?: number;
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

function shoot(ctx: FireContext, def: WeaponDef, x: number, angle: number, spec = def.bullet): Bullet | null {
  const b = ctx.pool.alloc();
  if (!b) return null;
  applySpec(b, spec, angle);
  b.x = x;
  // From the nose, or the tail for shots fired backward.
  b.y = ctx.y + (Math.sin(angle) > 0 ? 12 : -12);
  b.faction = 'player';
  b.boost = ctx.power ?? 1;
  b.power *= b.boost;
  b.radius *= ctx.size ?? 1;
  launchShot(b, SHOTS[def.shot]);
  return b;
}

/** Twin streams of needle shots. */
export const PING: WeaponDef = {
  id: 'ping',
  name: 'Ping',
  fireInterval: 5,
  color: 0x7fd8ff,
  blurb: 'fast · reliable',
  shot: 'ping',
  bullet: SHOTS.ping.spec,
  fire(ctx) {
    const gap = ctx.focus ? 5 : 9;
    shoot(ctx, this, ctx.x - gap, UP);
    shoot(ctx, this, ctx.x + gap, UP);
  },
};

/** Broadcast's centre pellet: bigger and stronger than the rest, and the only one that echoes. */
export const BROADCAST_CENTRE = { ...SHOTS.broadcast.spec, radius: 5.5, power: 1.4 };

/** A 5-way fan: the side pellets only drain shields; the bigger centre one comes back as a fan. */
export const BROADCAST: WeaponDef = {
  id: 'broadcast',
  name: 'Broadcast',
  fireInterval: 7,
  color: 0x9dff8a,
  blurb: 'wide fan · many hits',
  shot: 'broadcast',
  bullet: SHOTS.broadcast.spec,
  fire(ctx) {
    const step = (ctx.focus ? 4 : 8) * DEG;
    for (let i = -2; i <= 2; i++) {
      const b = shoot(ctx, this, ctx.x, UP + i * step, i === 0 ? BROADCAST_CENTRE : this.bullet);
      // Only the centre pellet is reflected (as a 5-way fan); the rest just drain.
      if (b && i !== 0) b.drainOnly = true;
    }
  },
};

/** One orb shot at a time: big, slow and weaving, first one way and then the other, and so do its echoes. */
export const PAYLOAD: WeaponDef = {
  id: 'payload',
  name: 'Payload',
  fireInterval: 8,
  color: 0xd59bff,
  blurb: 'big · weaves both ways',
  shot: 'payload',
  bullet: SHOTS.payload.spec,
  fire(ctx) {
    const b = shoot(ctx, this, ctx.x, UP);
    if (b && (ctx.fired ?? 0) % 2 === 1) b.phase = Math.PI;
  },
};

/** One big, slow homing shot: it finds its own way to the nearest enemy. */
export const CHASER: WeaponDef = {
  id: 'chaser',
  name: 'Chaser',
  shot: 'chaser',
  fireInterval: 12,
  color: 0x6fffd2,
  blurb: 'homing · easy to aim · pushback chases you',
  bullet: SHOTS.chaser.spec,
  fire(ctx) {
    shoot(ctx, this, ctx.x, UP);
  },
};

/** Ticks after sending before you can save again, so tapping isn't as good as saving up. */
export const SEND_COOLDOWN = 20;

/**
 * Hold fire to save emails in the air around you. Let go, or save MAX_DRAFTS, and they are
 * all sent, each at the enemy nearest to it (the game calls sendDrafts).
 */
export const DRAFT: WeaponDef = {
  id: 'draft',
  name: 'Draft',
  shot: 'draft',
  fireInterval: 5,
  color: 0xffc46b,
  blurb: 'hold to save up · let go to send them all',
  bullet: SHOTS.draft.spec,
  fire(ctx) {
    const n = savedDrafts(ctx.pool).length;
    // The game sends a full batch before the next shot.
    if (n >= MAX_DRAFTS) return;
    const b = shoot(ctx, this, ctx.x, UP);
    if (!b) return;
    b.hold = Infinity;
    // Each at a different angle round the ship, so they don't pile up if it stays still.
    const a = n * 2.4;
    const r = 16 + n * 1.5;
    b.x += Math.cos(a) * r;
    b.y = ctx.y + Math.sin(a) * r;
  },
};

/** Two big shells, one each way, that burst on impact into fragments that cross the screen: for groups. */
export const SPAM: WeaponDef = {
  id: 'spam',
  name: 'Spam',
  shot: 'spam',
  fireInterval: 36,
  color: 0xff8fd0,
  blurb: 'fires both ways · bursts on impact',
  bullet: SHOTS.spam.spec,
  fire(ctx) {
    shoot(ctx, this, ctx.x, UP);
    // Each bursts at the top or bottom of the screen if it hits nothing.
    shoot(ctx, this, ctx.x, DOWN);
  },
};

/** A continuous beam straight up. The game handles it (see Game.updateBeam); fire() spawns nothing. */
export const STREAM: WeaponDef = {
  id: 'stream',
  name: 'Stream',
  shot: 'stream',
  fireInterval: 1,
  color: 0xff6b6b,
  blurb: 'beam · easiest to aim · pushback lance grows while you hold',
  bullet: SHOTS.stream.spec,
  fire() {},
};

export const WEAPONS: WeaponDef[] = [PING, BROADCAST, PAYLOAD, CHASER, DRAFT, SPAM, STREAM];

/** Shown when a weapon is offered: what it is good and bad at, a few words each. */
export const PROS_CONS: Record<WeaponId, { pros: string[]; cons: string[] }> = {
  ping: {
    pros: ['fast, steady fire', 'pushback comes one shot at a time'],
    cons: ['low damage per shot', 'hits only what is straight ahead'],
  },
  broadcast: {
    pros: ['wide fan hits whole groups', 'side pellets never get pushback'],
    cons: ['centre pellet comes back as a fan', 'fewer hits from far away'],
  },
  payload: {
    pros: ['high, steady damage', 'big shots that sweep both sides'],
    cons: ['its pushback weaves widely too', 'hard to aim from far away'],
  },
  chaser: {
    pros: ['homes in on enemies', 'easy to aim'],
    cons: ['its pushback chases you too', 'slow to arrive'],
  },
  draft: {
    pros: ['aims itself, even behind you', 'you choose when to send'],
    cons: ['no damage while you save up', 'pushback comes all at once'],
  },
  spam: {
    pros: ['bursts into shots that cross the screen', 'burst fragments never get pushback'],
    cons: ['slow to fire', 'its pushback bursts too'],
  },
  stream: {
    pros: ['continuous beam', 'easiest to aim'],
    cons: ['pushback lance grows while you hold', 'hard to dodge while firing'],
  },
};

import type { Bullet } from '../bullets/bullet';
import { SHOTS } from '../bullets/shots';
import type { Arena } from '../stage/arena';
import type { WeaponId } from '../weapons/weapons';
import type { Enemy } from './enemy';
import { angleTo, fire } from './patterns';
import { BALL_GRAVITY, repeat, type SquadAttack } from './squadPatterns';

/*
 * One simple attack for each of the player's weapons. A squad with a wave to itself gets one of
 * them at random, on top of its own attack (see waves.ts). They look like the weapon's shots,
 * but white, which tells them apart from the squad's own bullets.
 */

const TAU = Math.PI * 2;

/** Closer than this, what goes off beside the enemy would go off in your face, so it waits. */
const CLEARANCE = 130;
const tooClose = (a: Arena, e: Enemy) => Math.hypot(a.player.x - e.x, a.player.y - e.y) < CLEARANCE;

/** A quick line of small bullets, all at where you were when it started. */
const ping = repeat(function* (a, e) {
  const aim = angleTo(a, e);
  for (let i = 0; i < 5; i++) {
    fire(a, e.x, e.y, aim, 3.6, { radius: SHOTS.ping.spec.radius });
    yield 7;
  }
});

/** A loose spray of hollow rings at you. */
const broadcast = repeat((a, e) => {
  const aim = angleTo(a, e);
  for (let i = 0; i < 7; i++) {
    fire(a, e.x, e.y, aim + a.rng.range(-0.45, 0.45), a.rng.range(1.8, 2.8), { radius: SHOTS.broadcast.spec.radius, look: 'ring' });
  }
});

/** One big bullet at you, weaving as widely as Payload's own, to either side first. */
const payload = repeat((a, e) => {
  const { radius, speed, amp = 0, freq = 0 } = SHOTS.payload.spec;
  const slower = 2 / speed;
  fire(a, e.x, e.y, angleTo(a, e), 2, { radius, motion: 'sine', amp: amp * slower, freq: freq * slower, phase: a.rng.next() < 0.5 ? 0 : Math.PI });
});

/** One bullet that homes on you gently, and not for long. */
const chaser = repeat((a, e) => {
  // Off to one side, so that you see it turn.
  const aside = a.rng.next() < 0.5 ? -0.7 : 0.7;
  fire(a, e.x, e.y, angleTo(a, e) + aside, 2.2, { radius: SHOTS.chaser.spec.radius, turnRadius: 130, homeDist: 260 });
});

const DRAFTS = 7;
/** Ticks between one draft and the next, and from the last until they are sent. */
const SAVE_EVERY = 8;
const SEND_AFTER = 24;

/** Envelopes saved up in the air around it, then all sent at you at once. */
const draft = repeat(function* (a, e) {
  if (tooClose(a, e)) return;
  const saved: Bullet[] = [];
  const from = a.rng.range(0, TAU);
  for (let i = 0; i < DRAFTS; i++) {
    const at = from + (i / DRAFTS) * TAU;
    const spot = { x: e.x + Math.cos(at) * 36, y: e.y + Math.sin(at) * 36 };
    // They send themselves a little later if the enemy is gone by then.
    const hold = (DRAFTS - i) * SAVE_EVERY + SEND_AFTER;
    const b = fire(a, spot.x, spot.y, angleTo(a, spot), 2.8, { radius: SHOTS.draft.spec.radius, look: 'letter', hold });
    if (b) saved.push(b);
    yield SAVE_EVERY;
  }
  yield SEND_AFTER;
  for (const b of saved) {
    // Not if it has been cleared away since.
    if (b.hold === 0 || b.look !== 'letter') continue;
    const speed = Math.hypot(b.vx, b.vy);
    const aim = angleTo(a, b) + a.rng.range(-0.12, 0.12);
    b.vx = Math.cos(aim) * speed;
    b.vy = Math.sin(aim) * speed;
    b.hold = 0;
  }
});

/** A shell that glides up and bursts into pieces that fall again, every which way. */
const spam = repeat((a, e) => {
  if (tooClose(a, e)) return;
  const shell = fire(a, e.x, e.y, -Math.PI / 2 + a.rng.range(-0.4, 0.4), 2.6, {
    radius: SHOTS.spam.spec.radius,
    motion: 'brake',
    accel: 0.04,
    emit: { shape: 'ring', count: 8, every: 45, times: 1, popAfter: true, child: { speed: 1.9, radius: 6, motion: 'boomerang', accel: BALL_GRAVITY } },
  });
  if (shell) shell.emitAngle = a.rng.range(0, TAU);
});

/** A thin lance at you, which grows out of the enemy: short enough to leave room to slip between it and the next. */
const stream = repeat((a, e) => {
  const lance = fire(a, e.x, e.y, angleTo(a, e), 4, { radius: 4 });
  if (!lance) return;
  lance.length = 1;
  lance.growTo = 90;
});

/** Each weapon's attack, and the ticks from one to the next. */
export const WEAPON_PATTERNS: Record<WeaponId, { attack: SquadAttack; every: number }> = {
  ping: { attack: ping, every: 100 },
  broadcast: { attack: broadcast, every: 125 },
  payload: { attack: payload, every: 80 },
  chaser: { attack: chaser, every: 90 },
  draft: { attack: draft, every: 110 },
  spam: { attack: spam, every: 120 },
  stream: { attack: stream, every: 85 },
};

export const PATTERN_IDS = Object.keys(WEAPON_PATTERNS) as WeaponId[];

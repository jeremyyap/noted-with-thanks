import type { ScriptGen } from '../core/script';
import { W } from '../config';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';
import { angleTo, ENEMY_COLOR, fan, fire, inView, startDelay } from './patterns';

/*
 * The escorts' special bullets (see escorts.ts), big ones that each ask something
 * different of you. Seven follow the departments' firing themes. Each attack fires once
 * every `every` ticks while its enemy is in view.
 */

/** Escorts' bullets: over twice as big as a plain swarm bullet (4), and bigger than any other a swarm fires. */
export const BIG = 10;
/** The smaller bullets that come out of a big one: still twice a plain swarm bullet. */
const PART = 8;

const DOWN = Math.PI / 2;

type EscortAttack = (a: Arena, every: number) => (e: Enemy) => ScriptGen;

const repeat =
  (shoot: (a: Arena, e: Enemy) => ScriptGen | void): EscortAttack =>
  (a, every) =>
    function* (e) {
      yield startDelay(a);
      for (;;) {
        if (inView(e)) {
          const script = shoot(a, e);
          if (script) yield* script;
        }
        yield every;
      }
    };

/** Finance: a square of 3 by 3, flying at you as one block. */
export const squareBlock = repeat((a, e) => {
  const ang = angleTo(a, e);
  const [c, s] = [Math.cos(ang), Math.sin(ang)];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) fire(a, e.x + (i * c - j * s) * 28, e.y + (i * s + j * c) * 28, ang, 2, { radius: BIG });
  }
});

/** Sustainability: an arc that flies out, slows to a stop low on the screen, and returns to where it came from. */
export const returningRing = repeat((a, e) =>
  fan(a, e, DOWN + a.rng.range(-0.1, 0.1), 11, 2, 3.2, { radius: BIG, motion: 'return', accel: 0.0105, maxSpeed: 2.6, windFactor: 0 }),
);

/** Ticks between the warning and the laser. */
const LASER_WARNING = 60;
/** Enough to cross the whole screen. */
const LASER_LENGTH = 800;

/** Legal: thin lines show where the lasers will be, one of them through you; then the lasers fire. */
export const lasers = repeat(function* (a, e) {
  const { x, y } = e;
  const aim = angleTo(a, e);
  const angles = [aim - 0.38, aim, aim + 0.38];
  for (const ang of angles) warn(a, x, y, ang);
  yield LASER_WARNING;
  for (const ang of angles) fire(a, x, y, ang, 18, { radius: 7, length: LASER_LENGTH, windFactor: 0 });
});

function warn(a: Arena, x: number, y: number, ang: number): void {
  const b = a.pool.alloc();
  if (!b) return;
  // A line that stays put: its far end hardly moves, only so that it has a direction.
  b.vx = Math.cos(ang) * 1e-4;
  b.vy = Math.sin(ang) * 1e-4;
  b.x = x + Math.cos(ang) * LASER_LENGTH;
  b.y = y + Math.sin(ang) * LASER_LENGTH;
  b.length = LASER_LENGTH;
  b.radius = 1;
  b.tint = ENEMY_COLOR;
  b.harmless = true;
  b.life = LASER_WARNING;
}

/** HR: pairs of waves that weave across each other, leaving a gap wherever they part. */
export const braid = repeat(function* (a, e) {
  const ang = angleTo(a, e);
  const { x, y } = e;
  for (let i = 0; i < 4; i++) {
    for (const phase of [0, Math.PI]) {
      fire(a, x, y, ang, 2, { radius: BIG, motion: 'sine', amp: 2.6, freq: 0.04, phase, windFactor: 0 });
    }
    yield 16;
  }
});

/** Comms: a shot that splits into 3, each of which splits into 2. */
export const splitter = repeat((a, e) =>
  fire(a, e.x, e.y, angleTo(a, e), 2, {
    radius: 13,
    emit: {
      shape: 'forward',
      count: 3,
      spread: 1.1,
      every: 70,
      times: 1,
      popAfter: true,
      child: {
        speed: 2,
        radius: BIG,
        emit: { shape: 'forward', count: 2, spread: 0.45, every: 60, times: 1, popAfter: true, child: { speed: 2.2, radius: PART } },
      },
    },
  }),
);

/** Facilities: a slow ball that gives off six-way rings as it falls, each turned a little. */
export const sprinkler = repeat((a, e) =>
  fire(a, e.x, e.y, DOWN + a.rng.range(-0.45, 0.45), 1.1, {
    radius: 14,
    windFactor: 0,
    emit: { shape: 'ring', count: 6, every: 60, times: 0, turn: 0.3, child: { speed: 1.5, radius: PART } },
  }),
);

/** Internal Audit: a shot that follows you for as long as it lives, leaving smaller ones in its wake. */
export const shadower = repeat((a, e) =>
  fire(a, e.x, e.y, angleTo(a, e), 1.7, {
    radius: 12,
    windFactor: 0,
    turnRate: 0.011,
    homeTicks: Infinity,
    life: 540,
    emit: { shape: 'ring', count: 1, every: 32, times: 0, turn: 2.4, child: { speed: 0.12, radius: PART, life: 200 } },
  }),
);

/** Shots that glide to a stop in mid-air, then dart at wherever you are. */
export const darters = repeat((a, e) =>
  fan(a, e, angleTo(a, e) + a.rng.range(-0.2, 0.2), 3, 1.5, 5.5, {
    radius: BIG,
    motion: 'brake',
    accel: 0.03,
    windFactor: 0,
    emit: { shape: 'aimed', count: 1, every: 110, times: 1, popAfter: true, child: { speed: 3.8, radius: BIG } },
  }),
);

/** A big ball that bounces off the sides and the floor, and bursts as it lands the second time. */
export const beachBall = repeat((a, e) =>
  fire(a, e.x, e.y, DOWN + (e.x < a.player.x ? -1 : 1) * a.rng.range(1.1, 1.5), 1.9, {
    radius: 15,
    windFactor: 0,
    motion: 'boomerang',
    accel: 0.025,
    bounciness: 0.75,
    bounces: 3,
    emit: { shape: 'ring', count: 12, every: 520, times: 1, popAfter: true, child: { speed: 1.9, radius: PART } },
  }),
);

/** Width of the way through a wall, how far from you it can be, and how far apart the wall's shots are (px). */
const WALL_GAP = 160;
const WALL_REACH = 150;
const WALL_STEP = 26;

/** A wall right across the screen with one way through. It sets off slowly. */
export const wall = repeat((a, e) => {
  const edge = WALL_GAP / 2 + 20;
  const gap = Math.max(edge, Math.min(W - edge, a.player.x + a.rng.range(-WALL_REACH, WALL_REACH)));
  for (let x = WALL_STEP / 2; x < W; x += WALL_STEP) {
    if (Math.abs(x - gap) < WALL_GAP / 2) continue;
    // Never on top of a player who is up there.
    if (Math.hypot(a.player.x - x, a.player.y - e.y) < 90) continue;
    fire(a, x, e.y, DOWN, 0.3, { radius: BIG, motion: 'accel', accel: 0.012, maxSpeed: 1.5, windFactor: 0 });
  }
});

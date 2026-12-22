import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser, LASER_WARNING } from '../bullets/laser';
import type { ScriptGen } from '../core/script';
import { W } from '../config';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';
import { angleTo, ENEMY_COLOR, fan, fire, inView, ring, startDelay } from './patterns';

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
const TAU = Math.PI * 2;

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

/** Finance: three squares of 3 by 3, each flying as one block, the middle one at you. */
export const squareBlocks = repeat((a, e) => {
  const aim = angleTo(a, e);
  for (const ang of [aim - 0.5, aim, aim + 0.5]) {
    const [c, s] = [Math.cos(ang), Math.sin(ang)];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) fire(a, e.x + (i * c - j * s) * 28, e.y + (i * s + j * c) * 28, ang, 2.2, { radius: BIG });
    }
  }
});

/** Closer than this, a ring would go off in your face, so it waits. */
const RING_CLEARANCE = 80;

/** Sustainability: a ring that flies out to the edges, slows to a stop, and returns to where it came from. */
export const returningRing = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  ring(a, e, 16, 3, a.rng.range(0, TAU), { radius: BIG, motion: 'return', accel: 0.0125, maxSpeed: 2.4, windFactor: 0 });
});

/** Legal: thin lines show where the lasers will be, the middle one through you; then all of them fire. */
export const lasers = repeat((a, e) => {
  const aim = angleTo(a, e);
  for (const off of [-0.38, 0, 0.38]) fireLaser(a.pool, e.x, e.y, aim + off, ENEMY_COLOR);
});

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

/** Comms: three shots that each split into 3, and then into 3 again, wide enough to cross each other. */
export const splitter = repeat((a, e) => {
  const split = (every: number, child: ChildStyle): EmitterSpec => ({
    shape: 'forward',
    count: 3,
    spread: 1.5,
    every,
    times: 1,
    popAfter: true,
    child,
  });
  fan(a, e, angleTo(a, e), 3, 0.9, 2, {
    radius: 13,
    emit: split(70, { speed: 1.9, radius: BIG, emit: split(60, { speed: 1.9, radius: PART }) }),
  });
});

/** Facilities: a slow ball that gives off six-way rings as it falls, each turned a little. */
export const sprinkler = repeat((a, e) =>
  fire(a, e.x, e.y, DOWN + a.rng.range(-0.45, 0.45), 1.1, {
    radius: 14,
    windFactor: 0,
    emit: { shape: 'ring', count: 6, every: 60, times: 0, turn: 0.3, child: { speed: 1.5, radius: PART } },
  }),
);

/** Internal Audit: a shot that follows you for nine seconds, then flies on, leaving smaller ones that drift away. */
export const shadower = repeat((a, e) =>
  fire(a, e.x, e.y, angleTo(a, e), 1.7, {
    radius: 12,
    windFactor: 0,
    turnRate: 0.011,
    homeTicks: 540,
    emit: { shape: 'ring', count: 1, every: 36, times: 15, turn: 2.4, child: { speed: 0.55, radius: PART } },
  }),
);

/** Ticks for a turret to glide nearly to a stop. */
const TURRET_GLIDE = 100;

/** Shots that glide to a stop in mid-air, and then each fire a laser at you. */
export const turrets = repeat((a, e) =>
  fan(a, e, angleTo(a, e) + a.rng.range(-0.2, 0.2), 3, 1.5, 5.5, {
    radius: BIG,
    motion: 'brake',
    accel: 0.03,
    windFactor: 0,
    life: TURRET_GLIDE + LASER_WARNING + 20,
    emit: { shape: 'laser', count: 1, every: TURRET_GLIDE, times: 1, child: { speed: 0 } },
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
const WALL_STEP = 20;

/** A wall right across the screen with one way through. It sets off slowly. */
export const wall = repeat((a, e) => {
  const edge = WALL_GAP / 2 + 20;
  const gap = Math.max(edge, Math.min(W - edge, a.player.x + a.rng.range(-WALL_REACH, WALL_REACH)));
  // Edge to edge, with nothing to slip through but the gap.
  for (let x = 0; x <= W; x += WALL_STEP) {
    if (Math.abs(x - gap) < WALL_GAP / 2) continue;
    // Never on top of a player who is up there.
    if (Math.hypot(a.player.x - x, a.player.y - e.y) < 90) continue;
    fire(a, x, e.y, DOWN, 0.3, { radius: BIG, motion: 'accel', accel: 0.012, maxSpeed: 1.5, windFactor: 0 });
  }
});

/** A spiral of two arms that turns one way, pauses, then turns back the other. */
export const spiral = repeat(function* (a, e) {
  let angle = a.rng.range(0, TAU);
  const dir = a.rng.next() < 0.5 ? -1 : 1;
  for (let i = 0; i < 40; i++) {
    // Turns back halfway.
    angle += (i < 20 ? dir : -dir) * 0.27;
    if (inView(e)) ring(a, e, 2, 1.8, angle, { radius: BIG });
    yield 9;
  }
});

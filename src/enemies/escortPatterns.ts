import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser, LASER_WARNING } from '../bullets/laser';
import type { ScriptGen } from '../core/script';
import { W } from '../config';
import { SHIELDS } from '../shields/shields';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';
import { angleTo, ENEMY_COLOR, fan, fire, inView, ring, startDelay } from './patterns';

/*
 * The escorts' special bullets (see escorts.ts), big ones that each ask something
 * different of you. All of them leave from the enemy itself; attacks that come from
 * elsewhere are for bosses (bossPatterns.ts). Seven follow the departments' firing themes. Each attack fires once
 * every `every` ticks while its enemy is in view.
 */

/** Escorts' bullets: over twice as big as a plain swarm bullet (4), and bigger than any other a swarm fires. */
export const BIG = 10;
/** The smaller bullets that come out of a big one: still twice a plain swarm bullet. */
const PART = 8;

const DOWN = Math.PI / 2;
const TAU = Math.PI * 2;

export type EscortAttack = (a: Arena, every: number) => (e: Enemy) => ScriptGen;

export const repeat =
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
      for (let j = -1; j <= 1; j++) fire(a, e.x + (i * c - j * s) * 28, e.y + (i * s + j * c) * 28, ang, 2.2, { radius: BIG, look: 'square' });
    }
  }
});

/** Closer than this, a ring would go off in your face, so it waits. */
const RING_CLEARANCE = 80;

/** Sustainability: a ring that flies out to the edges, slows to a stop, and returns to where it came from. */
export const returningRing = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  ring(a, e, 16, 3, a.rng.range(0, TAU), { radius: BIG, motion: 'return', accel: 0.0125, maxSpeed: 2.4, windFactor: 0, look: 'spin' });
});

/** Legal: thin lines show where the lasers will be, the middle one through you; then all of them fire, and stay a while. */
export const lasers = repeat((a, e) => {
  const aim = angleTo(a, e);
  for (const off of [-0.38, 0, 0.38]) fireLaser(a.pool, e.x, e.y, aim + off, ENEMY_COLOR, 90, 48);
});

/** HR: pairs of waves that weave across each other, leaving a gap wherever they part. */
export const braid = repeat(function* (a, e) {
  const ang = angleTo(a, e);
  const { x, y } = e;
  for (let i = 0; i < 4; i++) {
    for (const phase of [0, Math.PI]) {
      fire(a, x, y, ang, 2.5, { radius: BIG, motion: 'sine', amp: 3.2, freq: 0.05, phase, windFactor: 0 });
    }
    yield 13;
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

/** Facilities: a big nut that drifts down the screen, giving off six-way rings until it leaves at the bottom. */
export const sprinkler = repeat((a, e) =>
  fire(a, e.x, e.y, DOWN + a.rng.range(-0.25, 0.25), 1, {
    radius: 15,
    windFactor: 0,
    look: 'hexagon',
    emit: { shape: 'ring', count: 6, every: 60, times: 0, turn: 0.3, child: { speed: 1.5, radius: PART } },
  }),
);

/** Internal Audit: a shot that follows you for nine seconds, then flies on, leaving hollow ones that wait, then slowly drift away. */
export const shadower = repeat((a, e) =>
  fire(a, e.x, e.y, angleTo(a, e), 1.7, {
    radius: 12,
    windFactor: 0,
    turnRate: 0.011,
    homeTicks: 540,
    emit: { shape: 'ring', count: 1, every: 36, times: 15, turn: 2.4, child: { speed: 0.05, motion: 'accel', accel: 0.01, maxSpeed: 1.2, hold: 180, radius: PART, look: 'ring' } },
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
    look: 'target',
    life: TURRET_GLIDE + LASER_WARNING + 24,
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
    look: 'ball',
    emit: { shape: 'ring', count: 12, every: 520, times: 1, popAfter: true, child: { speed: 1.9, radius: PART } },
  }),
);

/** A spiral of two arms that never stops, turning one way and then the other. `every` is the ticks between shots. */
export const spiral: EscortAttack = (a, every) =>
  function* (e) {
    yield startDelay(a);
    let angle = a.rng.range(0, TAU);
    let dir = a.rng.next() < 0.5 ? -1 : 1;
    for (let i = 1; ; i++) {
      angle += dir * 0.27;
      if (inView(e)) ring(a, e, 2, 1.8, angle, { radius: BIG });
      if (i % 40 === 0) dir = -dir;
      yield every;
    }
  };

/** Closer than this, a lift operator holds its fire. */
const LIFT_CLEARANCE = 90;

/** Level shots across the screen, from an enemy riding up and down one side (see ride). */
export const levelShots = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < LIFT_CLEARANCE) return;
  fire(a, e.x, e.y, e.x < W / 2 ? 0 : Math.PI, 1.9, { radius: BIG, windFactor: 0 });
});

/** Shots in one swing of a hose, and the ticks between them. */
const HOSE_SHOTS = 10;
const HOSE_STEP = 9;

/**
 * A hose at one side of the screen: a stream that swings from nearly level down to the
 * floor, and back. `every` is the pause between swings. The hose on the right starts
 * half a turn late, so a pair, one on each side, take turns.
 */
export const hose: EscortAttack = (a, every) =>
  function* (e) {
    yield 70 + (e.x < W / 2 ? 0 : Math.round((HOSE_SHOTS * HOSE_STEP + every) / 2));
    for (let down = true; ; down = !down) {
      for (let i = 0; i < HOSE_SHOTS; i++) {
        const k = i / (HOSE_SHOTS - 1);
        const ang = 0.2 + (down ? k : 1 - k) * 1.45;
        if (inView(e)) fire(a, e.x, e.y, e.x < W / 2 ? ang : Math.PI - ang, 2, { radius: BIG });
        yield HOSE_STEP;
      }
      yield every;
    }
  };

/** The way through a guard's arc: how wide it is where you are, and how far from you it can be (px). */
const ARC_GAP = 190;
const ARC_REACH = 130;
/** Between shots (radians): as far apart as they can be with the arc still shut when it reaches the bottom corners. */
const ARC_STEP = 0.065;
/** Bigger still than the other escorts' bullets. */
const ARC_RADIUS = 16;

/** A dense arc from one side to the other, with one way through. It sets off slowly. */
export const arcWall = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < 90) return;
  // The way through is picked at your height, so it is always on the screen.
  const edge = ARC_GAP / 2 + 10;
  const dx = Math.max(edge, Math.min(W - edge, a.player.x + a.rng.range(-ARC_REACH, ARC_REACH))) - e.x;
  const dy = Math.max(150, a.player.y - e.y);
  const gap = Math.atan2(dy, dx);
  const half = Math.atan2(ARC_GAP / 2, Math.hypot(dx, dy));
  for (let ang = 0; ang <= Math.PI; ang += ARC_STEP) {
    if (Math.abs(ang - gap) < half) continue;
    fire(a, e.x, e.y, ang, 0.3, { radius: ARC_RADIUS, motion: 'accel', accel: 0.016, maxSpeed: 1.8, windFactor: 0, look: 'square' });
  }
});

/** Two rings, a quick one and a slow one in its gaps, each time an enemy that dashes about (see dash) comes to a stop. */
export const arrivalRings: EscortAttack = (a) =>
  function* (e) {
    let [x, y] = [e.x, e.y];
    let moving = true;
    for (;;) {
      yield 1;
      const still = e.x === x && e.y === y;
      [x, y] = [e.x, e.y];
      if (still && moving && inView(e) && Math.hypot(a.player.x - x, a.player.y - y) > RING_CLEARANCE) {
        const n = 13;
        const from = a.rng.range(0, TAU);
        ring(a, e, n, 2.6, from, { radius: BIG });
        ring(a, e, n, 1.7, from + Math.PI / n, { radius: BIG });
      }
      moving = !still;
    }
  };

/** An attack whose bullets, and any they fire in turn, are the colour of its enemy's shield. */
export const inShieldColour = (a: Arena, pattern: (e: Enemy) => ScriptGen) =>
  function* (e: Enemy): ScriptGen {
    const script = pattern(e);
    for (;;) {
      const before = a.pool.count;
      const step = script.next();
      // New bullets go at the end of the pool.
      for (let i = before; i < a.pool.count; i++) a.pool.active[i].tint = SHIELDS[e.shield.type].color;
      if (step.done) return;
      yield step.value;
    }
  };

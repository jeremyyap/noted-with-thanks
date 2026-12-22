import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser, LASER_WARNING } from '../bullets/laser';
import type { ScriptGen } from '../core/script';
import { H, W } from '../config';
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
  ring(a, e, 14, 3, a.rng.range(0, TAU), { radius: BIG, motion: 'return', accel: 0.0125, maxSpeed: 2.4, windFactor: 0, look: 'spin' });
});

/** An attack fired each time an enemy that goes from place to place (see dash) comes to a stop. */
const onArrival =
  (shoot: (a: Arena, e: Enemy) => void): EscortAttack =>
  (a) =>
    function* (e) {
      let [x, y] = [e.x, e.y];
      let moving = true;
      for (;;) {
        yield 1;
        const still = e.x === x && e.y === y;
        [x, y] = [e.x, e.y];
        if (still && moving && inView(e)) shoot(a, e);
        moving = !still;
      }
    };

/** How long the lawyer's lasers show as thin lines, and how long they can then hit you (ticks). */
const LAWYER_WARNING = 90;
const LAWYER_BEAM = 48;

/** Legal: thin lines show where the lasers will be, the middle one through you; then all of them fire, and stay a while. */
export const lasers = onArrival((a, e) => {
  const aim = angleTo(a, e);
  for (const off of [-0.64, -0.32, 0, 0.32, 0.64]) fireLaser(a.pool, e.x, e.y, aim + off, ENEMY_COLOR, LAWYER_WARNING, LAWYER_BEAM);
});

/** HR: two braids, one either side of you, each a pair of waves that weave across each other and leave a gap wherever they part. */
export const braid = repeat(function* (a, e) {
  const ang = angleTo(a, e);
  for (let i = 0; i < 4; i++) {
    for (const side of [-0.32, 0.32]) {
      for (const phase of [0, Math.PI]) {
        fire(a, e.x, e.y, ang + side, 2.5, { radius: BIG, motion: 'sine', amp: 3.2, freq: 0.05, phase, windFactor: 0 });
      }
    }
    yield 13;
  }
});

/** Comms: five shots that each split into 3, and then into 3 again, wide enough to cross each other. */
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
  fan(a, e, angleTo(a, e), 5, 1.5, 2, {
    radius: 13,
    emit: split(105, { speed: 1.9, radius: BIG, emit: split(60, { speed: 1.9, radius: PART }) }),
  });
});

/** Facilities: two big nuts that drift down the screen, one on each side, giving off six-way rings until they leave at the bottom. */
export const sprinkler = repeat((a, e) =>
  fan(a, e, DOWN + a.rng.range(-0.05, 0.05), 2, 0.56, 1, {
    radius: 15,
    windFactor: 0,
    look: 'hexagon',
    emit: { shape: 'ring', count: 6, every: 60, times: 0, turn: 0.3, child: { speed: 1.5, radius: PART } },
  }),
);

/** Internal Audit: two shots that come round either side and follow you for nine seconds, then fly on, leaving hollow ones that wait, then slowly drift away. */
export const shadower = repeat((a, e) =>
  fan(a, e, angleTo(a, e), 2, 2.2, 1.8, {
    radius: 12,
    windFactor: 0,
    turnRate: 0.011,
    homeTicks: 540,
    emit: { shape: 'ring', count: 1, every: 24, times: 22, turn: 2.4, child: { speed: 0.05, motion: 'accel', accel: 0.01, maxSpeed: 1.2, hold: 180, radius: PART, look: 'ring' } },
  }),
);

/** Ticks for a turret to glide nearly to a stop, and how quickly it slows. */
const TURRET_GLIDE = 140;
const TURRET_BRAKE = 0.02;

/** Shots that glide to a stop along both sides of the lower half, and then each fire a laser at you. */
export const turrets = repeat((a, e) => {
  for (const [from, to] of [[0.5, 0.64], [0.74, 0.9]]) {
    const y = H * a.rng.range(from, to);
    for (const x of [35, W - 35]) {
      // Braking, it covers its first tick's distance over TURRET_BRAKE.
      fire(a, e.x, e.y, Math.atan2(y - e.y, x - e.x), Math.hypot(x - e.x, y - e.y) * TURRET_BRAKE, {
        radius: BIG,
        motion: 'brake',
        accel: TURRET_BRAKE,
        windFactor: 0,
        look: 'target',
        life: TURRET_GLIDE + LASER_WARNING + 24,
        emit: { shape: 'laser', count: 1, every: TURRET_GLIDE, times: 1, child: { speed: 0 } },
      });
    }
  }
});

const BALL_RADIUS = 15;
const BALL_GRAVITY = 0.025;
const BALL_BOUNCE = 0.6;

/** Two big balls, one to each side, that bounce low along the floor and burst as they land the second time. */
export const beachBall = repeat((a, e) => {
  for (const side of [-1, 1]) {
    const ang = DOWN + side * a.rng.range(1.0, 1.5);
    const speed = 1.9;
    const down = Math.sin(ang) * speed;
    // How fast it lands, how long that takes, and then the length of a bounce.
    const landing = Math.sqrt(down * down + 2 * BALL_GRAVITY * (H - BALL_RADIUS - e.y));
    const second = (landing - down) / BALL_GRAVITY + (2 * landing * BALL_BOUNCE) / BALL_GRAVITY;
    fire(a, e.x, e.y, ang, speed, {
      radius: BALL_RADIUS,
      windFactor: 0,
      motion: 'boomerang',
      accel: BALL_GRAVITY,
      bounciness: BALL_BOUNCE,
      bounces: 3,
      look: 'ball',
      emit: { shape: 'ring', count: 16, every: Math.round(second), times: 1, popAfter: true, child: { speed: 1.9, radius: PART } },
    });
  }
});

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

/** Pairs of nearly level shots across the screen, from an enemy riding up and down one side (see ride). */
export const levelShots = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < LIFT_CLEARANCE) return;
  fan(a, e, e.x < W / 2 ? 0 : Math.PI, 2, 0.16, 1.9, { radius: BIG, windFactor: 0 });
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

/** Two rings, a quick one and a slow one in its gaps. */
export const arrivalRings = onArrival((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  const n = 13;
  const from = a.rng.range(0, TAU);
  ring(a, e, n, 2.6, from, { radius: BIG });
  ring(a, e, n, 1.7, from + Math.PI / n, { radius: BIG });
});

/** A pair of shots up and a pair down at a time, from an enemy crossing the middle of the screen. */
export const bothWays = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  for (const way of [-DOWN, DOWN]) fan(a, e, way, 2, 0.5, 2, { radius: BIG, windFactor: 0 });
});

/** Slow shots left drifting up, two at a time, from an enemy sweeping the floor. */
export const dust = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  fan(a, e, -DOWN + a.rng.range(-0.25, 0.25), 2, 0.5, 0.3, { radius: BIG, motion: 'accel', accel: 0.01, maxSpeed: 1.3, windFactor: 0 });
});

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

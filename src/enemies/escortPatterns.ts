import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import type { Bullet } from '../bullets/bullet';
import { fireLaser, LASER_WARNING } from '../bullets/laser';
import { exactly, type ScriptGen } from '../core/script';
import { H, W } from '../config';
import { SHIELDS } from '../shields/shields';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';
import { angleTo, ENEMY_COLOR, fan, fire, inView, ring, startDelay, type Spot } from './patterns';

/*
 * The escorts' special bullets (see escorts.ts), big ones that each ask something
 * different of you. All of them leave from the enemy itself; attacks that come from
 * elsewhere are for bosses (bossPatterns.ts). Seven follow the departments' firing themes. Each attack fires once
 * every `every` ticks while its enemy is in view.
 */

/** Escorts' bullets: over twice as big as a plain swarm bullet (4), and bigger than any other a swarm fires. */
export const BIG = 10;
/** The smaller bullets that come out of a big one: still twice a plain swarm bullet. */
export const PART = 8;
/** Confetti and sparks: many at once, so not much bigger than a swarm's. */
export const SMALL = 5.5;

const DOWN = Math.PI / 2;
const TAU = Math.PI * 2;

/** Fires every so many ticks. `first` is when it starts, if not at random. */
export type EscortAttack = (a: Arena, every: number, first?: number) => (e: Enemy) => ScriptGen;

export const repeat =
  (shoot: (a: Arena, e: Enemy) => ScriptGen | void): EscortAttack =>
  (a, every, first) =>
    function* (e) {
      yield startDelay(a, first);
      for (;;) {
        if (inView(e)) {
          const script = shoot(a, e);
          if (script) yield* script;
        }
        yield every;
      }
    };

/** Nine shots, 3 by 3, flying as one block. */
export function squareBlock(a: Arena, e: Spot, ang: number): void {
  const [c, s] = [Math.cos(ang), Math.sin(ang)];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) fire(a, e.x + (i * c - j * s) * 28, e.y + (i * s + j * c) * 28, ang, 2.2, { radius: BIG, look: 'dollar' });
  }
}

/** Finance: three squares of 3 by 3, each flying as one block, the middle one at you. */
export const squareBlocks = repeat((a, e) => {
  const aim = angleTo(a, e);
  for (const ang of [aim - 0.5, aim, aim + 0.5]) squareBlock(a, e, ang);
});

/** Closer than this, a ring would go off in your face, so it waits. */
const RING_CLEARANCE = 80;

/** How far a returning ring goes, how long it is away (ticks), and how fast it turns (radians a tick). */
const TIDE_REACH = 410;
const TIDE_TICKS = 540;
const TIDE_TURN = 0.002;

/** Sustainability: a slowly turning ring that swells out to the edges, eases to a stop, and shrinks back to where it came from. One of its bullets goes through where you are, so no corner is safe. */
export function tideRing(a: Arena, e: Spot, reach = TIDE_REACH, ticks = TIDE_TICKS): void {
  const away = Math.hypot(a.player.x - e.x, a.player.y - e.y);
  if (away < RING_CLEARANCE) return;
  const n = 20;
  // One on each side turns each way.
  const turn = e.x < W / 2 ? TIDE_TURN : -TIDE_TURN;
  // Allows for how far the ring turns before it gets to you.
  const from = angleTo(a, e) - turn * (ticks / Math.PI) * Math.asin(Math.min(1, away / reach));
  for (let i = 0; i < n; i++) {
    const phase = from + (i / n) * TAU;
    fire(a, e.x, e.y, phase, 1, { radius: BIG, motion: 'tide', phase, amp: reach, freq: Math.PI / ticks, accel: turn, life: ticks, look: 'recycle' });
  }
}

export const returningRing = repeat((a, e) => tideRing(a, e));

/** Ticks between the attacks of one stop, for an enemy that fires more often than usual. */
const ENCORE = 35;

/** An attack fired each time an enemy that goes from place to place (see dash) comes to a stop. */
const onArrival =
  (shoot: (a: Arena, e: Enemy) => ScriptGen | void): EscortAttack =>
  (a) =>
    function* (e) {
      let [x, y] = [e.x, e.y];
      let moving = true;
      for (;;) {
        yield 1;
        const still = e.x === x && e.y === y;
        [x, y] = [e.x, e.y];
        const arrived = still && moving;
        moving = !still;
        for (let i = 0; arrived && i < e.fireRate; i++) {
          if (i > 0) yield* exactly(ENCORE);
          const script = inView(e) ? shoot(a, e) : undefined;
          if (script) yield* script;
        }
      }
    };

/** How long the lawyer's lasers show as thin lines, and how long they can then hit you (ticks). */
export const LAWYER_WARNING = 90;
export const LAWYER_BEAM = 48;

/** Where a line from (x, y) at this angle leaves the screen. */
function screenEdge(x: number, y: number, angle: number): [number, number] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const d = Math.min(c > 0 ? (W - x) / c : c < 0 ? -x / c : Infinity, s > 0 ? (H - y) / s : s < 0 ? -y / s : Infinity);
  return [x + c * d, y + s * d];
}

/**
 * Legal: thin lines show where the lasers will be, the middle one through you; then all of them fire, and stay a while.
 * Where each one hits the edge of the screen, it throws sparks back, slowly, as they can come from behind you.
 */
export const lasers = onArrival((a, e) => sparkingLasers(a, e, [-0.64, -0.32, 0, 0.32, 0.64].map((off) => angleTo(a, e) + off)));

/** Lasers at these angles, all at once, each throwing sparks back from where it hits the edge. */
export function* sparkingLasers(a: Arena, { x, y }: Spot, angles: number[]): ScriptGen {
  for (const ang of angles) fireLaser(a.pool, x, y, ang, ENEMY_COLOR, LAWYER_WARNING, LAWYER_BEAM);
  yield* exactly(LAWYER_WARNING);
  for (const ang of angles) {
    const [ex, ey] = screenEdge(x, y, ang);
    for (const off of [-0.7, -0.25, 0.25, 0.7]) fire(a, ex, ey, ang + Math.PI + off, 0.4, { radius: SMALL, motion: 'accel', accel: 0.008, maxSpeed: 1.1 });
  }
}

/** One laser at you, then two rings before the next. Its warning is as long as the lawyer's, but the laser is brief: a gentle first one. */
export const pointer: EscortAttack = (a, every, first) =>
  function* (e) {
    const rings = 2;
    const wait = Math.round(every / (rings + 1));
    yield startDelay(a, first);
    for (;;) {
      if (inView(e)) fireLaser(a.pool, e.x, e.y, angleTo(a, e), ENEMY_COLOR, LAWYER_WARNING);
      yield wait;
      for (let i = 0; i < rings; i++) {
        if (inView(e)) ring(a, e, 10, 1.7, a.rng.range(0, TAU), { radius: BIG });
        yield wait;
      }
    }
  };

/** HR: two braids, one either side of you, each a pair of waves that weave across each other and leave a gap wherever they part. */
export const braid = repeat((a, e) => braidFrom(a, e));

/** `sides`: how far each braid is from you (radians). */
export function* braidFrom(a: Arena, e: Spot, sides = [-0.32, 0.32]): ScriptGen {
  const ang = angleTo(a, e);
  // All from one place, so the waves keep their shape while it walks on.
  const { x, y } = e;
  for (let i = 0; i < 4; i++) {
    for (const side of sides) {
      for (const phase of [0, Math.PI]) {
        fire(a, x, y, ang + side, 2.5, { radius: BIG, motion: 'sine', amp: 3.2, freq: 0.05, phase });
      }
    }
    yield 13;
  }
}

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
  fan(a, e, angleTo(a, e), 3, 1.1, 2, {
    radius: 13,
    emit: split(135, { speed: 1.9, radius: BIG, emit: split(75, { speed: 1.9, radius: PART }) }),
  });
});

/** Facilities: two big nuts that drift down and apart, to either side of the floor, giving off six-way rings in turn all the way. */
export const sprinkler = repeat((a, e) => {
  const every = 84;
  for (const [x, delay] of [[50, every], [W - 50, every * 1.5]]) {
    // 1 px a tick downward, whatever the angle.
    const [dx, dy] = [x - e.x, H - e.y];
    fire(a, e.x, e.y, Math.atan2(dy, dx), Math.hypot(dx, dy) / dy, {
      radius: 15,
      look: 'hexagon',
      emit: { shape: 'ring', count: 6, every, delay, times: 0, turn: 0.3, child: { speed: 1.5, radius: PART, look: 'screw' } },
    });
  }
});

/** Internal Audit: two shots that come round either side and follow you for about 650 px (six seconds), then fly on, leaving a sparse trail of hollow ones that wait, then slowly drift away. */
export const shadower = repeat((a, e) =>
  fan(a, e, angleTo(a, e), 2, 2.2, 1.8, {
    radius: 12,
    turnRadius: 163.6,
    homeDist: 648,
    emit: { shape: 'ring', count: 1, every: 36, times: 10, turn: 2.4, child: { speed: 0.05, motion: 'accel', accel: 0.008, maxSpeed: 1, hold: 180, radius: PART, look: 'ring' } },
  }),
);

/** Ticks for a turret to glide nearly to a stop, and how quickly it slows. */
const TURRET_GLIDE = 140;
const TURRET_BRAKE = 0.02;
const TURRETS = 6;
/** Ticks between one turret's laser and the next's. */
const TURRET_STAGGER = 16;

/** Turrets land at least this far from you and from each other (px). */
const TURRET_CLEARANCE = 100;

/** Six shots that glide to a stop at random spots in the lower half, and then fire a laser at you one after another, so you can't stand still. */
export const turrets = repeat((a, e) => {
  const taken = [{ x: a.player.x, y: a.player.y }];
  for (let tries = 0; taken.length <= TURRETS && tries < 90; tries++) {
    const spot = { x: a.rng.range(30, W - 30), y: a.rng.range(H * 0.48, H - 40) };
    if (taken.some((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < TURRET_CLEARANCE)) continue;
    const glide = TURRET_GLIDE + (taken.length - 1) * TURRET_STAGGER;
    taken.push(spot);
    const [dx, dy] = [spot.x - e.x, spot.y - e.y];
    // Braking, it covers its first tick's distance over TURRET_BRAKE.
    fire(a, e.x, e.y, Math.atan2(dy, dx), Math.hypot(dx, dy) * TURRET_BRAKE, {
      radius: BIG,
      motion: 'brake',
      accel: TURRET_BRAKE,
      look: 'target',
      life: glide + LASER_WARNING + 24,
      emit: { shape: 'laser', count: 1, every: glide, times: 1, child: { speed: 0 } },
    });
  }
});

const BALL_RADIUS = 15;
const BALL_GRAVITY = 0.025;
const BALL_BOUNCE = 0.6;

/** Two beach balls, one to each side, that bounce low along the floor and burst into slow confetti as they land the second time. */
export const beachBalls = repeat((a, e) => {
  for (const side of [-1, 1]) {
    const ang = DOWN + side * a.rng.range(1.0, 1.5);
    const speed = 1.9;
    const down = Math.sin(ang) * speed;
    // How fast it lands, how long that takes, and then the length of a bounce.
    const landing = Math.sqrt(down * down + 2 * BALL_GRAVITY * (H - BALL_RADIUS - e.y));
    const second = (landing - down) / BALL_GRAVITY + (2 * landing * BALL_BOUNCE) / BALL_GRAVITY;
    fire(a, e.x, e.y, ang, speed, {
      radius: BALL_RADIUS,
      motion: 'boomerang',
      accel: BALL_GRAVITY,
      bounciness: BALL_BOUNCE,
      bounces: 3,
      look: 'ball',
      emit: { shape: 'ring', count: 16, every: Math.round(second), times: 1, popAfter: true, child: { speed: 1.2, radius: SMALL, look: 'square' } },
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
      if (inView(e)) ring(a, e, 2, 1.8, angle, { radius: BIG, look: 'pie' });
      if (i % 40 === 0) dir = -dir;
      yield every;
    }
  };

/** Closer than this, a lift operator holds its fire. */
const LIFT_CLEARANCE = 90;

/** Pairs of nearly level shots across the screen, from an enemy riding up and down one side (see ride). */
export const levelShots = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < LIFT_CLEARANCE) return;
  fan(a, e, e.x < W / 2 ? 0 : Math.PI, 2, 0.16, 1.9, { radius: BIG });
});

/** A bubble that falls, then bounces low along the floor `bounces` times before it drops out of sight. */
const lob = (a: Arena, e: Enemy, vx: number, vy: number, bounces: number, bounciness = 0.5) =>
  fire(a, e.x, e.y, Math.atan2(vy, vx), Math.hypot(vx, vy), { radius: BIG, motion: 'boomerang', accel: BALL_GRAVITY, bounciness, bounces, look: 'bubble' });

/** Shots in one swing of a hose, and the ticks between them. */
const HOSE_SHOTS = 7;
const HOSE_STEP = 16;

/**
 * A hose at one side of the screen: a jet that arcs down to the floor and splashes along it. Where it
 * lands moves from the near side to the far one, and back the next time. `every` is the pause between
 * swings. The hose on the right starts half a turn late, so a pair, one on each side, take turns.
 */
export const hose: EscortAttack = (a, every) =>
  function* (e) {
    yield 70 + (e.x < W / 2 ? 0 : Math.round((HOSE_SHOTS * HOSE_STEP + every) / 2));
    for (let out = true; ; out = !out) {
      for (let i = 0; i < HOSE_SHOTS; i++) {
        const k = i / (HOSE_SHOTS - 1);
        const reach = 20 + (out ? k : 1 - k) * (W - 90);
        const fall = Math.sqrt((2 * (H - BIG - e.y)) / BALL_GRAVITY);
        if (inView(e)) lob(a, e, ((e.x < W / 2 ? 1 : -1) * reach) / fall, 0, 3, 0.6);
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
    fire(a, e.x, e.y, ang, 0.3, { radius: ARC_RADIUS, motion: 'accel', accel: 0.016, maxSpeed: 1.8, look: 'brick' });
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

/** Two biscuits up and two down at a time, from an enemy crossing the middle of the screen, and a bubble that falls off and bounces along the floor. */
export const spills = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  for (const way of [-DOWN, DOWN]) fan(a, e, way, 2, 0.6, 2, { radius: BIG, look: 'biscuit' });
  lob(a, e, a.rng.range(-1.8, 1.8), 0, 3, 0.6);
});

/** Suds thrown up from the floor every which way, some high and some low, that rain back down and bounce. */
export const suds = repeat((a, e) => {
  if (Math.hypot(a.player.x - e.x, a.player.y - e.y) < RING_CLEARANCE) return;
  lob(a, e, a.rng.range(-1.8, 1.8), -a.rng.range(2, 4.8), 2);
});

/** An attack whose every bullet is given to `dress` as it is fired, to change its looks. What those bullets fire in turn takes after them. */
export const dressed = (a: Arena, pattern: (e: Enemy) => ScriptGen, dress: (b: Bullet, e: Enemy) => void) =>
  function* (e: Enemy): ScriptGen {
    const script = pattern(e);
    for (;;) {
      const before = a.pool.count;
      const step = script.next();
      // New bullets go at the end of the pool.
      for (let i = before; i < a.pool.count; i++) dress(a.pool.active[i], e);
      if (step.done) return;
      yield step.value;
    }
  };

/** An attack whose bullets, and any they fire in turn, are the colour of its enemy's shield. */
export const inShieldColour = (a: Arena, pattern: (e: Enemy) => ScriptGen) =>
  dressed(a, pattern, (b, e) => {
    b.tint = SHIELDS[e.shield.type].color;
  });

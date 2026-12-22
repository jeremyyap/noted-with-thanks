import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser } from '../bullets/laser';
import { Script, type ScriptGen } from '../core/script';
import { H, W } from '../config';
import type { LevelId } from '../run/run';
import type { Arena } from '../stage/arena';
import { crossfire, risers, wall } from './bossPatterns';
import type { Enemy } from './enemy';
import {
  BIG,
  braidFrom,
  inShieldColour,
  LAWYER_BEAM,
  LAWYER_WARNING,
  PART,
  repeat,
  SMALL,
  sparkingLasers,
  squareBlock,
  tideRing,
} from './escortPatterns';
import { angleTo, bossAmplify, bossBurst, bossMirror, ENEMY_COLOR, fan, fire, ring, type Spot } from './patterns';

/*
 * The bosses' signature moves: a pool for each boss, on its department's firing theme.
 * A fight uses three of them, one for each of the boss's shields (see stage/bosses.ts).
 * Unlike escorts' attacks, their bullets may come from anywhere: the edges of the
 * screen, the floor, or around you. Whatever can come from behind you is slow, and
 * whatever appears near you waits first.
 *
 * These are all the moves' first level.
 */

type Pattern = (e: Enemy) => ScriptGen;

export interface BossMove {
  name: string;
  pattern: (a: Arena) => Pattern;
}

const DOWN = Math.PI / 2;
const TAU = Math.PI * 2;

/** Several patterns at once. */
const together =
  (...patterns: Pattern[]): Pattern =>
  function* (e) {
    const scripts = patterns.map((p) => new Script(p(e)));
    for (;;) {
      for (const s of scripts) s.step();
      yield 1;
    }
  };

const distance = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.y - q.y);

// ------------------------------------------------------------------ Finance: squares, four-way symmetry

const CELL = 96;
/** From just off the screen, slowly at first, so nothing springs up beside you. */
const FROM_EDGE = { radius: BIG, motion: 'accel', accel: 0.012, maxSpeed: 1.15, windFactor: 0 } as const;

/** Rows of cells fall while columns of them slide in from the left. Each lines up a third of a cell further on, so no cell stays safe. */
const spreadsheet = (a: Arena): Pattern =>
  function* () {
    yield 40;
    for (let n = a.rng.int(0, 2); ; n++) {
      const shift = (n % 3) * (CELL / 3);
      for (let x = shift; x <= W; x += CELL) fire(a, x, -12, DOWN, 0.4, { ...FROM_EDGE, look: 'dollar' });
      for (let y = 60 + shift; y <= H; y += CELL) fire(a, -12, y, 0, 0.4, { ...FROM_EDGE, look: 'dollar' });
      yield 84;
    }
  };

/** Four shots go out at right angles; each pays out four more, and each of those four more again. */
const compoundInterest = repeat((a, e) => {
  const payout = (every: number, child: ChildStyle): EmitterSpec => ({ shape: 'ring', count: 4, every, times: 1, popAfter: true, child });
  ring(a, e, 4, 1.7, angleTo(a, e), {
    radius: 15,
    windFactor: 0,
    emit: payout(105, { speed: 1.5, radius: 12, emit: payout(70, { speed: 1.6, radius: PART, look: 'dollar' }) }),
  });
});

/** How far the four arms swing either way (radians), and how long there and back takes (ticks). */
const ARM_SWING = 0.5;
const ARM_PERIOD = 620;

/** Four unbroken arms split the screen into quarters and swing to and fro, while blocks are thrown into yours. */
const fourQuarters = (a: Arena): Pattern =>
  together(
    function* (e) {
      yield 40;
      for (let t = 0; ; t += 8) {
        ring(a, e, 4, 2.4, Math.PI / 4 + ARM_SWING * Math.sin((t / ARM_PERIOD) * TAU), { radius: BIG, windFactor: 0, look: 'dollar' });
        yield 8;
      }
    },
    repeat((_, e) => squareBlock(a, e, angleTo(a, e)))(a, 130, 130),
  );

// ------------------------------------------------------------------ Sustainability: bullets that go back where they came from

/** How far rings swell, to the bottom corners, and how long shots are away (ticks). */
const SWELL_REACH = 540;
const SWELL_TICKS = 660;

/** Rings that swell and shrink back, from the boss and from either side in turn. */
const carbonCycle = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    for (let side = 0; ; side = 1 - side) {
      tideRing(a, e, SWELL_REACH, SWELL_TICKS);
      yield 135;
      tideRing(a, { x: side * W, y: H * 0.35 }, SWELL_REACH, SWELL_TICKS);
      yield 135;
    }
  };

const SWELL_STEP = 48;

/** The floor swells: shots rise out of it one after another, from one side to the other and back, and sink again. */
const risingTide = (a: Arena): Pattern =>
  together(
    function* () {
      yield 30;
      for (let n = 0; ; n++) {
        const shift = n % 2 ? SWELL_STEP / 2 : 0;
        for (let x = shift; x <= W; x += SWELL_STEP) {
          fire(a, n % 2 ? W - x : x, H + 12, -DOWN, 1, {
            radius: BIG,
            motion: 'tide',
            phase: -DOWN,
            amp: a.rng.range(150, 320),
            freq: Math.PI / SWELL_TICKS,
            life: SWELL_TICKS,
            windFactor: 0,
            look: 'recycle',
          });
          yield 13;
        }
      }
    },
    repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.7, 1.8, { radius: BIG, windFactor: 0, look: 'recycle' }))(a, 110, 90),
  );

/** Wide fans that fly out past you, stop, and go back to where they were thrown from. */
const returnToSender = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    for (let n = 0; ; n++) {
      fan(a, e, angleTo(a, e) + (n % 2 ? 0.15 : 0), 9, 2.4, 3.5, {
        radius: BIG,
        motion: 'return',
        accel: 0.0098,
        maxSpeed: 1.6,
        windFactor: 0,
        look: 'recycle',
      });
      yield 95;
    }
  };

// ------------------------------------------------------------------ Legal: lasers

const LETTER = 13;

/** Lines of small print scroll down, in words, while lasers rule lines across and down the page, one of each through you. */
const finePrint = (a: Arena): Pattern =>
  together(
    function* () {
      yield 20;
      for (;;) {
        for (let x = a.rng.range(-60, 0); x < W; ) {
          for (let n = a.rng.int(3, 6); n > 0; n--, x += LETTER) if (x > 0 && x < W) fire(a, x, -10, DOWN, 0.95, { radius: SMALL, windFactor: 0, look: 'square' });
          x += a.rng.range(65, 90);
        }
        yield 95;
      }
    },
    function* () {
      yield 90;
      for (;;) {
        const { x, y } = a.player;
        for (const off of [-150, 0, 150]) if (x + off > 0 && x + off < W) fireLaser(a.pool, x + off, -20, DOWN, ENEMY_COLOR, LAWYER_WARNING, LAWYER_BEAM);
        yield 50;
        for (const off of [-130, 0]) fireLaser(a.pool, -20, y + off, 0, ENEMY_COLOR, LAWYER_WARNING, LAWYER_BEAM);
        yield 170;
      }
    },
  );

/** Two sides take turns to question you, with lasers from the left and then the right, and the boss puts in a ring. */
const crossExamination = (a: Arena): Pattern =>
  together(
    function* () {
      yield 40;
      for (let side = a.rng.int(0, 1); ; side = 1 - side) {
        const from = { x: side * W, y: a.rng.range(H * 0.2, H * 0.5) };
        const aim = angleTo(a, from);
        yield* sparkingLasers(a, from, [aim - 0.35, aim, aim + 0.35]);
        yield 50;
      }
    },
    repeat((_, e) => ring(a, e, 14, 1.6, a.rng.range(0, TAU), { radius: BIG, windFactor: 0 }))(a, 120, 110),
  );

/** Lasers all round the boss, one of them through you, then again through the gaps. */
const closingArgument = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    const n = 8;
    for (;;) {
      const aim = angleTo(a, e);
      for (const turn of [0, Math.PI / n]) {
        yield* sparkingLasers(a, e, Array.from({ length: n }, (_, i) => aim + turn + (i / n) * TAU));
        yield 45;
      }
    }
  };

// ------------------------------------------------------------------ HR: waves

const AISLE = 96;
/** How far the aisles' sides sway (px), how tightly they wind down the screen, and how fast they wriggle (radians a tick). */
const AISLE_SWAY = 40;
const AISLE_WIND = 0.022;
const AISLE_WRIGGLE = 0.018;

/** Winding walls come down from the top, so you walk along with your aisle as it sways, dodging what the boss sends down it. */
const wellnessWalk = (a: Arena): Pattern =>
  together(
    function* () {
      yield 20;
      for (let t = 0; ; t += 11) {
        // Against the way they wind, or the two would cancel out into straight walls.
        const phase = -t * AISLE_WRIGGLE;
        for (let x = 0; x <= W; x += AISLE) {
          // Starts off to the side by as much as its wave does, so that it sways about x.
          fire(a, x - AISLE_SWAY * Math.sin(phase), -12, DOWN, 1.7, {
            radius: BIG,
            motion: 'sine',
            amp: AISLE_SWAY * AISLE_WIND,
            freq: AISLE_WIND,
            phase,
            windFactor: 0,
          });
        }
        yield 11;
      }
    },
    repeat((_, e) => fire(a, e.x, e.y, angleTo(a, e), 1.9, { radius: 13, windFactor: 0 }))(a, 100, 330),
  );

/** Braids from the boss, either side of you, with a big shot down the middle, then a braid at you from each top corner. */
const bondingSession = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    for (;;) {
      yield* braidFrom(a, e);
      fire(a, e.x, e.y, angleTo(a, e), 2.2, { radius: 14, motion: 'sine', amp: 0.6, freq: 0.05, windFactor: 0 });
      yield 55;
      for (const x of [40, W - 40]) {
        yield* braidFrom(a, { x, y: -12 }, [a.rng.range(-0.15, 0.15)]);
        yield 55;
      }
    }
  };

/** Rings of pairs that swing apart and together again as they spread, like links of a chain. */
const moodSwings = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    const n = 15;
    for (;;) {
      const from = a.rng.range(0, TAU);
      for (const phase of [0, Math.PI]) ring(a, e, n, 1.7, from, { radius: BIG, motion: 'sine', amp: 2, freq: 0.035, phase, windFactor: 0 });
      yield 80;
    }
  };

// ------------------------------------------------------------------ Comms: bullets that split

const split = (count: number, spread: number, every: number, child: ChildStyle): EmitterSpec => ({ shape: 'forward', count, spread, every, times: 1, popAfter: true, child });

/** Five big shots that each split into three, and each of those into three. */
const pressRelease = repeat((a, e) =>
  fan(a, e, angleTo(a, e), 5, 1.9, 1.9, {
    radius: 14,
    windFactor: 0,
    emit: split(3, 1.3, 110, { speed: 1.9, radius: BIG, emit: split(3, 0.8, 70, { speed: 1.9, radius: PART }) }),
  }),
);

/** Each shot becomes two, again and again, until it has spread everywhere. */
const goingViral = repeat((a, e) => {
  const share = (radii: number[]): EmitterSpec => {
    const [radius, ...rest] = radii;
    return split(2, 0.75, 52, { speed: 1.8, radius, ...(rest.length && { emit: share(rest) }) });
  };
  fan(a, e, angleTo(a, e), 3, 1.5, 1.8, { radius: 15, windFactor: 0, emit: share([13, 11, 9, PART]) });
});

/** Rockets keep this far to the side of you as they go up (px). */
const ROCKET_CLEARANCE = 70;

/** Rockets go up from the floor, burst above you, and the pieces split once more on their way down. */
const launchParty = repeat((a) => {
  const speed = 1.7;
  for (const half of [0, 1]) {
    let x = a.rng.range(30, W / 2 - 15) + (half * W) / 2;
    const off = x - a.player.x;
    if (Math.abs(off) < ROCKET_CLEARANCE) x = a.player.x + (off < 0 ? -1 : 1) * ROCKET_CLEARANCE;
    if (x < 20 || x > W - 20) continue;
    const rise = H + 12 - a.rng.range(170, 330);
    fire(a, x, H + 12, -DOWN, speed, {
      radius: 14,
      windFactor: 0,
      emit: {
        shape: 'ring',
        count: 11,
        every: Math.round(rise / speed),
        times: 1,
        popAfter: true,
        child: { speed: 1.5, radius: BIG, emit: split(2, 0.5, 75, { speed: 1.6, radius: PART }) },
      },
    });
  }
});

// ------------------------------------------------------------------ Facilities: hexagons, six-way symmetry

/** Shots along each side of a hexagon. */
const NUT_SIDE = 7;

/** Growing hexagons, each turned to put its corners where the last one's sides were. */
const nutsAndBolts = (a: Arena): Pattern =>
  function* (e) {
    yield 40;
    for (let k = 0; ; k++) {
      const from = k % 2 ? Math.PI / 6 : 0;
      for (let i = 0; i < 6 * NUT_SIDE; i++) {
        const along = ((i % NUT_SIDE) / NUT_SIDE - 0.5) * (Math.PI / 3);
        // Faster towards the corners, which have further to go.
        fire(a, e.x, e.y, from + (i / (6 * NUT_SIDE)) * TAU, 1.55 / Math.cos(along), { radius: BIG, windFactor: 0, look: 'screw' });
      }
      yield 100;
    }
  };

const SPRINKLER_GLIDE = 120;
const SPRINKLER_BRAKE = 0.02;

/** Six nuts glide out to the corners of a big hexagon, and each gives off six-way rings before it comes loose. */
const sprinklerTest = repeat((a, e) => {
  const from = a.rng.range(0, TAU / 6);
  for (let i = 0; i < 6; i++) {
    const ang = from + (i / 6) * TAU;
    const spot = { x: W / 2 + Math.cos(ang) * 190, y: H * 0.5 + Math.sin(ang) * 210 };
    if (distance(spot, a.player) < 110) continue;
    // Braking, it covers its first tick's distance over the brake.
    fire(a, e.x, e.y, Math.atan2(spot.y - e.y, spot.x - e.x), distance(spot, e) * SPRINKLER_BRAKE, {
      radius: 15,
      motion: 'brake',
      accel: SPRINKLER_BRAKE,
      windFactor: 0,
      look: 'hexagon',
      emit: { shape: 'ring', count: 6, delay: SPRINKLER_GLIDE + i * 12, every: 75, times: 4, turn: 0.26, popAfter: true, child: { speed: 1.4, radius: PART, look: 'screw' } },
    });
  }
});

const LOCK_REACH = 200;

/** Six bolts show around you, wait, then close in, and six more from in between them. The boss adds six-way rings. */
const lockdown = (a: Arena): Pattern =>
  together(
    function* () {
      yield 50;
      for (;;) {
        const { x, y } = a.player;
        const from = a.rng.range(0, TAU / 6);
        for (const turn of [0, Math.PI / 6]) {
          for (let i = 0; i < 6; i++) {
            const ang = from + turn + (i / 6) * TAU;
            const [c, s] = [Math.cos(ang), Math.sin(ang)];
            // As far out as fits on the screen; not at all if that is too close to you.
            const room = (at: number, dir: number, size: number) => (dir > 0 ? (size - 12 - at) / dir : dir < 0 ? (12 - at) / dir : Infinity);
            const reach = Math.min(LOCK_REACH, room(x, c, W), room(y, s, H));
            if (reach < 100 || distance(a.player, { x: x + c * reach, y: y + s * reach }) < 80) continue;
            fire(a, x + c * reach, y + s * reach, ang + Math.PI, 0.3, { radius: 12, hold: 55, motion: 'accel', accel: 0.015, maxSpeed: 1.6, windFactor: 0, look: 'hexagon' });
          }
          yield 60;
        }
        yield 50;
      }
    },
    function* (e) {
      yield 80;
      for (let turn = 0; ; turn += 0.17) {
        ring(a, e, 6, 1.9, angleTo(a, e) + turn, { radius: BIG, windFactor: 0, look: 'screw' });
        yield 38;
      }
    },
  );

// ------------------------------------------------------------------ Internal Audit: homing bullets

/** One more question after another, from either side in turn, each following you about, while rings leave you less room. */
const followUps = (a: Arena): Pattern =>
  together(
    function* () {
      yield 40;
      for (let side = a.rng.int(0, 1); ; side = 1 - side) {
        const from = { x: side ? W + 12 : -12, y: a.rng.range(90, 220) };
        fire(a, from.x, from.y, angleTo(a, from), 1.9, { radius: 12, windFactor: 0, turnRate: 0.012, homeTicks: 300 });
        yield 65;
      }
    },
    repeat((_, e) => ring(a, e, 12, 1.5, a.rng.range(0, TAU), { radius: BIG, windFactor: 0 }))(a, 130, 100),
  );

const SAMPLES = 9;

/** Samples picked at random all over the upper part of the screen; one after another they turn on you. */
const randomSampling = repeat((a) => {
  const picked: Spot[] = [];
  for (let tries = 0; picked.length < SAMPLES && tries < 90; tries++) {
    const spot = { x: a.rng.range(25, W - 25), y: a.rng.range(80, H * 0.6) };
    if (distance(spot, a.player) < 150 || picked.some((p) => distance(p, spot) < 60)) continue;
    const hold = 60 + picked.length * 14;
    picked.push(spot);
    fire(a, spot.x, spot.y, angleTo(a, spot), 0.4, { radius: BIG, hold, motion: 'accel', accel: 0.025, maxSpeed: 2.2, windFactor: 0, turnRate: 0.02, homeTicks: hold + 70 });
  }
});

/** Shots go out in every direction, then all come round to you, each to its own place beside you. */
const fullAudit = repeat((a, e) => {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const ang = -DOWN + ((i + 0.5) / n) * TAU;
    // The first half goes out to the right, so it comes round on that side. One comes right at you.
    const beside = (n / 2 - i) * 42;
    fire(a, e.x, e.y, ang, 2, { radius: BIG, windFactor: 0, turnRate: 0.02, homeTicks: 170, homeDX: beside });
  }
});

// ------------------------------------------------------------------ The Director: bullets from every edge

/** Walls with one way through, and a ring behind each. */
const openDoor = (a: Arena): Pattern =>
  together(wall(a, 190, 40), repeat((_, e) => ring(a, e, 12, 1.7, a.rng.range(0, TAU), { radius: BIG, windFactor: 0 }))(a, 190, 135));

/** Rows rise from the floor while rings come down on them. */
const bottomUp = (a: Arena): Pattern =>
  together(risers(a, 80, 30), repeat((_, e) => ring(a, e, 14, 1.6, a.rng.range(0, TAU), { radius: BIG, windFactor: 0 }))(a, 120, 70));

/** Rows cross from both sides while the boss fires fans at you. */
const crossFunctional = (a: Arena): Pattern =>
  together(crossfire(a, 60, 30), repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.5, 2, { radius: BIG, windFactor: 0 }))(a, 100, 80));

// ------------------------------------------------------------------

/** A move whose bullets are the colour of the boss's shield. */
const move = (name: string, pattern: (a: Arena) => Pattern): BossMove => ({ name, pattern: (a) => inShieldColour(a, pattern(a)) });

export const BOSS_MOVES: Record<LevelId, BossMove[]> = {
  // Procurement's bullets are white, as they are in the rest of its level.
  intro: [
    { name: 'rings and triples', pattern: bossMirror },
    { name: 'spiral', pattern: bossAmplify },
    { name: 'fountain', pattern: bossBurst },
  ],
  finance: [
    move('spreadsheet', spreadsheet),
    move('compound interest', (a) => compoundInterest(a, 165, 40)),
    move('four quarters', fourQuarters),
  ],
  sustainability: [move('carbon cycle', carbonCycle), move('rising tide', risingTide), move('return to sender', returnToSender)],
  legal: [move('fine print', finePrint), move('cross-examination', crossExamination), move('closing argument', closingArgument)],
  hr: [move('wellness walk', wellnessWalk), move('bonding session', bondingSession), move('mood swings', moodSwings)],
  comms: [
    move('press release', (a) => pressRelease(a, 190, 40)),
    move('going viral', (a) => goingViral(a, 200, 40)),
    move('launch party', (a) => launchParty(a, 120, 30)),
  ],
  facilities: [
    move('nuts and bolts', nutsAndBolts),
    move('sprinkler test', (a) => sprinklerTest(a, 330, 40)),
    move('lockdown', lockdown),
  ],
  audit: [
    move('follow-ups', followUps),
    move('random sampling', (a) => randomSampling(a, 190, 40)),
    move('full audit', (a) => fullAudit(a, 140, 40)),
  ],
  boss: [move('open door', openDoor), move('bottom up', bottomUp), move('cross-functional', crossFunctional)],
};

import type { Bullet } from '../bullets/bullet';
import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser } from '../bullets/laser';
import { Script, type ScriptGen } from '../core/script';
import { ENEMY_PACE, H, W } from '../config';
import type { LevelId } from '../run/run';
import type { Arena } from '../stage/arena';
import { SCHEMES } from './bossColours';
import { crossfire, risers, wall } from './bossPatterns';
import type { Enemy } from './enemy';
import {
  BIG,
  braidFrom,
  dressed,
  LAWYER_BEAM,
  LAWYER_WARNING,
  PART,
  repeat,
  SMALL,
  sparkingLasers,
  squareBlock,
  tideRing,
} from './squadPatterns';
import { angleTo, bossAmplify, bossBurst, bossMirror, ENEMY_COLOR, fan, fire, ring, type Spot } from './patterns';

/*
 * The bosses' signature moves: a pool for each boss, on its department's firing theme.
 * A fight uses three of them, one for each of the boss's shields (see stage/bosses.ts).
 * Unlike squads' attacks, their bullets may come from anywhere: the edges of the
 * screen, the floor, or around you. Whatever can come from behind you is slow, and
 * whatever appears near you waits first.
 *
 * Each move has its own shapes, and all three of its boss's colours (bossColours.ts): what
 * has no colour here gets the main one. A colour goes with a shape or a part of the move,
 * or takes turns, never at random. The shapes are plain, with no letters, faces or signs on
 * them: most turn to point the way they fly, and those don't read sideways or upside down.
 *
 * A move has up to five levels, the same pattern but harder. Only Finance's have been made so
 * far: the others play the same at every level.
 */

type Pattern = (e: Enemy) => ScriptGen;

export interface BossMove {
  name: string;
  /** `level` is from 1 to MAX_LEVEL. */
  pattern: (a: Arena, level?: number) => Pattern;
}

export const MAX_LEVEL = 5;

const DOWN = Math.PI / 2;
const TAU = Math.PI * 2;

const { finance, sustainability, legal, hr, comms, facilities, audit, boss } = SCHEMES;

/** Gives each of these in turn. */
const inTurn = <T>(...all: T[]) => {
  let n = 0;
  return () => all[n++ % all.length];
};

/** What a move's setting is at this level, given all five. */
const byLevel = <T>(level: number, ...settings: [T, T, T, T, T]): T => settings[Math.max(1, Math.min(MAX_LEVEL, level)) - 1];

/** Several patterns at once. */
const together =
  (...patterns: Pattern[]): Pattern =>
  function* (e) {
    const scripts = patterns.map((p) => new Script(p(e)));
    for (;;) {
      for (const s of scripts) s.step(e.pace);
      yield 1;
    }
  };

const distance = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.y - q.y);

// ------------------------------------------------------------------ Finance: squares, four-way symmetry; and Leverage: small things that get out of hand

/** From just off the screen, slowly at first, so nothing springs up beside you. */
const FROM_EDGE = { radius: BIG, motion: 'accel', accel: 0.012, maxSpeed: 1.15 } as const;

/**
 * Rows of cells fall while columns of them, notes and coins in turn, slide in from the left.
 * Each lines up a third of a cell further on, so no cell stays safe. Harder: more often, then
 * columns from the right too, then smaller cells.
 */
const spreadsheet = (a: Arena, level: number): Pattern =>
  function* () {
    const cell = byLevel(level, 96, 96, 96, 88, 82);
    const every = byLevel(level, 84, 74, 74, 70, 64);
    yield 40;
    for (let n = a.rng.int(0, 2); ; n++) {
      const shift = (n % 3) * (cell / 3);
      const right = level >= 3 && n % 2 === 1;
      for (let x = shift; x <= W; x += cell) fire(a, x, -12, DOWN, 0.4, { ...FROM_EDGE, look: 'square' });
      for (let y = 60 + shift; y <= H; y += cell) {
        const look = n % 2 ? ({ look: 'coin', tint: finance.second } as const) : ({ look: 'slip', tint: finance.third } as const);
        fire(a, right ? W + 12 : -12, y, right ? Math.PI : 0, 0.4, { ...FROM_EDGE, ...look });
      }
      yield every;
    }
  };

/**
 * Four shots go out at right angles; each pays out four more, and each of those four more again.
 * Harder: more often, then with every other set aimed so you're between its shots, then eight shots.
 */
const dividends = (a: Arena, level: number): Pattern => {
  const payout = (every: number, child: ChildStyle): EmitterSpec => ({ shape: 'ring', count: 4, every, times: 1, popAfter: true, child });
  const shots = byLevel(level, 4, 4, 4, 4, 8);
  const turns = level >= 3 ? inTurn(0, Math.PI / shots) : () => 0;
  return repeat((_, e) => {
    ring(a, e, shots, 1.7, angleTo(a, e) + turns(), {
      radius: 15,
      emit: payout(105, { speed: 1.5, radius: 12, tint: finance.third, emit: payout(70, { speed: 1.6, radius: PART, look: 'coin', tint: finance.second }) }),
    });
  })(a, byLevel(level, 165, 145, 135, 110, 140), 40);
};

/** How far the four arms swing either way (radians). */
const ARM_SWING = 0.5;

/**
 * Four unbroken arms split the screen into quarters and swing to and fro, while blocks are
 * thrown into yours. Harder: more blocks, faster arms, then bigger blocks.
 */
const fourQuarters = (a: Arena, level: number): Pattern => {
  const money = inTurn({ look: 'coin', tint: finance.second } as const, { look: 'slip', tint: finance.third } as const);
  let block = money();
  /** How long the arms take to swing there and back (ticks). */
  const period = byLevel(level, 620, 620, 560, 540, 500);
  return together(
    function* (e) {
      yield 40;
      for (let t = 0; ; t += 8) {
        ring(a, e, 4, 2.4, Math.PI / 4 + ARM_SWING * Math.sin((t / period) * TAU), { radius: BIG, look: 'square' });
        yield 8;
      }
    },
    dressed(a, repeat((_, e) => {
      block = money();
      squareBlock(a, e, angleTo(a, e), byLevel(level, 3, 3, 3, 4, 4));
    })(a, byLevel(level, 130, 112, 104, 104, 90), 130), (b) => {
      b.look = block.look;
      b.tint = block.tint;
    }),
  );
};

/** Between the centres of the bids, and of the offers. Every other column is half of it further out, so no gap runs straight through. */
const ORDER_GAP = 40;
/** How far the price can climb from its lowest. */
const PRICE_RANGE = 200;
/** How near the spread's lower edge comes to the bottom of the screen. */
const SPREAD_FLOOR = 10;

const COIN = { radius: PART, look: 'coin', tint: finance.second } as const;

/** Three coins: at you, so you step aside, then either side of you, so you don't. */
const coinFans = (a: Arena): Pattern => {
  const aside = inTurn(0, 0.17);
  return repeat((_, e) => fan(a, e, angleTo(a, e) + aside(), 3, 0.68, 2.4, COIN))(a, 74, 120);
};

/** Rings of coins, each turned a little further than the last, so that they curl past you. Now and then they turn back. */
const coinSpiral = (a: Arena, level: number): Pattern =>
  function* (e) {
    const coins = level >= 3 ? 15 : 12;
    let ang = a.rng.range(0, TAU);
    let turn = a.rng.next() < 0.5 ? -1 : 1;
    yield 120;
    for (;;) {
      for (let i = a.rng.int(8, 12); i > 0; i--) {
        ring(a, e, coins, 2.2, ang, COIN);
        ang += (turn * TAU) / coins / 3.4;
        yield level >= 3 ? 22 : 28;
      }
      turn = -turn;
    }
  };

/** Between two coins of a wall (radians): too close to fit through, however far they have come. */
const WALL_STEP = 0.04;
/** How far a wall reaches either side of straight down (radians). */
const WALL_REACH = 1.35;

/** Walls of coins right across the screen, from the top middle, with one gap, which is somewhere else each time. */
const coinWalls = (a: Arena, level: number): Pattern =>
  function* () {
    const from = { x: W / 2, y: -BIG };
    const gap = level >= 5 ? 130 : 156;
    let x = a.player.x;
    yield 120;
    for (;;) {
      // Far enough that you mostly have to move, on whichever side has room.
      const shift = level >= 5 ? a.rng.range(80, 150) : a.rng.range(70, 130);
      const left = x - shift < 70 || (x + shift <= W - 70 && a.rng.next() < 0.5);
      x = Math.max(70, Math.min(W - 70, left ? x + shift : x - shift));
      const to = { x, y: Math.max(a.player.y, 280) };
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      const edge = (gap / 2 + BIG) / distance(to, from);
      for (const side of [-1, 1]) {
        for (let t = ang + side * edge; Math.abs(t - DOWN) < WALL_REACH; t += side * WALL_STEP) fire(a, from.x, from.y, t, 1.53, { ...COIN, radius: BIG });
      }
      yield level >= 5 ? 120 : 140;
    }
  };

/**
 * A market with no room but the spread: green above, red below, and a way between them that
 * goes up and down like a price as it all comes in from the right. The boss fires coins into
 * it: fans at first, then a spiral, then walls with a gap to get to. Harder: also a narrower
 * spread that moves more, and at the top level the price sometimes crashes.
 */
const bidAskSpread = (a: Arena, level: number): Pattern =>
  together(
    byLevel(level, coinFans, coinSpiral, coinSpiral, coinWalls, coinWalls)(a, level),
    function* () {
      const spread = byLevel(level, 160, 146, 132, 120, 110);
      const every = byLevel(level, 42, 38, 35, 32, 31);
      /** The most the price moves from one column to the next. */
      const swing = byLevel(level, 18, 23, 28, 32, 35);
      // A column is ORDER_GAP behind the one before by the time it comes, however fast bullets fly.
      const speed = ORDER_GAP / (every * ENEMY_PACE);
      const lowest = H - SPREAD_FLOOR - spread / 2;
      const inside = (y: number) => Math.max(lowest - PRICE_RANGE, Math.min(lowest, y));
      let price = inside(a.player.y);
      let target = price;
      let pace = swing;
      yield 30;
      for (let n = 1; ; n++) {
        if (Math.abs(target - price) < 1) {
          const crash = level >= 5 && price < lowest - 110 && a.rng.next() < 0.6;
          target = crash ? lowest : inside(price + a.rng.range(60, 170) * (a.rng.next() < 0.5 ? -1 : 1));
          pace = crash ? 49 : a.rng.range(swing * 0.4, swing);
        }
        price += Math.max(-pace, Math.min(pace, target - price));
        const x = W + 12;
        const out = spread / 2 + BIG + (n % 2) * (ORDER_GAP / 2);
        for (let y = price - out; y > -BIG; y -= ORDER_GAP) fire(a, x, y, Math.PI, speed, { radius: BIG, look: 'square', tint: finance.third });
        for (let y = price + out; y < H + BIG; y += ORDER_GAP) fire(a, x, y, Math.PI, speed, { radius: BIG, look: 'square' });
        yield every;
      }
    },
  );

/** Debts double in size every 2.5 seconds, however fast bullets fly. */
const DEBT_GROWTH = (2 ** (1 / 150) - 1) / ENEMY_PACE;

/**
 * Tiny debts that grow the longer they roll, faster and faster: easy to pass near the top, huge
 * at the bottom. Small change comes out four ways in between. Harder: they roll back in off
 * the sides, once each; then slower in a wider fan, so that they have longer to grow. Levels 3
 * and 5 are the ones before them with rings of small change as well.
 */
const compoundInterest = (a: Arena, level: number): Pattern => {
  const change = inTurn({ look: 'coin', tint: finance.second } as const, { look: 'slip', tint: finance.third } as const);
  /** At you, but always mostly down, so that no debt rolls about near the top for long. */
  const roll = (e: Spot) => Math.max(DOWN - 0.35, Math.min(DOWN + 0.35, angleTo(a, e)));
  const changeEvery = byLevel(level, 150, 110, 110, 135, 135);
  const patterns = [
    repeat((_, e) =>
      fan(a, e, roll(e) + a.rng.range(-0.32, 0.32), 4, byLevel(level, 1.9, 1.4, 1.4, 1.9, 1.9), byLevel(level, 1.35, 1.6, 1.6, 1.35, 1.35), {
        radius: byLevel(level, 8, 4, 4, 4, 4),
        grow: DEBT_GROWTH,
        maxRadius: 90,
        look: 'coin',
        ...(level >= 2 && { bounciness: 0.5, sideBounces: 1 }),
      }),
    )(a, byLevel(level, 150, 120, 120, 135, 135), 40),
    repeat((_, e) => {
      const from = a.rng.range(0, TAU);
      const st = { radius: PART, ...change() };
      for (let i = 0; i < 4; i++) fan(a, e, from + (i / 4) * TAU, 3, 0.5, 1.9, st);
    })(a, changeEvery, 110),
  ];
  // Halfway between the others.
  if (level === 3 || level >= 5) patterns.push(repeat((_, e) => ring(a, e, 12, 1.9, a.rng.range(0, TAU), { radius: PART, ...change() }))(a, changeEvery, 110 + changeEvery / 2));
  return together(...patterns);
};

/** Ticks a loan takes to grow once it is called in, and how much bigger it gets: as much as Leverage makes your shots. */
const CALL_WARNING = 45;
const CALL_SIZE = 1.8;
const LOAN = 8;
const LOAN_BRAKE = 0.03;

/**
 * Small notes are lent out all over the screen, where they stay. Then every one is called in at
 * once: they turn red and swell, and fly back to the boss, faster than they came. It pays the lot
 * out again as a ring of big squares. Harder: more loans, called in sooner and faster, then a
 * second ring.
 */
const marginCall = (a: Arena, level: number): Pattern => {
  const columns = byLevel(level, 4, 4, 5, 5, 6);
  const rows = byLevel(level, 3, 4, 4, 5, 5);
  const back = byLevel(level, 2.8, 3, 3.3, 3.6, 3.9);
  const isLoan = (b: Bullet) => b.faction === 'enemy' && !b.reflected && b.motion === 'brake';
  const loans = () => a.pool.active.slice(0, a.pool.count).filter(isLoan);
  return together(
    function* (e) {
      yield 30;
      for (;;) {
        for (let i = 0; i < rows * columns; i++) {
          const spot = {
            x: ((i % columns) + 0.5) * (W / columns) + a.rng.range(-22, 22),
            y: 215 + Math.floor(i / columns) * (385 / (rows - 1)) + a.rng.range(-18, 18),
          };
          if (distance(spot, a.player) < 100) continue;
          // Braking, it covers its first tick's distance over the brake.
          fire(a, e.x, e.y, Math.atan2(spot.y - e.y, spot.x - e.x), distance(spot, e) * LOAN_BRAKE, { radius: LOAN, motion: 'brake', accel: LOAN_BRAKE, look: 'slip', tint: finance.third });
          yield 4;
        }
        yield byLevel(level, 120, 115, 110, 100, 90);
        for (const b of loans()) {
          b.look = 'square';
          b.tint = finance.main;
          b.grow = CALL_SIZE ** (1 / CALL_WARNING) - 1;
          b.maxRadius = LOAN * CALL_SIZE;
        }
        yield CALL_WARNING;
        const k = a.pool.enemyPace;
        for (const b of loans()) {
          b.motion = 'return';
          b.returning = true;
          b.anchor = 'point';
          b.anchorX = e.x;
          b.anchorY = e.y;
          b.accel = 0.06 * k * k;
          b.maxSpeed = back * k;
        }
        yield 150;
        for (let r = 0; r < byLevel(level, 1, 1, 1, 2, 2); r++) {
          ring(a, e, byLevel(level, 14, 16, 18, 18, 20), 2.3, angleTo(a, e) + (r * Math.PI) / 18, { radius: LOAN * CALL_SIZE, look: 'square' });
          yield 45;
        }
        yield 30;
      }
    },
    repeat((_, e) => fan(a, e, angleTo(a, e), byLevel(level, 1, 3, 3, 3, 5), byLevel(level, 0, 0.5, 0.5, 0.5, 0.9), 2, { radius: BIG, look: 'coin', tint: finance.second }))(a, byLevel(level, 75, 85, 75, 70, 70), 90),
  );
};

// ------------------------------------------------------------------ Sustainability: bullets that go back where they came from

/** How far rings swell, to the bottom corners, and how long shots are away (ticks). */
const SWELL_REACH = 540;
const SWELL_TICKS = 660;

/** Rings that swell and shrink back, from the boss and from either side in turn. */
const carbonCycle = (a: Arena): Pattern =>
  dressed(a, function* (e) {
    yield 40;
    for (let side = 0; ; side = 1 - side) {
      tideRing(a, e, SWELL_REACH, SWELL_TICKS);
      yield 135;
      tideRing(a, { x: side * W, y: H * 0.35 }, SWELL_REACH, SWELL_TICKS);
      yield 135;
    }
  }, (b) => {
    // The boss's rings are leaves, the others plain and round.
    const own = b.anchorX > 0 && b.anchorX < W;
    b.look = own ? 'leaf' : null;
    if (!own) b.tint = b.anchorX > 0 ? sustainability.third : sustainability.second;
  });

const SWELL_STEP = 48;

/** The floor swells: shots rise out of it one after another, from one side to the other and back, and sink again. */
const risingTide = (a: Arena): Pattern => {
  const leaves = inTurn(sustainability.main, sustainability.main, sustainability.third);
  return together(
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
            look: 'drop',
            tint: sustainability.second,
          });
          yield 13;
        }
      }
    },
    repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.7, 1.8, { radius: BIG, look: 'leaf', tint: leaves() }))(a, 110, 90),
  );
};

/** Wide fans that fly out past you, stop, and go back to where they were thrown from. */
const returnToSender = (a: Arena): Pattern =>
  function* (e) {
    const letters = inTurn(sustainability.main, sustainability.second, sustainability.main, sustainability.third);
    yield 40;
    for (let n = 0; ; n++) {
      fan(a, e, angleTo(a, e) + (n % 2 ? 0.15 : 0), 9, 2.4, 3.5, {
        radius: BIG,
        motion: 'return',
        accel: 0.0098,
        maxSpeed: 1.6,
        look: 'slip',
        tint: letters(),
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
      // One word in four has been marked up.
      const words = inTurn(legal.second, legal.second, legal.second, legal.third);
      yield 20;
      for (;;) {
        for (let x = a.rng.range(-60, 0); x < W; ) {
          const tint = words();
          for (let n = a.rng.int(3, 6); n > 0; n--, x += LETTER) if (x > 0 && x < W) fire(a, x, -10, DOWN, 0.95, { radius: SMALL, look: 'square', tint });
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

/** What lasers knock out of the edge of the screen: diamonds. */
const sparks = (b: Bullet, tint = legal.third) => {
  if (b.length > 0) return;
  b.look = 'diamond';
  b.tint = tint;
};

/** Two sides take turns to question you, with lasers from the left and then the right, and the boss puts in a ring. */
const crossExamination = (a: Arena): Pattern =>
  together(
    dressed(a, function* () {
      yield 40;
      for (let side = a.rng.int(0, 1); ; side = 1 - side) {
        const from = { x: side * W, y: a.rng.range(H * 0.2, H * 0.5) };
        const aim = angleTo(a, from);
        yield* sparkingLasers(a, from, [aim - 0.35, aim, aim + 0.35]);
        yield 50;
      }
    }, (b) => sparks(b)),
    repeat((_, e) => ring(a, e, 14, 1.6, a.rng.range(0, TAU), { radius: BIG, tint: legal.second }))(a, 120, 110),
  );

/** Lasers all round the boss, one of them through you, then again through the gaps. */
const closingArgument = (a: Arena): Pattern => {
  let again = false;
  return dressed(a, function* (e) {
    yield 40;
    const n = 8;
    for (;;) {
      const aim = angleTo(a, e);
      for (const turn of [0, Math.PI / n]) {
        again = turn > 0;
        yield* sparkingLasers(a, e, Array.from({ length: n }, (_, i) => aim + turn + (i / n) * TAU));
        yield 45;
      }
    }
  }, (b) => sparks(b, again ? legal.second : legal.third));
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
            look: 'heart',
            ...((x / AISLE) % 2 && { tint: hr.second }),
          });
        }
        yield 11;
      }
    },
    repeat((_, e) => void fire(a, e.x, e.y, angleTo(a, e), 1.9, { radius: 13, tint: hr.third }))(a, 100, 330),
  );

/** Braids from the boss, either side of you, with a big shot down the middle, then a braid at you from each top corner. */
const bondingSession = (a: Arena): Pattern =>
  dressed(a, function* (e) {
    yield 40;
    for (;;) {
      yield* braidFrom(a, e);
      fire(a, e.x, e.y, angleTo(a, e), 2.2, { radius: 14, motion: 'sine', amp: 0.6, freq: 0.05, look: 'heart', tint: hr.third });
      yield 55;
      for (const x of [40, W - 40]) {
        yield* braidFrom(a, { x, y: -12 }, [a.rng.range(-0.15, 0.15)]);
        yield 55;
      }
    }
  }, (b) => {
    // One strand of each braid.
    if (b.phase > 0) b.tint = hr.second;
  });

/** Rings of pairs that swing apart and together again as they spread, like links of a chain. */
const moodSwings = (a: Arena): Pattern =>
  function* (e) {
    const tears = inTurn(hr.main, hr.second);
    yield 40;
    const n = 15;
    for (;;) {
      const from = a.rng.range(0, TAU);
      ring(a, e, n, 1.7, from, { radius: BIG, motion: 'sine', amp: 2, freq: 0.035, tint: hr.third });
      ring(a, e, n, 1.7, from, { radius: BIG, motion: 'sine', amp: 2, freq: 0.035, phase: Math.PI, look: 'drop', tint: tears() });
      yield 80;
    }
  };

// ------------------------------------------------------------------ Comms: bullets that split

const split = (count: number, spread: number, every: number, child: ChildStyle): EmitterSpec => ({ shape: 'forward', count, spread, every, times: 1, popAfter: true, child });

/** Five big shots that each split into three, and each of those into three. */
const pressRelease = repeat((a, e) =>
  fan(a, e, angleTo(a, e), 5, 1.9, 1.9, {
    radius: 14,
    emit: split(3, 1.3, 110, { speed: 1.9, radius: BIG, tint: comms.second, emit: split(3, 0.8, 70, { speed: 1.9, radius: PART, look: 'slip', tint: comms.third }) }),
  }),
);

/** Each shot becomes two, again and again, until it has spread everywhere. */
const goingViral = repeat((a, e) => {
  const share = (sizes: [radius: number, tint: number][]): EmitterSpec => {
    const [[radius, tint], ...rest] = sizes;
    // What it all comes to is likes.
    return split(2, 0.75, 52, { speed: 1.8, radius, tint, ...(rest.length ? { emit: share(rest) } : { look: 'heart' }) });
  };
  fan(a, e, angleTo(a, e), 3, 1.5, 1.8, { radius: 15, emit: share([[13, comms.second], [11, comms.main], [9, comms.second], [PART, comms.third]]) });
});

/** Rockets keep this far to the side of you as they go up (px). */
const ROCKET_CLEARANCE = 70;

/** Rockets go up from the floor, burst above you, and the pieces split once more on their way down. */
const launchParty = repeat((a) => {
  const colours = [comms.second, comms.third];
  const first = a.rng.int(0, 1);
  const speed = 1.7;
  for (const half of [0, 1]) {
    let x = a.rng.range(30, W / 2 - 15) + (half * W) / 2;
    const off = x - a.player.x;
    if (Math.abs(off) < ROCKET_CLEARANCE) x = a.player.x + (off < 0 ? -1 : 1) * ROCKET_CLEARANCE;
    if (x < 20 || x > W - 20) continue;
    const rise = H + 12 - a.rng.range(170, 330);
    fire(a, x, H + 12, -DOWN, speed, {
      radius: 14,
      look: 'rocket',
      emit: {
        shape: 'ring',
        count: 11,
        every: Math.round(rise / speed),
        times: 1,
        popAfter: true,
        child: { speed: 1.5, radius: BIG, emit: split(2, 0.5, 75, { speed: 1.6, radius: PART, look: 'star', tint: colours[(first + half) % 2] }) },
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
    const nuts = inTurn(facilities.second, facilities.third);
    yield 40;
    for (let k = 0; ; k++) {
      const look = k % 2 ? ({ look: 'hexagon', tint: nuts() } as const) : {};
      const from = k % 2 ? Math.PI / 6 : 0;
      for (let i = 0; i < 6 * NUT_SIDE; i++) {
        const along = ((i % NUT_SIDE) / NUT_SIDE - 0.5) * (Math.PI / 3);
        // Faster towards the corners, which have further to go.
        fire(a, e.x, e.y, from + (i / (6 * NUT_SIDE)) * TAU, 1.55 / Math.cos(along), { radius: BIG, ...look });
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
      look: 'hexagon',
      tint: facilities.second,
      emit: { shape: 'ring', count: 6, delay: SPRINKLER_GLIDE + i * 12, every: 75, times: 4, turn: 0.26, popAfter: true, child: { speed: 1.4, radius: PART, look: 'drop', tint: i % 2 ? facilities.third : facilities.main } },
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
            fire(a, x + c * reach, y + s * reach, ang + Math.PI, 0.3, { radius: 12, hold: 55, motion: 'accel', accel: 0.015, maxSpeed: 1.6, look: 'triangle', tint: facilities.second });
          }
          yield 60;
        }
        yield 50;
      }
    },
    function* (e) {
      const screws = inTurn(facilities.main, facilities.third);
      yield 80;
      for (let turn = 0; ; turn += 0.17) {
        ring(a, e, 6, 1.9, angleTo(a, e) + turn, { radius: BIG, tint: screws() });
        yield 38;
      }
    },
  );

// ------------------------------------------------------------------ Internal Audit: homing bullets

/** One more question after another, from either side in turn, each following you about, while rings leave you less room. */
const followUps = (a: Arena): Pattern => {
  const marks = inTurn({ tint: audit.second }, { look: 'diamond', tint: audit.third } as const);
  return together(
    function* () {
      yield 40;
      for (let side = a.rng.int(0, 1); ; side = 1 - side) {
        const from = { x: side ? W + 12 : -12, y: a.rng.range(90, 220) };
        fire(a, from.x, from.y, angleTo(a, from), 1.9, { radius: 12, turnRadius: 158.3, homeDist: 570, look: 'target' });
        yield 65;
      }
    },
    repeat((_, e) => ring(a, e, 12, 1.5, a.rng.range(0, TAU), { radius: BIG, ...marks() }))(a, 130, 100),
  );
};

const SAMPLES = 9;

/** What each sample turns out to be. */
const FINDINGS = [{ look: 'target' }, { look: 'diamond', tint: audit.third }, { tint: audit.second }] as const;

/** Samples picked at random all over the upper part of the screen; one after another they turn on you. */
const randomSampling = repeat((a) => {
  const picked: Spot[] = [];
  for (let tries = 0; picked.length < SAMPLES && tries < 90; tries++) {
    const spot = { x: a.rng.range(25, W - 25), y: a.rng.range(80, H * 0.6) };
    if (distance(spot, a.player) < 150 || picked.some((p) => distance(p, spot) < 60)) continue;
    const hold = 60 + picked.length * 14;
    const maxSpeed = 2.2;
    picked.push(spot);
    fire(a, spot.x, spot.y, angleTo(a, spot), 0.4, { radius: BIG, hold, motion: 'accel', accel: 0.025, maxSpeed, turnRadius: 110, homeDist: (hold + 70) * maxSpeed, ...FINDINGS[picked.length % 3] });
  }
});

const ANSWERS = [{ look: 'target' }, { tint: audit.second }, { look: 'target' }, { look: 'diamond', tint: audit.third }] as const;

/** Shots go out in every direction, then all come round to you, each to its own place beside you. */
const fullAudit = repeat((a, e) => {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const ang = -DOWN + ((i + 0.5) / n) * TAU;
    // The first half goes out to the right, so it comes round on that side. One comes right at you.
    const beside = (n / 2 - i) * 42;
    fire(a, e.x, e.y, ang, 2, { radius: BIG, turnRadius: 100, homeDist: 340, homeDX: beside, ...ANSWERS[i % 4] });
  }
});

// ------------------------------------------------------------------ The Director: bullets from every edge

/** Walls with one way through, and a ring behind each. */
const openDoor = (a: Arena): Pattern => {
  const pages = inTurn(boss.second, boss.third);
  return together(wall(a, 190, 40), repeat((_, e) => ring(a, e, 12, 1.7, a.rng.range(0, TAU), { radius: BIG, look: 'slip', tint: pages() }))(a, 190, 135));
};

/** Rows rise from the floor while rings come down on them. */
const bottomUp = (a: Arena): Pattern => {
  const rings = inTurn(boss.second, boss.third);
  return together(risers(a, 80, 30), repeat((_, e) => ring(a, e, 14, 1.6, a.rng.range(0, TAU), { radius: BIG, look: 'diamond', tint: rings() }))(a, 120, 70));
};

/** Rows cross from both sides while the boss fires fans at you. */
const crossFunctional = (a: Arena): Pattern =>
  together(dressed(a, crossfire(a, 60, 30), (b) => {
    if (b.vx < 0) b.tint = boss.third;
  }), repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.5, 2, { radius: BIG, look: 'diamond', tint: boss.second }))(a, 100, 80));

// ------------------------------------------------------------------

/** A boss's moves, whose bullets are its main colour unless they have one of their own. */
const pool = (id: LevelId, moves: [name: string, pattern: (a: Arena, level: number) => Pattern][]): BossMove[] =>
  moves.map(([name, pattern]) => ({
    name,
    pattern: (a, level = 1) =>
      dressed(a, pattern(a, level), (b) => {
        if (b.tint === ENEMY_COLOR) b.tint = SCHEMES[id].main;
      }),
  }));

export const BOSS_MOVES: Record<LevelId, BossMove[]> = {
  intro: pool('intro', [
    ['rings and triples', bossMirror],
    ['spiral', bossAmplify],
    ['fountain', bossBurst],
  ]),
  finance: pool('finance', [
    ['spreadsheet', spreadsheet],
    ['dividends', dividends],
    ['four quarters', fourQuarters],
    ['bid-ask spread', bidAskSpread],
    ['compound interest', compoundInterest],
    ['margin call', marginCall],
  ]),
  sustainability: pool('sustainability', [['carbon cycle', carbonCycle], ['rising tide', risingTide], ['return to sender', returnToSender]]),
  legal: pool('legal', [['fine print', finePrint], ['cross-examination', crossExamination], ['closing argument', closingArgument]]),
  hr: pool('hr', [['wellness walk', wellnessWalk], ['bonding session', bondingSession], ['mood swings', moodSwings]]),
  comms: pool('comms', [
    ['press release', (a) => pressRelease(a, 190, 40)],
    ['going viral', (a) => goingViral(a, 200, 40)],
    ['launch party', (a) => launchParty(a, 120, 30)],
  ]),
  facilities: pool('facilities', [
    ['nuts and bolts', nutsAndBolts],
    ['sprinkler test', (a) => sprinklerTest(a, 330, 40)],
    ['lockdown', lockdown],
  ]),
  audit: pool('audit', [
    ['follow-ups', followUps],
    ['random sampling', (a) => randomSampling(a, 190, 40)],
    ['full audit', (a) => fullAudit(a, 140, 40)],
  ]),
  boss: pool('boss', [['open door', openDoor], ['bottom up', bottomUp], ['cross-functional', crossFunctional]]),
};

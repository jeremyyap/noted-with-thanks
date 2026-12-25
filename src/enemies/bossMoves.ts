import type { Bullet } from '../bullets/bullet';
import type { ChildStyle, EmitterSpec } from '../bullets/emitter';
import { fireLaser, LASER_FADE, LASER_RADIUS, movingLaser, placeLaser, SHORT_WARNING, warningPatch } from '../bullets/laser';
import { Script, type ScriptGen } from '../core/script';
import { ENEMY_PACE, H, W } from '../config';
import type { LevelId } from '../run/run';
import type { Arena } from '../stage/arena';
import { SCHEMES } from './bossColours';
import { crossfire, risers, wall } from './bossPatterns';
import { ease, type Enemy, type Path } from './enemy';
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
  RING_CLEARANCE,
  tideRing,
} from './squadPatterns';
import { angleTo, bossAmplify, bossBurst, bossMirror, ENEMY_COLOR, fan, fire, ring, type ShotStyle, type Spot } from './patterns';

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
 * A move has five levels: an easy pattern, a medium one, the medium one with a small twist, a
 * hard one, and the hard one with a small twist. Only Finance's, and Sustainability's Carbon
 * Footprint, Biophilic Design, Greenwashing and Circularity, have them so far: the others play the
 * same at every level.
 */

type Pattern = (e: Enemy) => ScriptGen;

export interface BossMove {
  name: string;
  /** `level` is from 1 to MAX_LEVEL. */
  pattern: (a: Arena, level?: number) => Pattern;
  /** Where the boss is during it, if it doesn't just sway from side to side as usual. */
  path?: (a: Arena, level?: number) => Path;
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

// ------------------------------------------------------------------ Finance: money; and Leverage: small things that get out of hand

/** Between two bullets of a column, and between two columns. Every other column is half of it further out, so no gap runs straight through. */
const MARKET_GAP = 40;
/** How far the price can climb from its lowest. */
const PRICE_RANGE = 200;
/** How near the margin's lower edge comes to the bottom of the screen. */
const MARGIN_FLOOR = 10;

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
    const gap = 156;
    let x = a.player.x;
    yield 120;
    for (;;) {
      // Far enough that you mostly have to move, on whichever side has room.
      const shift = a.rng.range(70, 130);
      const left = x - shift < 70 || (x + shift <= W - 70 && a.rng.next() < 0.5);
      x = Math.max(70, Math.min(W - 70, left ? x + shift : x - shift));
      const to = { x, y: Math.max(a.player.y, 280) };
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      const edge = (gap / 2 + BIG) / distance(to, from);
      for (const side of [-1, 1]) {
        for (let t = ang + side * edge; Math.abs(t - DOWN) < WALL_REACH; t += side * WALL_STEP) fire(a, from.x, from.y, t, 1.53, { ...COIN, radius: BIG });
      }
      yield level >= 5 ? 140 : 160;
    }
  };

/**
 * A market with no room but the margin: green above, red below, and a way between them that
 * goes up and down like a price as it all comes in from the right. The boss fires coins into
 * it: fans at first, then a spiral, then walls with a gap to get to, and the margin is narrower
 * and moves more. The twist at levels 3 and 5 is that the price sometimes crashes or soars; the
 * margin is a little narrower too, level 3's spiral denser and level
 * 5's walls closer together.
 */
const profitMargin = (a: Arena, level: number): Pattern =>
  together(
    byLevel(level, coinFans, coinSpiral, coinSpiral, coinWalls, coinWalls)(a, level),
    function* () {
      const margin = byLevel(level, 160, 146, 132, 120, 110);
      const every = byLevel(level, 42, 38, 38, 32, 32);
      /** The most the price moves from one column to the next. */
      const swing = byLevel(level, 18, 23, 23, 32, 32);
      // A column is MARKET_GAP behind the one before by the time it comes, however fast bullets fly.
      const speed = MARKET_GAP / (every * ENEMY_PACE);
      const lowest = H - MARGIN_FLOOR - margin / 2;
      const inside = (y: number) => Math.max(lowest - PRICE_RANGE, Math.min(lowest, y));
      let price = inside(a.player.y);
      let target = price;
      let pace = swing;
      yield 30;
      for (let n = 1; ; n++) {
        if (Math.abs(target - price) < 1) {
          const steep = (level === 3 || level >= 5) && a.rng.next() < 0.4;
          const high = price < lowest - PRICE_RANGE / 2;
          target = steep ? (high ? lowest : lowest - PRICE_RANGE) : inside(price + a.rng.range(60, 170) * (a.rng.next() < 0.5 ? -1 : 1));
          pace = steep ? 49 : a.rng.range(swing * 0.4, swing);
        }
        price += Math.max(-pace, Math.min(pace, target - price));
        const x = W + 12;
        const out = margin / 2 + BIG + (n % 2) * (MARKET_GAP / 2);
        for (let y = price - out; y > -BIG; y -= MARKET_GAP) fire(a, x, y, Math.PI, speed, { radius: BIG, look: 'square', tint: finance.third });
        for (let y = price + out; y < H + BIG; y += MARKET_GAP) fire(a, x, y, Math.PI, speed, { radius: BIG, look: 'square' });
        yield every;
      }
    },
  );

/** The height the boss stays at, how long a dash takes and how long it then stops for (ticks), how near the sides it goes, and the shortest dash. */
const DASH_Y = 130;
const DASH_TICKS = 30;
const DASH_REST = 120;
const DASH_EDGE = 80;
const DASH_MIN = 120;

/** Dashes to one side or the other and stops there a while, over and over, somewhere else each time. */
const dashAndStop = (a: Arena): Path => {
  const stops = [W / 2];
  return (t) => {
    const n = Math.floor(t / (DASH_REST + DASH_TICKS));
    while (stops.length < n + 2) {
      const last = stops[stops.length - 1];
      let x = last;
      while (Math.abs(x - last) < DASH_MIN) x = a.rng.range(DASH_EDGE, W - DASH_EDGE);
      stops.push(x);
    }
    const k = Math.max(0, (t % (DASH_REST + DASH_TICKS)) - DASH_REST) / DASH_TICKS;
    return [stops[n] + (stops[n + 1] - stops[n]) * (1 - (1 - k) * (1 - k)), DASH_Y];
  };
};

/** Debts double in size every 2.5 seconds, however fast bullets fly. */
const DEBT_GROWTH = (2 ** (1 / 150) - 1) / ENEMY_PACE;

/**
 * Tiny debts that grow the longer they roll, faster and faster: easy to pass near the top, huge
 * at the bottom. Small change comes out four ways in between. Harder: they roll back in off
 * the sides, once each; then slower in a wider fan, so that they have longer to grow. At levels 3
 * and 5, which are otherwise the ones before them, the small change comes out in full rings.
 */
const compoundInterest = (a: Arena, level: number): Pattern => {
  const change = inTurn({ look: 'coin', tint: finance.second } as const, { look: 'note', tint: finance.third } as const);
  /** At you, but always mostly down, so that no debt rolls about near the top for long. */
  const roll = (e: Spot) => Math.max(DOWN - 0.35, Math.min(DOWN + 0.35, angleTo(a, e)));
  const fullRing = level === 3 || level >= 5;
  return together(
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
      if (fullRing) ring(a, e, 16, 1.9, from, st);
      else for (let i = 0; i < 4; i++) fan(a, e, from + (i / 4) * TAU, 3, 0.5, 1.9, st);
    })(a, byLevel(level, 150, 110, 110, 135, 135), 110),
  );
};

/** From how far round the boss money is clawed back: past the bottom corners of the screen, wherever it is in its circle. */
const CLAW_FROM = 610;
/** The boss's shield, where the money it gets back is gone. */
const CLAW_TO = 46;

/** The boss goes round in a small circle, with this radius and this fast (px, ticks). */
const CIRCLE = 10;
const CIRCLE_PERIOD = 360;
const smallCircle = (): Path => (t) => [W / 2 + CIRCLE * Math.sin((t / CIRCLE_PERIOD) * TAU), 130 - CIRCLE * Math.cos((t / CIRCLE_PERIOD) * TAU)];

/** The boss stays put in the middle of the screen, or at level 1 halfway from there to its usual height. */
const centred = (_: Arena, level = 1): Path => () => [W / 2, level === 1 ? 225 : H / 2];

/** The boss stays put at the top, in the middle. */
const stillAtTop = (): Path => () => [W / 2, 130];

/** A ring of money from off the screen, `n` bullets, that closes in slowly and evenly on where the boss will be when it gets there. */
const claw = (a: Arena, e: Enemy, n: number, speed: number, from: number, st: (i: number) => ShotStyle): void => {
  const life = (CLAW_FROM - CLAW_TO) / speed;
  const [x, y] = e.ahead((life / a.pool.enemyPace) * e.pace);
  for (let i = 0; i < n; i++) {
    const ang = from + (i / n) * TAU;
    const b = fire(a, x + Math.cos(ang) * CLAW_FROM, y + Math.sin(ang) * CLAW_FROM, ang + Math.PI, speed, { radius: BIG, motion: 'return', maxSpeed: speed, life, ...st(i) });
    if (!b) continue;
    b.returning = true;
    b.anchorX = x;
    b.anchorY = y;
  }
};

/** Clawback Provision's giant bullets (px). */
const GIANT = 40;

/**
 * What was paid out is taken back: money comes in from off the screen on every side, the bottom
 * too, and closes in on the boss, tighter and tighter. In rings at first; then in arms that wind
 * in, so that you have to slip through them; then in arms that wind both ways and cross. Each
 * ring shuts to the size of the boss just where it is by then in its circle. From level 2 the
 * boss fires fans of red at you too, and the twist at levels 3 and 5 is that they are giant.
 */
const clawbackProvision = (a: Arena, level: number): Pattern => {
  const money = [{ look: 'coin', tint: finance.second }, { look: 'note', tint: finance.third }, { look: 'square' }] as const;
  const collect: Pattern = function* (e) {
    const from = a.rng.range(0, TAU);
    const turn = a.rng.next() < 0.5 ? -1 : 1;
    yield 20;
    for (let n = 0; ; n++) {
      if (level === 1) {
        // Turned a little each time, so that no way in stays clear.
        claw(a, e, 20, 1.04, from + turn * n * (TAU / 20) * 0.38, () => money[n % 3]);
        yield 120;
      } else if (level <= 3) {
        claw(a, e, 18, 1.12, from + turn * n * (TAU / 18 / 3.4), (i) => money[i % 2]);
        yield 62;
      } else {
        claw(a, e, 12, 1.2, from + n * (TAU / 12 / 4.4), () => money[0]);
        claw(a, e, 12, 1.2, from - (n + 0.5) * (TAU / 12 / 4.4), () => money[1]);
        yield 60;
      }
    }
  };
  if (level === 1) return collect;
  const twist = level === 3 || level >= 5;
  const demand = twist
    ? repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.9, 2.6, { radius: GIANT }))(a, 140, 200)
    : repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.5, 3.1, { radius: PART }))(a, 110, 200);
  return together(collect, demand);
};

/** A square of moving lasers, `half` px from its middle to each side, turned by `angle`. A bomb or a wipe can take any of them away. */
const laserSquare = (a: Arena, tint: number, lit: boolean) => {
  const sides = [0, 1, 2, 3].map(() => ({ b: movingLaser(a.pool, tint, lit), length: 1 }));
  // One that has gone may be some other bullet by now, which won't have this very length.
  const left = () => sides.filter((s) => s.b?.alive && s.b.length === s.length);
  return {
    place(x: number, y: number, half: number, angle = 0) {
      const [c, s] = [Math.cos(angle) * half, Math.sin(angle) * half];
      const corners = [[x - c + s, y - s - c], [x + c + s, y + s - c], [x + c - s, y + s + c], [x - c - s, y - s + c]];
      for (const s of left()) {
        const i = sides.indexOf(s);
        const [from, to] = [corners[i], corners[(i + 1) % 4]];
        placeLaser(s.b!, from[0], from[1], to[0], to[1]);
        s.length = s.b!.length;
      }
    },
    remove(ticks: number) {
      for (const s of left()) s.b!.life = ticks;
    },
  };
};

/** How near the sides, the bottom and the boss a containment square comes (px). */
const SQUARE_EDGE = 14;
const SQUARE_TOP = 215;

/** The boss goes over to above each square as its outline shows, in this many ticks. */
const FOLLOW_TICKS = 60;
const aboveSquares = (): Path => (_, e) => {
  if (!e?.sent) return [W / 2, 130];
  const { from, to, at } = e.sent;
  return [from + (to - from) * ease(Math.min(1, (e.t - at) / FOLLOW_TICKS)), 130];
};

/** How long a square is red before the burst, how long after that its lasers set off, and how long they stay shut (ticks). */
const SQUARE_WARNING = 30;
const SQUARE_DELAY = 45;
const SQUARE_SHUT = 8;
/** At levels 3 and 5, how long before a square shuts the next one starts (ticks): long enough to see both squares of lasers at once. */
const SQUARE_OVERLAP = 135;
/** And how far apart the two are at least (px). */
const SQUARE_GAP = 60;

/**
 * A red patch warns you off where costs will be contained. A moment later its outline shows, and
 * coins burst out of its middle in rings of different speeds, with rings of notes that spiral out
 * both ways. Then a huge square of lasers closes in from off the screen, turning as it comes, until
 * it shuts on the outline and vanishes, so you have to get in there first, through what comes out.
 * The outline is smaller at every level. Harder: more rings, and lasers that close in sooner. The
 * twist at levels 3 and 5 is that the next square starts before the last has shut.
 */
const costContainment = (a: Arena, level: number): Pattern => {
  const half = byLevel(level, 80, 74, 68, 62, 56);
  /** Coins and notes come in rings: how many in each, and the speeds the rings slow down to. */
  const coins = 5;
  const coinDrifts = level === 1 ? [0.8, 1.5] : level <= 3 ? [0.7, 1.15, 1.7] : [0.45, 0.7, 1.15, 1.7];
  const notes = 7;
  const noteDrifts = level === 1 ? [1.1] : level <= 3 ? [0.9, 1.4] : [0.6, 0.9, 1.4];
  const closing = byLevel(level, 330, 310, 310, 300, 300);
  const minX = SQUARE_EDGE + half;
  const minY = SQUARE_TOP + half;
  const [maxX, maxY] = [W - minX, H - SQUARE_EDGE - half];
  const overlap = level === 3 || level >= 5;
  const apart = (p: Spot, q: Spot) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
  let last: Spot | null = null;
  const shut = half + LASER_RADIUS;
  /** How far the lasers still have to go, and turn, after `t` ticks: twice as fast at first as on average, down to three quarters as they shut. */
  const left = (t: number) => {
    const u = 1 - t / closing;
    return 0.75 * u + 0.25 * u ** 5;
  };
  /** How far they are from the middle of a square at `p` by then: all off the screen at first, however they are turned, and in the end just round the outline. */
  const size = (p: Spot, t: number) => shut + (Math.hypot(Math.max(p.x, W - p.x), Math.max(p.y, H - p.y)) + 20 - shut) * left(t);
  /** How long a square's lasers have been closing in by the time the last one's are gone. */
  const meanwhile = SQUARE_OVERLAP + SQUARE_SHUT - SQUARE_WARNING - SQUARE_DELAY;
  const square: Pattern = function* (e) {
    // Not round you, or the burst would start on top of you; nor near one that is still there, and leaving room for the one after.
    const clear = (p: Spot) => {
      const you = apart(p, a.player) - half - 80;
      if (!overlap) return you;
      const room = Math.max(p.x - minX, maxX - p.x, p.y - minY, maxY - p.y);
      if (!last) return Math.min(you, room - 2 * half - SQUARE_GAP);
      // Its lasers must not reach into the last square while you can't get out of there.
      const inside = size(p, meanwhile) - Math.hypot(Math.abs(p.x - last.x) + half, Math.abs(p.y - last.y) + half) - 20;
      return Math.min(you, room - 2 * half - SQUARE_GAP, apart(p, last) - 2 * half - SQUARE_GAP, inside);
    };
    let at = { x: 0, y: 0 };
    for (let i = 0, best = -Infinity; i < 100 && best < 0; i++) {
      const p = { x: a.rng.range(minX, maxX), y: a.rng.range(minY, maxY) };
      if (clear(p) > best) [at, best] = [p, clear(p)];
    }
    last = at;
    // Red until the burst, as that is no place to be yet.
    warningPatch(a.pool, at.x, at.y, half, finance.main, Math.round(SQUARE_WARNING / e.pace) + 1);
    yield SQUARE_WARNING;
    const outline = laserSquare(a, finance.third, false);
    outline.place(at.x, at.y, half);
    e.sent = { from: e.x, to: at.x, at: e.t };
    const way = a.rng.next() < 0.5 ? -1 : 1;
    const from = a.rng.range(0, TAU);
    // All at once, fast, then slowing to a drift. The slowest coins are still out of the square well before it shuts.
    coinDrifts.forEach((drift, i) => {
      // Each ring in the gaps of the others.
      const turned = from + (i / coinDrifts.length / coins) * TAU;
      ring(a, at, coins, drift * 3, turned, { radius: BIG, motion: 'brake', accel: 0.0125, maxSpeed: drift, look: 'coin', tint: finance.second });
    });
    // Every other ring of notes winds the other way.
    noteDrifts.forEach((drift, i) => {
      const turned = from + (i / noteDrifts.length / notes) * TAU;
      ring(a, at, notes, drift * 3, turned, { radius: BIG, motion: 'swirl', accel: 0.0125, maxSpeed: drift, amp: i % 2 ? -way * 0.7 : way * 0.7, look: 'longNote', tint: finance.third });
    });
    yield SQUARE_DELAY;
    const lasers = laserSquare(a, finance.main, true);
    // Sooner, if the boss acts faster.
    for (let t = 0; t < closing; t += e.pace) {
      lasers.place(at.x, at.y, size(at, t), way * Math.PI * left(t));
      yield 1;
    }
    lasers.place(at.x, at.y, shut);
    outline.remove(1);
    yield SQUARE_SHUT;
    lasers.remove(LASER_FADE);
    yield LASER_FADE + 10;
  };
  const lasts = SQUARE_WARNING + SQUARE_DELAY + closing + SQUARE_SHUT + LASER_FADE + 10;
  // One after another, or two in turn, so that each starts before the last has shut.
  const every = overlap ? SQUARE_WARNING + SQUARE_DELAY + closing - SQUARE_OVERLAP : lasts;
  const inTurns = (first: number, rest: number): Pattern =>
    function* (e) {
      yield first;
      for (;;) {
        yield* square(e);
        if (rest) yield rest;
      }
    };
  return !overlap ? inTurns(60, 0) : together(inTurns(60, 2 * every - lasts), inTurns(60 + every, 2 * every - lasts));
};

// ------------------------------------------------------------------ Sustainability: bullets that go back where they came from, and what you leave behind you

/** Until an emission can hurt you it glows red, to warn you. */
const EMISSION_WARNING = { tint: 0xff2020, reach: 4 };

/**
 * Your own emissions: every so often one appears right where you are, faint at first, then as deadly
 * as any bullet after `forms` ticks, so you can't stay put. After `stay` more ticks it drifts away, whole or in `pieces`.
 */
const emissions = (a: Arena, every: number, forms: number, stay: number, pieces: number): Pattern =>
  repeat(() => {
    const drift = { motion: 'accel', accel: 0.012, maxSpeed: 1.2 } as const;
    const lasts = forms + stay;
    const b = fire(a, a.player.x, a.player.y, a.rng.range(0, TAU), 0.2, {
      ...drift,
      radius: 11,
      look: 'plain',
      tint: sustainability.third,
      warning: EMISSION_WARNING,
      hold: lasts,
      ...(pieces > 1 && { hold: lasts * 2, emit: { shape: 'forward', count: pieces, spread: (TAU * (pieces - 1)) / pieces, every: lasts, times: 1, popAfter: true, child: { ...drift, speed: 0.4, radius: 6.5 } } }),
    });
    if (b) b.arming = Math.round(forms / a.pool.enemyPace);
  })(a, every, 60);

/** 100 px a second, at the usual pace. */
const DROP_SPEED = 2.083;

/**
 * You leave a trail of emissions behind you wherever you go, while the boss sends drops of
 * water at you, and rings of leaves that spiral out, one ring clockwise and the next the other way. Go
 * round in a small circle and you shut yourself in. From level 2 they come faster
 * and stay longer, and there is more to dodge. At levels 4 and 5 they burst too. The twist at
 * levels 3 and 5: each drop splits into a fan of smaller ones on its way.
 */
const carbonFootprint = (a: Arena, level: number): Pattern => {
  const easy = level === 1;
  const aside = inTurn(0, 0.13);
  const way = inTurn(0.8, -0.8);
  const drop = { radius: 20, tint: sustainability.second, look: 'drop' } as const;
  const twist = level === 3 || level >= 5;
  // About halfway to the bottom of the screen.
  const splits: EmitterSpec = { shape: 'forward', count: 3, spread: 0.7, every: 96, times: 1, popAfter: true, child: { ...drop, radius: 10, speed: 0.8 * DROP_SPEED } };
  return together(
    emissions(a, easy ? 60 : 45, easy ? 96 : 60, easy ? 110 : 140, level >= 4 ? 4 : 1),
    repeat((_, e) => fan(a, e, angleTo(a, e), easy ? 1 : 3, 0.9, DROP_SPEED, { ...drop, ...(twist && { emit: splits }) }))(a, easy ? 90 : 120, 40),
    repeat((_, e) => ring(a, e, easy ? 12 : 16, 1.5, angleTo(a, e) + aside(), { radius: BIG, look: 'leaf', motion: 'swirl', maxSpeed: 1.5, amp: way() }))(a, easy ? 150 : 115, 85),
  );
};

/** How long a drop flies before it bursts, and then its pieces before they turn into leaves (ticks), and the share of its speed each loses in one. */
const DROP_TICKS = 85;
const DROP_BRAKE = 0.03;
const PIECE_TICKS = 93;
const PIECE_BRAKE = 0.0194;
/** Where lasers to and from the boss end: at its shield plus their own width (px from its middle). */
const BOSS_EDGE = 54;
/** How far from you they may aim (px). */
const LEAF_NEAR = 80;
/** The speed with which it goes this far (px) in so long. */
const thrown = (far: number, ticks: number, brake: number) => (far * brake) / (1 - Math.exp(-brake * ticks));

/**
 * Biophilic design brings water, plants and daylight into the office. Water: big drops are thrown
 * out one by one, stop, and split into rings of smaller bullets. Plants: those stop as well, turn
 * into leaves, and each flies in a straight line at a spot near where you are just then (those
 * already off the screen are gone). Sunlight: at the edge of the screen a leaf becomes a laser back
 * to the boss. At level 1 drops only go down, into leaves that fly straight on out, one of each ring
 * at you. Harder: more drops, in more pieces. The twist at levels 3 and 5: the boss shines too,
 * six lasers all round, turned at random each time.
 */
const biophilicDesign = (a: Arena, level: number): Pattern => {
  const spot = () => {
    const [ang, far] = [a.rng.range(0, TAU), LEAF_NEAR * Math.sqrt(a.rng.next())];
    return { x: Math.cos(ang) * far, y: Math.sin(ang) * far };
  };
  const leaf: ChildStyle = { speed: byLevel(level, 2.6, 2.6, 2.6, 2.86, 2.86), radius: 9, tint: sustainability.main, look: 'leaf', beam: { tint: sustainability.third, short: BOSS_EDGE } };
  const piece: ChildStyle = {
    motion: 'brake',
    accel: PIECE_BRAKE,
    speed: thrown(180, PIECE_TICKS, PIECE_BRAKE),
    radius: 9,
    tint: sustainability.main,
    look: 'plain',
    emit: { shape: 'aimed', beside: spot, count: 1, every: PIECE_TICKS, times: 1, popAfter: true, child: leaf },
  };
  const pieces = byLevel(level, 3, 3, 3, 4, 4);
  const throwOut = repeat((_, e) =>
    void fire(a, e.x, e.y, level === 1 ? DOWN + a.rng.range(-1, 1) : a.rng.range(0, TAU), thrown(byLevel(level, 170, 136, 136, 136, 136), DROP_TICKS, DROP_BRAKE), {
      motion: 'brake',
      accel: DROP_BRAKE,
      radius: 20,
      tint: sustainability.second,
      look: 'drop',
      emit: { shape: level === 1 ? 'aimed' : 'forward', count: pieces, spread: (TAU * (pieces - 1)) / pieces, every: DROP_TICKS, times: 1, popAfter: true, child: level === 1 ? leaf : piece },
    }),
    // Not before the boss is in its place, as the lasers go there.
  )(a, byLevel(level, 60, 60, 60, 50, 50), 130);
  if (level !== 3 && level < 5) return throwOut;
  return together(throwOut, repeat((_, e) => {
    const from = a.rng.range(0, TAU);
    for (let i = 0; i < 6; i++) {
      const ang = from + (i / 6) * TAU;
      fireLaser(a.pool, e.x + Math.cos(ang) * BOSS_EDGE, e.y + Math.sin(ang) * BOSS_EDGE, ang, sustainability.third, SHORT_WARNING + LASER_FADE);
    }
  })(a, 240, 400));
};

/**
 * Hoses all round the boss, with you in the cone between two of them: how many, how fast they spray, and
 * how often (ticks: too close together to get through).
 */
const HOSES = [8, 10, 10, 10, 10] as const;
const HOSE_SPEED = 4.8;
const HOSE_EVERY = 6;
/** How far your cone swings from straight down (radians), and how long that takes there and back (ticks). */
const HOSE_REACH = 0.45;
const HOSE_PERIOD = 540;
/** The most the wheel of hoses turns in a tick (radians): slow enough to keep up with. */
const HOSE_TURN = 0.007;

/**
 * At levels 4 and 5, each time your cone has swung to one side, the hoses spin round fast one way, and
 * back the other: how many times round each way, and how long that takes (ticks).
 */
const SPIN_TURNS = 2;
const SPIN_TICKS = 80;

/**
 * Rings of dirt: how often they come (ticks), of how many, how far out they stop, from and to (px), and
 * the share of their speed they lose in a tick.
 */
const DIRT_EVERY = 270;
const DIRT_RING = 16;
const DIRT_RING_STOPS = [220, 380] as const;
const DIRT_BRAKE = 0.02;
/**
 * The ring that leaves the screen: it sets off faster than the others, so that it leads, and loses this
 * share of its speed in a tick, down to about a third at the bottom of the screen.
 */
const DIRT_FLIES = 8;
const DIRT_SLOWS = 0.0108;
/** The spray doesn't stick until they have nearly stopped (ticks), so that you see the rings first. */
const DIRT_SETTLES = 110;
/** Dirt that no paint has reached goes by itself after this long, and what has been painted explodes after this long (ticks). */
const DIRT_LASTS = 900;
const PAINT_FUSE = 60;

/**
 * The boss shoots out golden dirt, in rings, that slows down and stops, and hoses spray green all
 * round. Whichever two you are between, they turn until you are under the boss, and swing from side to
 * side. Whatever dirt the spray touches turns green and swells, and a moment later it bursts into small
 * blue drops.
 */
const greenwashing = (a: Arena, level: number): Pattern =>
  function* (e) {
    const { main, second, third } = sustainability;
    const swing = a.rng.next() < 0.5 ? -1 : 1;
    const gap = TAU / byLevel(level, ...HOSES);
    /** How long your cone has been swinging (ticks). */
    let swung = 0;
    /** How long ago the hoses last began to spin (ticks). */
    let spun = Infinity;
    /** The dirt on the screen, and when it bursts, once it has been painted. */
    let dirt: { b: Bullet; bursts: number }[] = [];
    /** One bullet of dirt, which stops this far out. */
    const shoot = (ang: number, far: number) => {
      const b = fire(a, e.x, e.y, ang, far * DIRT_BRAKE, { motion: 'brake', accel: DIRT_BRAKE, radius: BIG, look: 'plain', tint: third, life: DIRT_LASTS });
      if (!b) return;
      // A slot used before: that dirt is gone.
      dirt = dirt.filter((d) => d.b !== b);
      dirt.push({ b, bursts: Infinity });
    };
    /** One that leaves the screen. */
    const fly = (ang: number) => {
      const b = fire(a, e.x, e.y, ang, DIRT_FLIES, { motion: 'brake', accel: DIRT_SLOWS, radius: BIG, look: 'plain', tint: third });
      dirt = dirt.filter((d) => d.b !== b);
    };
    /** How far round from straight down the middle of your cone was, every tick since the hoses started. */
    let wheel = [0];
    /** The hoses' spray: the drops that dirt bursts into are blue, and don't paint. */
    const drops = () => a.pool.active.slice(0, a.pool.count).filter((b) => b.faction === 'enemy' && b.look === 'drop' && b.tint === main);
    yield 120;
    // Ticks of the boss's own time: on a secret seed it is faster, and now and then has two in one.
    for (let t = 0, due = 1; ; t++, due--) {
      for (; due < 0.999; due += e.pace) yield 1;
      if (t % DIRT_EVERY === 0) {
        const [turned, far] = [a.rng.range(0, TAU), a.rng.range(...DIRT_RING_STOPS)];
        for (let n = 0; n < DIRT_RING; n++) {
          shoot(turned + (n / DIRT_RING) * TAU, far);
          // From level 2 a second ring stops halfway there, in the gaps of the first.
          if (level > 1) shoot(turned + ((n + 0.5) / DIRT_RING) * TAU, far / 2);
          // At levels 3 and 5 a third leaves the screen, through the gaps of the first. No spray sticks to it.
          if (level === 3 || level === 5) fly(turned + ((n + 0.5) / DIRT_RING) * TAU);
        }
      }
      // How far round from straight down you are.
      const you = Math.atan2(e.x - a.player.x, a.player.y - e.y);
      // They have just started, or a bomb or a lost life has cleared the screen: either side of you.
      if ((wheel.length - 1) % HOSE_EVERY === 0 && !drops().length) wheel = [you];
      if (wheel.length === 1) [swung, spun] = [0, Infinity];
      const now = wheel.length - 1;
      // The drops level with you were sprayed a while ago. If you are between two other hoses than
      // before, those are the two that matter from now on: all the cones are the same.
      const ago = (distance(e, a.player) / (HOSE_SPEED * a.pool.enemyPace)) * e.pace;
      const moved = Math.round((you - wheel[Math.max(0, now - Math.round(ago))]) / gap) * gap;
      if (moved) wheel = wheel.map((w) => w + moved);
      const at = wheel[now];
      // Each way it gets faster and then slower again.
      const part = (spun % SPIN_TICKS) / SPIN_TICKS;
      const spin = spun < 2 * SPIN_TICKS ? (spun < SPIN_TICKS ? 1 : -1) * SPIN_TURNS * TAU * part * part * (3 - 2 * part) : 0;
      if (now % HOSE_EVERY === 0) {
        for (let i = 0; i < byLevel(level, ...HOSES); i++) fire(a, e.x, e.y, DOWN + at + spin + (i + 0.5) * gap, HOSE_SPEED, { radius: 8, look: 'drop', tint: main });
      }
      // It turns until your cone is under the boss, and swings from side to side there.
      // It waits while they spin.
      let to = at;
      if (spun < 2 * SPIN_TICKS) spun++;
      else {
        swung++;
        to = swing * HOSE_REACH * Math.sin((swung / HOSE_PERIOD) * TAU);
        if (level >= 4 && swung % (HOSE_PERIOD / 2) === HOSE_PERIOD / 4) spun = 0;
      }
      wheel.push(at + Math.max(-HOSE_TURN, Math.min(HOSE_TURN, to - at)));
      const spray = drops();
      dirt = dirt.filter((d) => {
        const { b } = d;
        // Gone, or swept away and its slot used for something else.
        if (!b.alive || b.motion !== 'brake') return false;
        if (d.bursts === Infinity && b.age > DIRT_SETTLES && spray.some((s) => Math.hypot(s.x - b.x, s.y - b.y) < s.radius + b.radius)) {
          d.bursts = t + PAINT_FUSE;
          b.tint = main;
          b.life = 0;
          b.grow = 0.007;
          b.maxRadius = 1.5 * BIG;
        }
        if (t < d.bursts) return true;
        ring(a, b, 4, 1.7, a.rng.range(0, TAU), { radius: 6.5, look: 'drop', tint: second });
        a.pool.release(b);
        return false;
      });
    }
  };

/** How far rings swell, to the bottom corners, and how long they are away: 15 seconds (ticks, at the pace bullets fly). */
const SWELL_REACH = 540;
const SWELL_TICKS = 900 * ENEMY_PACE;

/** How often the boss sends out its ring; one from the left or the right comes in between, each half as often (ticks). */
const SWELL_EVERY = [450, 225, 225, 150, 150] as const;
/** How many in a ring. */
const SWELL_COUNT = [20, 20, 20, 16, 16] as const;
/** At levels 3 and 5 an extra large leaf sets off with each of the boss's rings, straight at you, and leaves the screen: its radius and speed. */
const SWELL_GIANT = 24;
const SWELL_GIANT_SPEED = 3;

/** How far to either side of the middle the boss goes (px), and how long it stops there for: its ring sets off halfway through (ticks). */
const SWELL_ASIDE = 110;
const SWELL_STOP = 60;
/** How long it takes to get to its first stop (ticks). */
const SWELL_START = 110;

/** How long the boss takes to get there: from one side to the other, all the time between two stops. */
const crossing = (level: number, from: number, to: number) => (Math.abs(to - from) < 2 * SWELL_ASIDE - 1 ? SWELL_START : byLevel(level, ...SWELL_EVERY) - SWELL_STOP);

/** Goes over to where its attack sends it, gently, and stops. */
const sideToSide = (_: Arena, level = 1): Path => (_t, e) => {
  if (!e?.sent) return [W / 2, 130];
  const { from, to, at } = e.sent;
  const k = Math.min(1, (e.t - at) / crossing(level, from, to));
  return [from + ((to - from) * (1 - Math.cos(k * Math.PI))) / 2, 130];
};

/** Rings that swell and shrink back, in turn: from the boss, at one side and then the other, and from either edge in between. */
const circularity = (a: Arena, level: number): Pattern =>
  dressed(a, function* (e) {
    const every = byLevel(level, ...SWELL_EVERY);
    const half = Math.floor(every / 2);
    const n = byLevel(level, ...SWELL_COUNT);
    let to = a.rng.next() < 0.5 ? W / 2 - SWELL_ASIDE : W / 2 + SWELL_ASIDE;
    e.sent = { from: e.x, to, at: e.t };
    // Once it has come in from the top, too.
    yield SWELL_START + SWELL_STOP / 2;
    for (let x = 0; ; x = W - x) {
      tideRing(a, e, SWELL_REACH, SWELL_TICKS, n);
      if ((level === 3 || level === 5) && distance(e, a.player) > RING_CLEARANCE) fire(a, e.x, e.y, angleTo(a, e), SWELL_GIANT_SPEED, { radius: SWELL_GIANT });
      yield SWELL_STOP / 2;
      to = W - to;
      e.sent = { from: e.x, to, at: e.t };
      yield half - SWELL_STOP / 2;
      tideRing(a, { x, y: H * 0.35 }, SWELL_REACH, SWELL_TICKS, n);
      yield every - half;
    }
  }, (b) => {
    // The boss's rings are leaves; water comes from the left, and suns from the right.
    const [left, right] = [b.x <= 0, b.x >= W];
    b.look = left ? 'drop' : right ? 'sun' : 'leaf';
    if (left || right) b.tint = left ? sustainability.second : sustainability.third;
  });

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

/** How far folders fly before they open (px), how long that takes, and how long red pages take to open too (ticks). */
const FOLDER_REACH = 260;
const FOLDER_TICKS = 100;
const PAGE_TICKS = 90;

/** The other side buries you in paper: folders fly at you, stop, and open into three slow pages, as many as Granularity sends back. The pages of every other folder, the red ones, open into three more each. */
const documentDiscovery = (a: Arena): Pattern => {
  const three = { shape: 'forward', count: 3, spread: (TAU * 2) / 3, times: 1, popAfter: true } as const;
  const page = { radius: 11, look: 'slip' } as const;
  const once: EmitterSpec = { ...three, every: FOLDER_TICKS, child: { ...page, speed: 1.2, tint: legal.second } };
  const twice: EmitterSpec = {
    ...three,
    every: FOLDER_TICKS,
    child: { ...page, speed: 1.2, tint: legal.third, emit: { ...three, every: PAGE_TICKS, child: { radius: SMALL, look: 'square', speed: 1, tint: legal.main } } },
  };
  const folder = inTurn({ tint: legal.main, emit: once }, { tint: legal.third, emit: twice });
  return repeat((_, e) =>
    void fire(a, e.x, e.y, angleTo(a, e) + a.rng.range(-0.45, 0.45), thrown(FOLDER_REACH, FOLDER_TICKS, DROP_BRAKE), { motion: 'brake', accel: DROP_BRAKE, radius: 22, look: 'square', ...folder() }),
  )(a, 54, 50);
};

/** Marks a bullet that its pattern goes on moving, and tells whether it is still that one: once it is gone, its slot may be some other bullet's. */
const keep = (b: Bullet | null) => {
  // Only sine and tide bullets use it themselves.
  const id = b ? (b.phase = ++kept) : 0;
  return { b: b!, there: () => !!b?.alive && b.phase === id };
};
let kept = 0;

/** Half the width of a hole of the grid (px). */
const HOLES = [144, 96, 96, 96, 96] as const;
/** How much higher it is than with a hole in the middle at 3/8 of the screen's height (px). */
const GRID_RAISED = [0, 60, 60, 60, 60] as const;
/** How long the boss stays in the middle of a square, and how long it takes to get to the next (ticks). */
const SQUARE_STAY = 144;
const SQUARE_GLIDE = 72;
/** How often it fires at level 1 (ticks): as it stops and as it leaves, then in the middle of its next stop, and so on, so never on its way. */
const SQUARE_FIRES = 144;

/** The boss stops in one square of the grid after another: the one in the middle, or one of the two above it, so that you have to cross the lasers to stay under it. */
const squareToSquare = (a: Arena, level = 1): Path => {
  const hole = byLevel(level, ...HOLES);
  const middle = H * 0.375 - byLevel(level, ...GRID_RAISED);
  // How many squares to the right of the middle one: -1, 0 or 1.
  const stops = [0];
  return (t, e) => {
    // Its attack keeps time with it.
    if (e) e.sent = { from: e.x, to: e.x, at: e.t - t };
    const n = Math.floor(t / (SQUARE_STAY + SQUARE_GLIDE));
    while (stops.length < n + 2) stops.push(stops[stops.length - 1] ? 0 : a.rng.next() < 0.5 ? -1 : 1);
    const k = Math.max(0, (t % (SQUARE_STAY + SQUARE_GLIDE)) - SQUARE_STAY) / SQUARE_GLIDE;
    const at = (stop: number) => [W / 2 + stop * hole, middle - Math.abs(stop) * hole];
    const [from, to] = [at(stops[n]), at(stops[n + 1])];
    const glide = (1 - Math.cos(k * Math.PI)) / 2;
    return [from[0] + (to[0] - from[0]) * glide, from[1] + (to[1] - from[1]) * glide];
  };
};

/** The lasers that fly along its lines: how long they are, how far apart (from and to), and how fast (px, ticks). */
const GRID_LASER = [160, 200] as const;
const LOOPHOLE = [90, 130] as const;
const GRID_SPEED = 1.6;

/** How long the first ones, which are all over the screen at once, show as thin lines before they are lit, and all of them after a bomb or a lost life (ticks). */
const GRID_WARNING = 90;

/**
 * A grid of diagonals covers the screen. Lasers fly slowly along every one, one after another, down one and
 * up the next, so that you can only get from one hole of the grid to the next through the gaps between them.
 * The boss fires into it: rings of blue, and red at you, so that you can't stay in one. At level 1
 * the holes are bigger, and the rings are blue and red in turn, with nothing aimed at you.
 */
const loopholes = (a: Arena, level: number): Pattern => {
  const blue = { look: 'diamond', tint: legal.second } as const;
  const red = { look: 'diamond', tint: legal.third } as const;
  const style = level === 1 ? inTurn(blue, red) : () => blue;
  const rings = (e: Spot) => ring(a, e, 12, 1.4, a.rng.range(0, TAU), { radius: BIG, ...style() });
  /** Fires in step with the boss's stops. */
  const inStep: Pattern = function* (e) {
    for (let due = 0; ; yield 1) {
      const t = e.t - (e.sent?.at ?? 0);
      // Not before it is in its place.
      if (t <= 0 || t < due) continue;
      due += SQUARE_FIRES;
      rings(e);
    }
  };
  return together(
    function* (e) {
      yield 30;
      const hole = byLevel(level, ...HOLES);
      const first = hole + byLevel(level, ...GRID_RAISED);
      /** Lines from (x, y), across `far` px and down as much, or up if `down` is -1. The next laser sets off along it when it is due. */
      const lines: { x: number; y: number; way: number; down: number; far: number; due: number }[] = [];
      /** Sends one along, its front end this far on its way, and returns how much further back the next one's is. */
      const send = ({ x, y, way, down }: (typeof lines)[number], along: number, warning = 0) => {
        const long = a.rng.range(...GRID_LASER);
        const b = movingLaser(a.pool, legal.main, true);
        if (b) {
          const v = (GRID_SPEED * a.pool.enemyPace) / Math.SQRT2;
          const d = along / Math.SQRT2;
          [b.x, b.y, b.vx, b.vy, b.length, b.arming] = [x + way * d, y + down * d, way * v, down * v, long, Math.round(warning / a.pool.laserPace)];
          // The grid is still there after a bomb.
          b.relights = Math.round(GRID_WARNING / a.pool.laserPace);
        }
        return long + a.rng.range(...LOOPHOLE);
      };
      const speed = GRID_SPEED * ENEMY_PACE;
      for (const side of [1, -1]) {
        let down = a.rng.next() < 0.5 ? 1 : -1;
        // Half of them start at the top or the left, and the others at the top or the right.
        for (let from = first - 2 * hole * Math.floor((H + first) / hole / 2); from < W; from += 2 * hole) {
          const [x, y] = from < 0 ? [-10, -from - 10] : [from - 10, -10];
          const far = Math.min(W + 10 - x, H + 10 - y);
          // Every other one goes the other way, from its far end.
          const start = down > 0 ? x : x + far;
          const l = { x: side > 0 ? start : W - start, y: down > 0 ? y : y + far, way: side * down, down, far, due: 0 };
          let along = far * Math.SQRT2 + a.rng.range(0, GRID_LASER[1]);
          while (along > 0) along -= send(l, along, GRID_WARNING);
          l.due = -along / speed;
          lines.push(l);
          down = -down;
        }
      }
      for (let t = 0; ; t += e.pace) {
        for (const l of lines) if (t >= l.due) l.due += send(l, 0) / speed;
        yield 1;
      }
    },
    ...(level === 1 ? [inStep] : [repeat((_, e) => rings(e))(a, 130, 120), repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.32, 2.2, { radius: PART, ...red }))(a, 120, 180)]),
  );
};

/** How long the laser between two that are jointly liable is (px), how long it takes to get there from the boss's middle (ticks), and how fast it turns (radians a tick). */
const JOINT = 150;
const JOINT_OPENS = 60;
const JOINT_TURN = 0.028;

/** Two parties, one blue and one red, answer for the same debt: they fly together, spinning, with a laser between them. */
const jointLiability = (a: Arena): Pattern =>
  function* (e) {
    let pairs: { ends: ReturnType<typeof keep>[]; line: ReturnType<typeof keep>; x: number; y: number; ang: number; turned: number; turn: number; age: number }[] = [];
    const way = inTurn(1, -1);
    const aside = inTurn(0, -0.55, 0.55, 0, 0.3, -0.3);
    yield 60;
    for (let t = 0, due = 0; ; t += e.pace) {
      if (t >= due) {
        due += 86;
        const ang = angleTo(a, e) + aside() + a.rng.range(-0.1, 0.1);
        const line = movingLaser(a.pool, legal.main, false);
        // A thin line until it is as long as it gets.
        if (line) line.arming = Math.round(JOINT_OPENS / a.pool.enemyPace);
        const ends = [legal.second, legal.third].map((tint) => keep(fire(a, e.x, e.y, ang, 1e-4, { radius: 12, look: 'plain', tint })));
        pairs.push({ ends, line: keep(line), x: e.x, y: e.y, ang, turned: ang + Math.PI / 2, turn: way() * JOINT_TURN, age: 0 });
      }
      const pace = a.pool.enemyPace;
      pairs = pairs.filter((p) => {
        const all = [...p.ends, p.line];
        const gone = p.x < -JOINT || p.x > W + JOINT || p.y < -JOINT || p.y > H + JOINT;
        // If one of them is gone, the others go too.
        if (gone || all.some((k) => !k.there())) {
          for (const k of all) if (k.there()) a.pool.release(k.b);
          return false;
        }
        p.age += pace;
        p.x += Math.cos(p.ang) * 1.6 * pace;
        p.y += Math.sin(p.ang) * 1.6 * pace;
        p.turned += p.turn * pace;
        const half = (JOINT / 2) * ease(Math.min(1, p.age / JOINT_OPENS));
        const [dx, dy] = [Math.cos(p.turned) * half, Math.sin(p.turned) * half];
        [p.ends[0].b.x, p.ends[0].b.y, p.ends[1].b.x, p.ends[1].b.y] = [p.x + dx, p.y + dy, p.x - dx, p.y - dy];
        placeLaser(p.line.b, p.x + dx, p.y + dy, p.x - dx, p.y - dy);
        return true;
      });
      yield 1;
    }
  };

/** The company is in this many strips, with a wall between each two, and a gap this high in each (px). */
const STRIPS = 5;
const STRIP = W / STRIPS;
const WALL_GAP = 96;
/** How long the walls show first, how long a strip shows before it is taken over, how long it then stays so (until the next one is too, so that there is no way back), and how often one is (ticks). */
const WALL_WARNING = 90;
const STRIP_WARNING = 95;
const STRIP_TAKEN = 110;
const STRIP_EVERY = 100;

/**
 * Walls of lasers cut the screen into strips, with one gap in each. Then the takeover comes, strip
 * after strip, from the side that you are on, and you have to get through the gaps to the far side
 * before it does. Then the walls come down, and it starts again. The boss sends rings of blue all the while.
 */
const hostileTakeover = (a: Arena): Pattern =>
  together(
    function* () {
      yield 60;
      for (;;) {
        const walls: ReturnType<typeof keep>[] = [];
        // Each gap a little higher or lower than the last.
        let gap = a.rng.range(330, 540);
        const fromLeft = a.player.x < W / 2;
        const side = (n: number) => (fromLeft ? n * STRIP : W - n * STRIP);
        for (let n = 1; n < STRIPS; n++) {
          const step = a.rng.range(70, 150);
          gap += (gap + step > 575 || (gap - step >= 300 && a.rng.next() < 0.5) ? -1 : 1) * step;
          for (const [from, to] of [[-20, gap - WALL_GAP / 2], [gap + WALL_GAP / 2, H + 20]]) {
            const b = movingLaser(a.pool, legal.main, false);
            if (!b) continue;
            placeLaser(b, side(n), from, side(n), to);
            b.arming = Math.round(WALL_WARNING / a.pool.laserPace);
            walls.push(keep(b));
          }
          yield 12;
        }
        yield 20;
        for (let n = 0; n < STRIPS - 1; n++) {
          const x = side(n + 0.5);
          const b = movingLaser(a.pool, legal.third, false);
          if (b) {
            b.radius = STRIP / 2 - LASER_RADIUS;
            b.arming = Math.round(STRIP_WARNING / a.pool.laserPace);
            b.life = b.arming + Math.round(STRIP_TAKEN / a.pool.laserPace) + LASER_FADE;
            placeLaser(b, x, -60, x, H + 60);
          }
          const patch = movingLaser(a.pool, legal.third, false);
          if (patch) {
            patch.radius = STRIP / 2 - LASER_RADIUS;
            patch.life = Math.round(STRIP_WARNING / a.pool.laserPace);
            placeLaser(patch, x, 0, x, H);
          }
          yield STRIP_EVERY;
        }
        yield STRIP_TAKEN;
        for (const w of walls) if (w.there()) w.b.life = LASER_FADE;
        yield 50;
      }
    },
    repeat((_, e) => ring(a, e, 14, 1.4, a.rng.range(0, TAU), { radius: BIG, look: 'coin', tint: legal.second }))(a, 95, 60),
  );

/** How near a pill gets to you before it goes off (px), and how long it then takes to burst (ticks). */
const PILL_NEAR = 90;
const PILL_FUSE = 42;
/** Pills appear this far from you, or at the edge of the screen if that is nearer, but never nearer than PILL_ROOM (px). */
const PILL_RING = 220;
const PILL_ROOM = 130;
/** How far apart they are round you (radians), how near they close in to where you were (px), and in how long (ticks): all together, so the nearer are slower. */
const PILL_APART = TAU / 5;
const PILL_CLOSED = 60;
const PILL_CLOSES = 167;
const PILL_RADIUS = 15;
/** Ticks from one ring of pills to the next. */
const PILL_EVERY = 300;

/** Where pills appear round the player: evenly spaced, all the way round or, near an edge of the screen, over the part with room. */
function pillSpots(a: Arena): { angle: number; far: number }[] {
  const { x, y } = a.player;
  const steps = 72;
  const from = a.rng.range(0, TAU);
  /** How far you can go from `v` in direction `d` before a pill would leave the screen, `size` across. */
  const reach = (v: number, d: number, size: number) => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? size - PILL_RADIUS : PILL_RADIUS) - v) / d);
  const far = Array.from({ length: steps }, (_, i) => {
    const angle = from + (i / steps) * TAU;
    return Math.min(PILL_RING, reach(x, Math.cos(angle), W), reach(y, Math.sin(angle), H));
  });
  const room = far.map((d) => d >= PILL_ROOM);
  // Starts just after a stretch without room, so that no stretch with room is cut in two.
  const start = Math.max(0, room.findIndex((ok, i) => ok && !room[(i + steps - 1) % steps]));
  const spots: { angle: number; far: number }[] = [];
  for (let i = 0, next = 0; i < steps; i++) {
    const at = (i / steps) * TAU;
    // The last mustn't come too near the first.
    if (at < next - 1e-6 || at > TAU - PILL_APART + 1e-6 || !room[(start + i) % steps]) continue;
    spots.push({ angle: from + (start / steps) * TAU + at, far: far[(start + i) % steps] });
    next = at + PILL_APART;
  }
  return spots;
}

/** Round pills appear all round you and close in. One that gets near you stops and turns red, and a moment later it bursts into a ring of blue, so slip out between them; those you get away from burst where you were. The boss also fires at you. */
const poisonPill = (a: Arena): Pattern =>
  together(
    function* (e) {
      let pills: { pill: ReturnType<typeof keep>; age: number; bursts: number }[] = [];
      yield 50;
      for (let t = 0, due = 0; ; t += e.pace) {
        if (t >= due) {
          due += PILL_EVERY;
          const { x, y } = a.player;
          for (const { angle, far } of pillSpots(a)) {
            const speed = (far - PILL_CLOSED) / PILL_CLOSES / ENEMY_PACE;
            const b = fire(a, x + Math.cos(angle) * far, y + Math.sin(angle) * far, angle + Math.PI, speed, { radius: 4, grow: 0.07, maxRadius: PILL_RADIUS, look: 'pill' });
            pills.push({ pill: keep(b), age: 0, bursts: Infinity });
          }
        }
        pills = pills.filter((p) => {
          if (!p.pill.there()) return false;
          const { b } = p.pill;
          p.age += e.pace;
          if (p.bursts === Infinity && (p.age > PILL_CLOSES || distance(b, a.player) < PILL_NEAR)) {
            p.bursts = p.age + PILL_FUSE;
            b.vx = b.vy = 0;
            b.tint = legal.third;
            b.grow = 0.012;
            b.maxRadius = 22;
          }
          if (p.age < p.bursts) return true;
          ring(a, b, 8, 1.7, a.rng.range(0, TAU), { radius: PART, look: 'plain', tint: legal.second });
          a.pool.release(b);
          return false;
        });
        yield 1;
      }
    },
    repeat((_, e) => fan(a, e, angleTo(a, e), 3, 0.6, 2, { radius: PART, look: 'plain', tint: legal.second }))(a, 95, 130),
  );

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
const pool = (id: LevelId, moves: [name: string, pattern: (a: Arena, level: number) => Pattern, path?: (a: Arena) => Path][]): BossMove[] =>
  moves.map(([name, pattern, path]) => ({
    name,
    path,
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
    ['profit margin', profitMargin, dashAndStop],
    ['compound interest', compoundInterest],
    ['clawback provision', clawbackProvision, smallCircle],
    ['cost containment', costContainment, aboveSquares],
  ]),
  sustainability: pool('sustainability', [
    ['carbon footprint', carbonFootprint, smallCircle],
    ['biophilic design', biophilicDesign, centred],
    ['greenwashing', greenwashing, stillAtTop],
    ['circularity', circularity, sideToSide],
  ]),
  legal: pool('legal', [
    ['fine print', finePrint],
    ['cross-examination', crossExamination],
    ['closing argument', closingArgument],
    ['document discovery', documentDiscovery],
    ['loopholes', loopholes, squareToSquare],
    ['joint liability', jointLiability],
    ['hostile takeover', hostileTakeover, stillAtTop],
    ['poison pill', poisonPill],
  ]),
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

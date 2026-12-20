import { W } from '../config';
import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { createEnemy, crossing, enterHover, swoop, type Mover, type Phase } from '../enemies/enemy';
import { FORMATION_IDS, type FormationId } from '../enemies/formations';
import {
  aimedVolley,
  burst,
  doubleRing,
  dropper,
  rain,
  ringPulse,
  scatter,
  stack,
  surgeRing,
  sweep,
} from '../enemies/patterns';
import type { Arena } from './arena';

/**
 * Procurement's waves. Every enemy wears the Plain shield. Each run draws its waves at
 * random from two pools: section 1 from the gentle ones (two or three enemies, one
 * kind of attack each), section 3 from the mixed ones. Positions shift a little and a
 * lopsided wave may be mirrored, so even a repeated wave isn't quite the same.
 */

/** One wave: spawns its enemies (positions and patterns drawn from a.rng). */
export type ProcurementWave = (a: Arena) => void;

type Pattern = NonNullable<Phase['pattern']>;

// ------------------------------------------------------------------ attacks

const P = {
  aim: (a: Arena) => aimedVolley(a, { every: 100, n: 1, spread: 0, speed: 2.6 }),
  ring: (a: Arena) => ringPulse(a, { every: 110, n: 10, speed: 1.8 }),
  burst: (a: Arena) => burst(a, { every: 120, n: 3, gap: 8, speed: 2.8 }),
  rain: (a: Arena) => rain(a, { every: 24, cone: 1.3, speed: 1.6 }),
  stack: (a: Arena) => stack(a, { every: 130, n: 4, lanes: 1, spread: 0, speed: [1.7, 3.2] }),
  stack3: (a: Arena) => stack(a, { every: 180, n: 3, lanes: 3, spread: 0.8, speed: [1.7, 2.9] }),
  sweep: (a: Arena) => sweep(a, { width: 1.9, steps: 9, gap: 6, speed: 2.0, rest: 70 }),
  scatter: (a: Arena) => scatter(a, { every: 140, n: 6, spread: 0.75, speed: [1.6, 2.8] }),
  surge: (a: Arena) => surgeRing(a, { every: 140, n: 11, speed: 0.6, maxSpeed: 2.8 }),
  doubleRing: (a: Arena) => doubleRing(a, { every: 180, n: 9, speed: 1.6, gap: 16 }),
  drop: (a: Arena) => dropper(a, { every: 55, speed: 2.4 }),
};

// ------------------------------------------------------------------ enemies

/** A grunt gliding in to about (x, y), nudged a little at random, then swaying. */
function hover(a: Arena, max: number, x: number, y: number, pattern: Pattern): void {
  const jx = x + a.rng.range(-18, 18);
  const jy = y + a.rng.range(-12, 12);
  spawn(a, max, enterHover(jx, jy, 24, 200 + a.rng.int(0, 120)), pattern);
}

function spawn(a: Arena, max: number, move: Mover, pattern: Pattern, leaves = false, radius?: number): void {
  a.spawn(createEnemy({ phases: [{ shield: 'plain', max, pattern }], move, leaves, radius, score: leaves ? 250 : 500 }));
}

/** Passers: `n` small grunts in single file across the screen at height y, from the left (dir 1) or right. */
function passers(a: Arena, n: number, y: number, dir: 1 | -1, pattern: () => Pattern, speed = 1.5): void {
  for (let i = 0; i < n; i++) {
    const x0 = dir > 0 ? -40 - i * 50 : W + 40 + i * 50;
    // Each starts further out, so they arrive one after another.
    spawn(a, 10, crossing(x0, y, dir * speed, 0), pattern(), true, 16);
  }
}

/** Swoopers: `n` small grunts diving in a curve from one top corner to the other, one after another. */
function swoopers(a: Arena, n: number, side: -1 | 1, depth: number, pattern: () => Pattern): void {
  for (let i = 0; i < n; i++) spawn(a, 12, swoop(side, depth, 300, i * 40), pattern(), true, 16);
}

/** -1 or 1 at random: which way round a lopsided wave goes. */
const side = (r: Rng): -1 | 1 => (r.next() < 0.5 ? -1 : 1);
/** x, or its mirror image when s is -1. */
const mx = (s: number, x: number) => (s > 0 ? x : W - x);

// ------------------------------------------------------------------ section 1: the basics

export const EASY_WAVES: ProcurementWave[] = [
  // A pair, aiming.
  (a) => {
    hover(a, 24, 140, 140, P.aim(a));
    hover(a, 24, 340, 140, P.aim(a));
  },
  // Three in a row, aiming.
  (a) => {
    hover(a, 24, 100, 150, P.aim(a));
    hover(a, 24, 240, 110, P.aim(a));
    hover(a, 24, 380, 150, P.aim(a));
  },
  // A pair firing short bursts.
  (a) => {
    hover(a, 24, 150, 130, P.burst(a));
    hover(a, 24, 330, 130, P.burst(a));
  },
  // Rain in the middle, aimed shots from the sides.
  (a) => {
    hover(a, 28, 240, 110, P.rain(a));
    hover(a, 22, 100, 160, P.aim(a));
    hover(a, 22, 380, 160, P.aim(a));
  },
  // A pair firing stacks.
  (a) => {
    hover(a, 26, 130, 120, P.stack(a));
    hover(a, 26, 350, 120, P.stack(a));
  },
  // A ring and an aimer.
  (a) => {
    const s = side(a.rng);
    hover(a, 30, mx(s, 340), 120, P.ring(a));
    hover(a, 26, mx(s, 130), 150, P.aim(a));
  },
  // A file of passers dropping shots, and one aimer behind them.
  (a) => {
    const s = side(a.rng);
    passers(a, 4, 90, s, () => P.drop(a));
    hover(a, 26, 240, 170, P.aim(a));
  },
];

// ------------------------------------------------------------------ section 3: a mix

export const MIXED_WAVES: ProcurementWave[] = [
  // Aim, ring, aim.
  (a) => {
    hover(a, 26, 100, 160, P.aim(a));
    hover(a, 32, 240, 110, P.ring(a));
    hover(a, 26, 380, 160, P.aim(a));
  },
  // A wiper in the middle, bursts from the sides.
  (a) => {
    hover(a, 32, 240, 100, P.sweep(a));
    hover(a, 26, 100, 160, P.burst(a));
    hover(a, 26, 380, 160, P.burst(a));
  },
  // Two scatters, rain between them.
  (a) => {
    hover(a, 28, 120, 130, P.scatter(a));
    hover(a, 28, 360, 130, P.scatter(a));
    hover(a, 30, 240, 90, P.rain(a));
  },
  // A surging ring flanked by stacks.
  (a) => {
    hover(a, 34, 240, 110, P.surge(a));
    hover(a, 26, 110, 160, P.stack(a));
    hover(a, 26, 370, 160, P.stack(a));
  },
  // Double rings, and an aimer off to one side.
  (a) => {
    const s = side(a.rng);
    hover(a, 30, mx(s, 140), 110, P.doubleRing(a));
    hover(a, 30, mx(s, 330), 140, P.doubleRing(a));
    hover(a, 24, mx(s, 420), 190, P.aim(a));
  },
  // Swoopers diving across with bursts, a ring holding the middle.
  (a) => {
    swoopers(a, 4, side(a.rng), 230, () => P.burst(a));
    hover(a, 30, 240, 100, P.ring(a));
  },
  // Passers from both sides at two heights, a wiper above them.
  (a) => {
    const s = side(a.rng);
    passers(a, 3, 150, s, () => P.drop(a));
    passers(a, 3, 200, s > 0 ? -1 : 1, () => P.aim(a));
    hover(a, 32, 240, 90, P.sweep(a));
  },
  // Four across: triple stacks inside, scatters outside.
  (a) => {
    hover(a, 24, 80, 170, P.scatter(a));
    hover(a, 28, 190, 110, P.stack3(a));
    hover(a, 28, 290, 110, P.stack3(a));
    hover(a, 24, 400, 170, P.scatter(a));
  },
];

// ------------------------------------------------------------------ drawing a run's waves

/** `n` different items of xs, in random order. */
export function pick<T>(r: Rng, xs: readonly T[], n: number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** Procurement's waves for one run: three gentle waves, three swarm formations (all different), three mixed waves. */
export function procurementWaves(r: Rng): { easy: ProcurementWave[]; swarms: FormationId[]; mixed: ProcurementWave[] } {
  return { easy: pick(r, EASY_WAVES, 3), swarms: pick(r, FORMATION_IDS, 3), mixed: pick(r, MIXED_WAVES, 3) };
}

// ------------------------------------------------------------------ preview

/** Reads `?waves=procurement` from the page URL. */
export function waveGalleryFromUrl(search: string): boolean {
  return new URLSearchParams(search).get('waves') === 'procurement';
}

/**
 * Preview (?waves=procurement): every Procurement wave in turn, each until cleared or
 * 15 seconds. Add &wave=n to start at the nth (easy waves first, then mixed).
 */
export function* waveGallery(a: Arena, start = 1): ScriptGen {
  const all = [
    ...EASY_WAVES.map((w, i) => [`EASY ${i + 1}/${EASY_WAVES.length}`, w] as const),
    ...MIXED_WAVES.map((w, i) => [`MIXED ${i + 1}/${MIXED_WAVES.length}`, w] as const),
  ];
  for (let i = Math.max(0, start - 1) % all.length; ; i = (i + 1) % all.length) {
    const [name, wave] = all[i];
    a.caption(`PROCUREMENT WAVE\n${name}`, 120);
    wave(a);
    for (let t = 0; t < 60 * 15 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

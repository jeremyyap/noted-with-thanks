import type { Rng } from '../core/rng';
import type { FormationId } from '../enemies/formations';
import { PATTERN_IDS } from '../enemies/weaponPatterns';
import type { ShieldId } from '../shields/shields';
import type { WeaponId } from '../weapons/weapons';
import type { Arena } from './arena';
import { SQUADS } from './squads';
import { Kit, type Formation } from './kit';
import { dressSwarm, SWARMS, type Swarm } from './swarms';

/**
 * Random waves. pickWave draws one for a difficulty (1-7) and the shields it may use.
 *
 * Every formation has a difficulty rating, and a wave's formations add up to exactly
 * the wave's difficulty. A wave is either
 * - a swarm (rated 1-5), with a squad (rated 1-5) making up the rest, if any; or
 * - squads only: two different ones, or one with a simple attack of a random weapon on top of
 *   its own (see weaponPatterns.ts), as it would be too easy without.
 *
 * Everything wears whatever shields the wave is given (see swarms.ts and squads.ts).
 */

export const MAX_DIFFICULTY = 7;

export interface WaveRequest {
  /** 1-7 (clamped). */
  difficulty: number;
  /** The special shields it may use. Plain is always allowed; with none, it is all Plain. */
  shields: readonly ShieldId[];
  /** Swarms and squads to leave out where possible (as in namesOf), so a section's waves differ. */
  avoid?: readonly string[];
  /** Squads only (true) or always a swarm (false), as far as the shields allow. Left out: now and then squads only. */
  squadsOnly?: boolean;
}

export interface Wave {
  difficulty: number;
  /** The special shield it is built around ('plain' if none was given). */
  main: ShieldId;
  /** Its formations and their ratings, the swarm first, if it has one. A swarm names its shape too, and a squad the weapon whose attack it has been given. */
  parts: { name: string; rating: number; shape?: FormationId; weapon?: WeaponId }[];
  /** Spawns its enemies; positions shift a little each time (drawn from a.rng). */
  spawn(a: Arena): void;
}

/** Share of waves that are squads only. */
const SQUADS_ONLY_CHANCE = 0.2;

/** Shields that work through the enemies close by: squads weren't made for them, so a wave built around one always has a swarm. */
export const NEEDS_SWARM: readonly ShieldId[] = ['synergy', 'alignment'];

export const one = <T>(r: Rng, xs: readonly T[]): T => xs[r.int(0, xs.length - 1)];

/** What a wave is made of, for telling waves apart: its swarm's shape (whatever its shields) and its squads' names. */
export const namesOf = (w: Wave): string[] => w.parts.map((p) => p.shape ?? p.name);

/** One of xs at random, not one whose name is to be avoided unless that leaves none. */
function oneFresh<T>(r: Rng, xs: readonly T[], name: (x: T) => string, avoid: readonly string[]): T {
  const left = xs.filter((x) => !avoid.includes(name(x)));
  return one(r, left.length ? left : xs);
}

/** The squads that make up the rest of a swarm's wave. */
const squadsFor = (rating: number) => SQUADS.filter((f) => f.rating === rating);

/** The swarms a wave of this difficulty can have: those with a squad for the rest. */
const swarmsFor = (difficulty: number) =>
  SWARMS.filter(({ rating }) => rating === difficulty || squadsFor(difficulty - rating).length > 0);

/** Every squad, and every two different ones, whose ratings add up to this difficulty. */
const squadGroupsFor = (difficulty: number): Formation[][] => [
  ...squadsFor(difficulty).map((f) => [f]),
  ...SQUADS.flatMap((f, i) => SQUADS.slice(i + 1).filter((g) => f.rating + g.rating === difficulty).map((g) => [f, g])),
];

/** Draws a random wave whose formations add up to the difficulty, using only the shields given (and Plain). */
export function pickWave(r: Rng, req: WaveRequest): Wave {
  const difficulty = Math.max(1, Math.min(MAX_DIFFICULTY, Math.round(req.difficulty)));
  const avoid = req.avoid ?? [];
  const shields = req.shields.filter((s) => s !== 'plain');
  const main: ShieldId = shields.length ? one(r, shields) : 'plain';

  // With none left that the section hasn't had, it is a swarm after all.
  const groups = squadGroupsFor(difficulty).filter((g) => !g.some((f) => avoid.includes(f.name)));
  if (groups.length && !NEEDS_SWARM.includes(main) && (req.squadsOnly ?? r.next() < SQUADS_ONLY_CHANCE)) {
    // One squad as often as two, though there are far more pairs.
    const size = one(r, [...new Set(groups.map((g) => g.length))]);
    const [first, second] = one(r, groups.filter((g) => g.length === size));
    if (!second) return makeWave(difficulty, main, undefined, { ...first, weapon: one(r, PATTERN_IDS) });
    // Each in a shield of its own, one of them the main one.
    const other = one(r, ['plain' as const, ...shields.filter((s) => s !== main && !NEEDS_SWARM.includes(s))]);
    const pair = [{ ...first, shield: main }, { ...second, shield: other }];
    return makeWave(difficulty, main, undefined, ...(r.next() < 0.5 ? pair : [{ ...first, shield: other }, { ...second, shield: main }]));
  }

  const swarm = dressSwarm(r, oneFresh(r, swarmsFor(difficulty), (sw) => sw.shape, avoid), main, shields);
  const rest = difficulty - swarm.rating;
  if (rest === 0) return makeWave(difficulty, main, swarm);
  return makeWave(difficulty, main, swarm, oneFresh(r, squadsFor(rest), (f) => f.name, avoid));
}

/** A squad as a wave has it: with a shield of its own if not the main one, and a weapon's attack on top of its own if any. */
type WaveSquad = Formation & { shield?: ShieldId; weapon?: WeaponId };

/** A wave of a swarm, squads, or both. */
export function makeWave(difficulty: number, main: ShieldId, swarm?: Swarm, ...squads: WaveSquad[]): Wave {
  return {
    difficulty,
    main,
    parts: [
      ...(swarm ? [{ name: swarm.name, rating: swarm.rating, shape: swarm.shape }] : []),
      ...squads.map(({ name, rating, weapon }) => ({ name, rating, ...(weapon && { weapon }) })),
    ],
    spawn(a) {
      if (swarm) new Kit(a, difficulty, main).swarm(swarm);
      for (const { build, shield, weapon } of squads) {
        const kit = new Kit(a, difficulty, shield ?? main);
        build(kit);
        if (weapon) kit.arm(weapon);
      }
    },
  };
}

/** One wave for each request, each made of different formations. */
export function pickWaves(r: Rng, reqs: readonly WaveRequest[]): Wave[] {
  const waves: Wave[] = [];
  for (const req of reqs) waves.push(pickWave(r, { ...req, avoid: [...(req.avoid ?? []), ...waves.flatMap(namesOf)] }));
  return waves;
}

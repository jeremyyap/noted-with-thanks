import type { Rng } from '../core/rng';
import type { FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { ESCORTS } from './escorts';
import { Kit, SQUADS, type Formation } from './squads';
import { canWear, dressSwarm, SWARMS, type Swarm } from './swarms';

/**
 * Random waves. pickWave draws one for a difficulty (1-7) and the shields it may use.
 *
 * Every formation has a difficulty rating, and a wave's formations add up to exactly
 * the wave's difficulty. A wave is either
 * - a swarm (rated 1-4), with an escort of single enemies (rated 1-4) making up the
 *   rest; or
 * - a squad of single enemies, rated for the whole wave.
 *
 * Everything wears whatever shields the wave is given, except that swarms rated 1 are
 * always Plain (see swarms.ts, squads.ts and escorts.ts).
 */

export const MAX_DIFFICULTY = 7;

export interface WaveRequest {
  /** 1-7 (clamped). */
  difficulty: number;
  /** The special shields it may use. Plain is always allowed; with none, it is all Plain. */
  shields: readonly ShieldId[];
  /** Only swarm waves, or only squads. Left out: mostly swarms. */
  lead?: 'swarm' | 'squad';
  /** Formations not to lead with (squad names or swarm shapes), so a section's waves differ. */
  avoid?: readonly string[];
}

export interface Wave {
  difficulty: number;
  /** The special shield it is built around ('plain' if none was given). */
  main: ShieldId;
  /** Its formations and their ratings, the leading one first. A swarm names its shape too. */
  parts: { name: string; rating: number; shape?: FormationId }[];
  /** Spawns its enemies; positions shift a little each time (drawn from a.rng). */
  spawn(a: Arena): void;
}

/** Share of swarm waves when the request doesn't say. */
const SWARM_CHANCE = 0.7;

export const one = <T>(r: Rng, xs: readonly T[]): T => xs[r.int(0, xs.length - 1)];

/** What a wave is led by, for telling waves apart: a swarm's shape (whatever its shields) or a squad's name. */
export const leadOf = (w: Wave): string => w.parts[0].shape ?? w.parts[0].name;

/** xs without the avoided ones, unless that leaves none. */
function fresh<T extends string>(xs: T[], avoid: readonly string[]): T[] {
  const left = xs.filter((x) => !avoid.includes(x));
  return left.length ? left : xs;
}

/** The escorts that make up the rest of a swarm's wave. */
const escortsFor = (rating: number) => ESCORTS.filter((f) => f.rating === rating);

/** The swarms a wave of this difficulty can have: with an escort for the rest, and enough shields to go round. */
const swarmsFor = (difficulty: number, specials: number) =>
  SWARMS.filter(({ shape, rating }) => {
    const rest = difficulty - rating;
    return (rest === 0 || escortsFor(rest).length > 0) && (rating === 1 || (specials > 0 && canWear(shape, specials)));
  });

/** Draws a random wave whose formations add up to the difficulty, using only the shields given (and Plain). */
export function pickWave(r: Rng, req: WaveRequest): Wave {
  const difficulty = Math.max(1, Math.min(MAX_DIFFICULTY, Math.round(req.difficulty)));
  const avoid = req.avoid ?? [];
  const shields = req.shields.filter((s) => s !== 'plain');
  const main: ShieldId = shields.length ? one(r, shields) : 'plain';

  const squads = SQUADS.filter((f) => f.rating === difficulty);
  const swarms = swarmsFor(difficulty, shields.length);
  const wantSwarm = (req.lead ?? (r.next() < SWARM_CHANCE ? 'swarm' : 'squad')) === 'swarm';

  if (swarms.length && (wantSwarm || !squads.length)) {
    const shape = one(r, fresh(swarms.map((sw) => sw.shape), avoid));
    const swarm = dressSwarm(r, swarms.find((sw) => sw.shape === shape)!, main, shields);
    const rest = difficulty - swarm.rating;
    if (rest === 0) return makeWave(difficulty, swarm.rating === 1 ? 'plain' : main, shields, swarm);
    return makeWave(difficulty, main, shields, swarm, one(r, escortsFor(rest)));
  }
  const name = one(r, fresh(squads.map((f) => f.name), avoid));
  return makeWave(difficulty, main, shields, undefined, squads.find((f) => f.name === name)!);
}

/** A wave of a swarm, a group of single enemies (a squad or an escort), or both. */
export function makeWave(difficulty: number, main: ShieldId, shields: readonly ShieldId[], swarm?: Swarm, group?: Formation): Wave {
  return {
    difficulty,
    main,
    parts: [
      ...(swarm ? [{ name: swarm.name, rating: swarm.rating, shape: swarm.shape }] : []),
      ...(group ? [{ name: group.name, rating: group.rating }] : []),
    ],
    spawn(a) {
      const k = new Kit(a, difficulty, main, shields);
      if (swarm) k.swarm(swarm);
      group?.build(k);
    },
  };
}

/** One wave for each request, each led by a different formation. */
export function pickWaves(r: Rng, reqs: readonly WaveRequest[]): Wave[] {
  const waves: Wave[] = [];
  for (const req of reqs) waves.push(pickWave(r, { ...req, avoid: [...(req.avoid ?? []), ...waves.map(leadOf)] }));
  return waves;
}

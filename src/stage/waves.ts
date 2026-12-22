import type { Rng } from '../core/rng';
import type { FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { ESCORTS } from './escorts';
import { Kit, SQUADS, type Formation } from './squads';
import { SWARMS, type Swarm } from './swarms';

/**
 * Random waves. pickWave draws one for a difficulty (1-7) and the shields it may use.
 *
 * Every formation has a difficulty rating, and a wave's formations add up to exactly
 * the wave's difficulty. A wave is either
 * - a swarm (rated 1-4), with an escort of single enemies (rated 1-4) making up the
 *   rest; or
 * - a squad of single enemies, rated for the whole wave.
 *
 * Swarms are designed with their shields (swarms.ts); only those whose shields are all
 * allowed are drawn. Squads (squads.ts) and escorts (escorts.ts) wear whatever the wave is given.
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

export const isPlain = (sw: Swarm) => sw.shields.every((s) => s === 'plain');

/** An escort that makes up the rest of a swarm's wave and shows the main shield. */
const escortsFor = (rating: number, main: ShieldId) =>
  ESCORTS.filter((f) => f.rating === rating && (main !== 'synergy' || f.core));

/**
 * The swarms a wave of this difficulty can have. A Plain swarm needs an escort to bring
 * the main shield; any other must wear it itself, and nothing that isn't allowed.
 */
function swarmsFor(difficulty: number, main: ShieldId, shields: readonly ShieldId[]): Swarm[] {
  return SWARMS.filter((sw) => {
    const rest = difficulty - sw.rating;
    if (rest < 0 || (rest > 0 && !ESCORTS.some((f) => f.rating === rest))) return false;
    if (isPlain(sw)) return rest === 0 || escortsFor(rest, main).length > 0;
    return sw.shields.includes(main) && sw.shields.every((s) => s === 'plain' || shields.includes(s));
  });
}

/** Draws a random wave whose formations add up to the difficulty, using only the shields given (and Plain). */
export function pickWave(r: Rng, req: WaveRequest): Wave {
  const difficulty = Math.max(1, Math.min(MAX_DIFFICULTY, Math.round(req.difficulty)));
  const avoid = req.avoid ?? [];
  const shields = req.shields.filter((s) => s !== 'plain');
  const main: ShieldId = shields.length ? one(r, shields) : 'plain';

  // Synergy needs a group to sit in the middle of, which not every squad has.
  const squads = SQUADS.filter((f) => f.rating === difficulty && (main !== 'synergy' || f.core));
  const swarms = swarmsFor(difficulty, main, shields);
  const wantSwarm = (req.lead ?? (r.next() < SWARM_CHANCE ? 'swarm' : 'squad')) === 'swarm';

  if (swarms.length && (wantSwarm || !squads.length)) {
    // The shape first, then one of its versions, so shapes with many versions don't crowd out the rest.
    const shape = one(r, fresh([...new Set(swarms.map((sw) => sw.shape))], avoid));
    const swarm = one(r, swarms.filter((sw) => sw.shape === shape));
    const rest = difficulty - swarm.rating;
    if (rest === 0) return makeWave(difficulty, isPlain(swarm) ? 'plain' : main, shields, swarm);
    const fitting = escortsFor(rest, main);
    const escort = one(r, fitting.length ? fitting : ESCORTS.filter((f) => f.rating === rest));
    return makeWave(difficulty, main, shields, swarm, escort);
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

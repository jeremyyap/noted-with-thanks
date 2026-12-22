import type { Rng } from '../core/rng';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import type { Formation } from './formation';
import { SQUADS } from './squads';
import { SWARM_FORMATIONS } from './swarms';

/**
 * Random waves. pickWave draws one formation, of the difficulty asked for (1-7), and one
 * of the sets of shields it may wear, using only the shields allowed.
 */

/** Everything a wave can be. */
export const FORMATIONS: readonly Formation[] = [...SWARM_FORMATIONS, ...SQUADS];

export const MAX_DIFFICULTY = 7;

export interface WaveRequest {
  /** 1-7 (clamped). */
  difficulty: number;
  /** The special shields it may use. Plain is always allowed; with none, it is all Plain. */
  shields: readonly ShieldId[];
  /** Only swarm waves, or only squads. Left out: mostly swarms. */
  kind?: Formation['kind'];
  /** Leads (see Formation) not to use, so a section's waves differ. */
  avoid?: readonly string[];
}

export interface Wave {
  formation: Formation;
  shields: readonly ShieldId[];
  /** Spawns its enemies; positions shift a little each time (drawn from a.rng). */
  spawn(a: Arena): void;
}

/** Share of swarm waves when the request doesn't say. */
const SWARM_CHANCE = 0.7;

export const one = <T>(r: Rng, xs: readonly T[]): T => xs[r.int(0, xs.length - 1)];

/** The sets of shields a formation may wear that show `main` and use nothing that isn't allowed. */
export const shieldsFor = (f: Formation, main: ShieldId, allowed: readonly ShieldId[]) =>
  f.shields.filter((set) => set.every((s) => s === 'plain' || (main !== 'plain' && allowed.includes(s))) && set.includes(main));

export function makeWave(formation: Formation, shields: readonly ShieldId[]): Wave {
  return { formation, shields, spawn: (a) => formation.spawn(a, shields) };
}

export function pickWave(r: Rng, req: WaveRequest): Wave {
  const difficulty = Math.max(1, Math.min(MAX_DIFFICULTY, Math.round(req.difficulty)));
  const special = req.shields.filter((s) => s !== 'plain');
  // One of the allowed shields is sure to be in it.
  let main: ShieldId = special.length ? one(r, special) : 'plain';
  const fitting = () => FORMATIONS.filter((f) => f.difficulty === difficulty && shieldsFor(f, main, special).length > 0);
  let fits = fitting();
  if (!fits.length) {
    // Only Synergy or Alignment at difficulty 1, where nothing comes in a group with a centre.
    main = 'plain';
    fits = fitting();
  }

  // Narrow it down, as long as that leaves something: a lead not used yet, then swarm or squad.
  const narrow = (keep: (f: Formation) => boolean) => {
    const left = fits.filter(keep);
    if (left.length) fits = left;
  };
  const kind = req.kind ?? (r.next() < SWARM_CHANCE ? 'swarm' : 'squad');
  narrow((f) => !req.avoid?.includes(f.lead));
  narrow((f) => f.kind === kind);

  // The lead first, then one of its formations, so swarms with many escorts don't crowd out the rest.
  const lead = one(r, [...new Set(fits.map((f) => f.lead))]);
  const formation = one(r, fits.filter((f) => f.lead === lead));
  return makeWave(formation, one(r, shieldsFor(formation, main, special)));
}

/** One wave for each request, each led by a different swarm or squad. */
export function pickWaves(r: Rng, reqs: readonly WaveRequest[]): Wave[] {
  const waves: Wave[] = [];
  for (const req of reqs) {
    waves.push(pickWave(r, { ...req, avoid: [...(req.avoid ?? []), ...waves.map((w) => w.formation.lead)] }));
  }
  return waves;
}

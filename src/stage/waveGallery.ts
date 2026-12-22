import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { FORMATION_IDS, type FormationId } from '../enemies/formations';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { SPECIALS } from './formation';
import { FORMATIONS, makeWave, MAX_DIFFICULTY, one, pickWave, type Wave } from './waves';

/** What the preview draws waves from; 'random' draws afresh for each wave. */
export interface WaveGallery {
  difficulty: number | 'random';
  shields: ShieldId[] | 'random';
  /** Only this swarm: alone, with the escort named, or with any ('random'). The difficulty is then its own. */
  swarm?: FormationId;
  escort?: string;
}

/**
 * Reads `?waves=3&shields=leverage,blitz` from the page URL. Either can be `random`.
 * `?swarm=block` shows one swarm, with random shields unless given; add `&escort=managers`
 * (or `random`) for an escort. Null without either.
 */
export function waveGalleryFromUrl(search: string): WaveGallery | null {
  const q = new URLSearchParams(search);
  const waves = q.get('waves');
  const swarm = FORMATION_IDS.find((id) => id === q.get('swarm'));
  if (waves === null && !swarm) return null;
  const shields = q.get('shields') ?? (swarm ? 'random' : '');
  return {
    difficulty: waves === 'random' ? 'random' : Number(waves) || 1,
    shields: shields === 'random' ? 'random' : shields.split(',').filter((s): s is ShieldId => Object.hasOwn(SHIELDS, s)),
    ...(swarm && { swarm, escort: q.get('escort') ?? undefined }),
  };
}

/** One to four different special shields. */
function randomShields(r: Rng): ShieldId[] {
  const left = [...SPECIALS];
  return Array.from({ length: r.int(1, 4) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/** The next wave of a preview. */
export function galleryWave(r: Rng, g: WaveGallery, avoid: readonly string[] = []): Wave {
  if (g.swarm) {
    const all = FORMATIONS.filter((f) => f.lead === g.swarm);
    const named = all.filter((f) => g.escort === 'random' || f.name.endsWith(` + ${g.escort}`));
    // The first is the swarm alone.
    const formation = one(r, named.length ? named : all.slice(0, 1));
    const { shields } = g;
    const sets = shields === 'random' ? [] : formation.shields.filter((set) => set.every((s) => s === 'plain' || shields.includes(s)));
    return makeWave(formation, one(r, sets.length ? sets : formation.shields));
  }
  return pickWave(r, {
    difficulty: g.difficulty === 'random' ? r.int(1, MAX_DIFFICULTY) : g.difficulty,
    shields: g.shields === 'random' ? randomShields(r) : g.shields,
    avoid,
  });
}

/** Preview: random waves, one after another, each until cleared or 20 seconds. */
export function* waveGallery(a: Arena, g: WaveGallery): ScriptGen {
  let last: string[] = [];
  for (;;) {
    const wave = galleryWave(a.rng, g, last);
    const { name, difficulty, lead } = wave.formation;
    last = [lead];
    a.caption(`DIFFICULTY ${difficulty}\n${name}\n${wave.shields.map((s) => SHIELDS[s].name).join(' / ')}`, 120);
    wave.spawn(a);
    for (let t = 0; t < 60 * 20 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

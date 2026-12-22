import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { FORMATION_IDS, type FormationId } from '../enemies/formations';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { SWARMS } from './swarms';
import { leadOf, MAX_DIFFICULTY, pickWave, type Wave } from './waves';

/** What the preview draws waves from; 'random' draws afresh for each wave. */
export interface WaveGallery {
  difficulty: number | 'random';
  shields: ShieldId[] | 'random';
  /** Only this swarm; the difficulty is then at least its rating. */
  swarm?: FormationId;
}

/**
 * Reads `?waves=3&shields=leverage,blitz` from the page URL. Either can be `random`.
 * `?swarm=patrol` shows one swarm, with random shields unless given. Null without either.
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
    ...(swarm && { swarm }),
  };
}

/** One to four different special shields. */
function randomShields(r: Rng): ShieldId[] {
  const left = (Object.keys(SHIELDS) as ShieldId[]).filter((s) => s !== 'plain');
  return Array.from({ length: r.int(1, 4) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/** The next wave of a preview. */
export function galleryWave(r: Rng, g: WaveGallery, avoid: readonly string[] = []): Wave {
  const least = g.swarm ? SWARMS.find((sw) => sw.shape === g.swarm)!.rating : 1;
  const draw = () =>
    pickWave(r, {
      difficulty: g.difficulty === 'random' ? r.int(least, MAX_DIFFICULTY) : Math.max(least, g.difficulty),
      shields: g.shields === 'random' ? randomShields(r) : g.shields,
      lead: g.swarm && 'swarm',
      avoid,
    });
  let wave = draw();
  // Draw again until it is the swarm asked for (it may not fit every set of shields).
  for (let i = 0; g.swarm && wave.parts[0].shape !== g.swarm && i < 500; i++) wave = draw();
  return wave;
}

/** Preview: random waves, one after another, each until cleared or 20 seconds. */
export function* waveGallery(a: Arena, g: WaveGallery): ScriptGen {
  let last: string[] = [];
  for (;;) {
    const wave = galleryWave(a.rng, g, last);
    last = g.swarm ? [] : [leadOf(wave)];
    a.caption(
      `DIFFICULTY ${wave.difficulty} · ${SHIELDS[wave.main].name.toUpperCase()}\n${wave.parts.map((p) => `${p.name} (${p.rating})`).join('\n+ ')}`,
      120,
    );
    wave.spawn(a);
    for (let t = 0; t < 60 * 20 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

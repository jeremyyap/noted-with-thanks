import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { FORMATION_IDS, type FormationId } from '../enemies/formations';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { ESCORTS } from './escorts';
import { SWARMS } from './swarms';
import { isPlain, leadOf, makeWave, MAX_DIFFICULTY, one, pickWave, type Wave } from './waves';

/** What the preview draws waves from; 'random' draws afresh for each wave. */
export interface WaveGallery {
  difficulty: number | 'random';
  shields: ShieldId[] | 'random';
  /** Only this swarm; the difficulty is then at least its rating. */
  swarm?: FormationId;
  /** These escorts one after another, on their own or with the swarm. The difficulty is then their own. */
  escorts?: string[];
}

/**
 * Reads `?waves=3&shields=leverage,blitz` from the page URL. Either can be `random`.
 * `?swarm=patrol` shows one swarm, with random shields unless given. `?escort=lawyer`
 * shows one escort, and `?escort=all` every one in turn; add a swarm to see them
 * together. Null without any of these.
 */
export function waveGalleryFromUrl(search: string): WaveGallery | null {
  const q = new URLSearchParams(search);
  const waves = q.get('waves');
  const swarm = FORMATION_IDS.find((id) => id === q.get('swarm'));
  const escort = q.get('escort');
  const escorts = ESCORTS.map((e) => e.name).filter((name) => escort === 'all' || name === escort);
  if (waves === null && !swarm && !escorts.length) return null;
  const shields = q.get('shields') ?? (swarm ? 'random' : '');
  return {
    difficulty: waves === 'random' ? 'random' : Number(waves) || 1,
    shields: shields === 'random' ? 'random' : shields.split(',').filter((s): s is ShieldId => Object.hasOwn(SHIELDS, s)),
    ...(swarm && { swarm }),
    ...(escorts.length && { escorts }),
  };
}

/** One to four different special shields. */
function randomShields(r: Rng): ShieldId[] {
  const left = (Object.keys(SHIELDS) as ShieldId[]).filter((s) => s !== 'plain');
  return Array.from({ length: r.int(1, 4) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/** One escort, with the swarm asked for if any, in the shields asked for. */
function escortWave(r: Rng, g: WaveGallery, name: string): Wave {
  const escort = ESCORTS.find((e) => e.name === name)!;
  const shields = g.shields === 'random' ? randomShields(r) : g.shields;
  // Synergy is no use to an escort without a group to protect.
  const wearable = shields.filter((s) => s !== 'synergy' || escort.core);
  const main: ShieldId = wearable.length ? one(r, wearable) : 'plain';
  const all = SWARMS.filter((sw) => sw.shape === g.swarm);
  const fits = all.filter((sw) => isPlain(sw) || sw.shields.every((s) => s === 'plain' || shields.includes(s)));
  const swarm = all.length ? one(r, fits.length ? fits : all) : undefined;
  return makeWave(Math.min(MAX_DIFFICULTY, escort.rating + (swarm?.rating ?? 0)), main, shields, swarm, escort);
}

/** The next wave of a preview; `n` counts them from 0. */
export function galleryWave(r: Rng, g: WaveGallery, avoid: readonly string[] = [], n = 0): Wave {
  if (g.escorts) return escortWave(r, g, g.escorts[n % g.escorts.length]);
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
  for (let n = 0; ; n++) {
    const wave = galleryWave(a.rng, g, last, n);
    last = g.swarm ? [] : [leadOf(wave)];
    a.caption(
      `${g.escorts && g.escorts.length > 1 ? `${(n % g.escorts.length) + 1} OF ${g.escorts.length} · ` : ''}DIFFICULTY ${wave.difficulty} · ${SHIELDS[wave.main].name.toUpperCase()}\n${wave.parts.map((p) => `${p.name} (${p.rating})`).join('\n+ ')}`,
      120,
    );
    wave.spawn(a);
    for (let t = 0; t < 60 * 20 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

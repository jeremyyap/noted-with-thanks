import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { FORMATION_IDS, type FormationId } from '../enemies/formations';
import { PATTERN_IDS } from '../enemies/weaponPatterns';
import { weaponName } from '../run/run';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { WeaponId } from '../weapons/weapons';
import type { Arena } from './arena';
import { SQUADS } from './squads';
import { dressSwarm, SWARMS } from './swarms';
import { makeWave, MAX_DIFFICULTY, namesOf, NEEDS_SWARM, one, pickWave, type Wave } from './waves';

/** What the preview draws waves from; 'random' draws afresh for each wave. */
export interface WaveGallery {
  difficulty: number | 'random';
  shields: ShieldId[] | 'random';
  /** Only this swarm, or every one in turn; the difficulty is then at least its rating. 'none': squads only. */
  swarm?: FormationId | 'all' | 'none';
  /** These squads one after another, on their own or with the swarm. The difficulty is then their own. */
  squads?: string[];
  /** The weapon patterns a squad without a swarm gets on top of its own attack, one after another. */
  patterns?: WeaponId[];
}

/**
 * Reads `?waves=3&shields=leverage,blitz` from the page URL. Either can be `random`.
 * `?swarm=patrol` shows one swarm, with random shields unless given, and
 * `?swarm=all` every one in turn; `?waves=4&swarm=none` shows only waves of
 * squads alone. `?squad=lawyer` shows one squad, and `?squad=all` every one in turn; add a swarm to see them
 * together, or `&pattern=spam` (or `all`) to give a squad on its own that weapon's attack too. Null without any of these.
 */
export function waveGalleryFromUrl(search: string): WaveGallery | null {
  const q = new URLSearchParams(search);
  const waves = q.get('waves');
  const asked = q.get('swarm');
  const swarm = asked === 'all' || asked === 'none' ? asked : FORMATION_IDS.find((id) => id === asked);
  const squad = q.get('squad');
  const squads = SQUADS.map((e) => e.name).filter((name) => squad === 'all' || name === squad);
  const pattern = q.get('pattern');
  const patterns = PATTERN_IDS.filter((id) => pattern === 'all' || id === pattern);
  if (waves === null && !swarm && !squads.length) return null;
  const shields = q.get('shields') ?? (swarm ? 'random' : '');
  return {
    difficulty: waves === 'random' ? 'random' : Number(waves) || 1,
    shields: shields === 'random' ? 'random' : shields.split(',').filter((s): s is ShieldId => Object.hasOwn(SHIELDS, s)),
    ...(swarm && { swarm }),
    ...(squads.length && { squads }),
    ...(patterns.length && { patterns }),
  };
}

/** One to four different special shields. */
function randomShields(r: Rng): ShieldId[] {
  const left = (Object.keys(SHIELDS) as ShieldId[]).filter((s) => s !== 'plain');
  return Array.from({ length: r.int(1, 4) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/** The swarm to show in the preview's nth wave, if it asks for any. */
const swarmAt = (g: WaveGallery, n: number) =>
  g.swarm === 'all' ? SWARMS[n % SWARMS.length] : SWARMS.find((sw) => sw.shape === g.swarm);

/** One squad, with the swarm asked for if any, in the shields asked for. */
function squadWave(r: Rng, g: WaveGallery, name: string, n: number): Wave {
  const squad = SQUADS.find((e) => e.name === name)!;
  const shields = g.shields === 'random' ? randomShields(r) : g.shields;
  const main: ShieldId = shields.length ? one(r, shields) : 'plain';
  const shape = swarmAt(g, n);
  const swarm = shape && dressSwarm(r, shape, main, shields);
  return makeWave(Math.min(MAX_DIFFICULTY, squad.rating + (swarm?.rating ?? 0)), main, swarm, { ...squad, weapon: swarm ? undefined : g.patterns?.[n % g.patterns.length] });
}

/** The next wave of a preview; `n` counts them from 0. */
export function galleryWave(r: Rng, g: WaveGallery, avoid: readonly string[] = [], n = 0): Wave {
  if (g.squads) return squadWave(r, g, g.squads[n % g.squads.length], n);
  const swarm = swarmAt(g, n);
  const least = swarm?.rating ?? 1;
  const shields = () => (g.shields === 'random' ? randomShields(r) : g.shields);
  const draw = () =>
    pickWave(r, {
      difficulty: g.difficulty === 'random' ? r.int(least, MAX_DIFFICULTY) : Math.max(least, g.difficulty),
      shields: g.swarm === 'none' ? shields().filter((s) => !NEEDS_SWARM.includes(s)) : shields(),
      avoid: g.swarm === 'none' ? [] : avoid,
      squadsOnly: g.swarm ? g.swarm === 'none' : undefined,
    });
  let wave = draw();
  // Draw again until it is the swarm asked for (it may not fit every set of shields).
  for (let i = 0; swarm && wave.parts[0].shape !== swarm.shape && i < 500; i++) wave = draw();
  return wave;
}

/** Preview: random waves, one after another, each until cleared or 20 seconds. */
export function* waveGallery(a: Arena, g: WaveGallery): ScriptGen {
  const inTurn = g.squads ?? (g.swarm === 'all' ? SWARMS : []);
  let last: string[] = [];
  for (let n = 0; ; n++) {
    const wave = galleryWave(a.rng, g, last, n);
    last = g.swarm ? [] : namesOf(wave);
    a.caption(
      `${inTurn.length > 1 ? `${(n % inTurn.length) + 1} OF ${inTurn.length} · ` : ''}DIFFICULTY ${wave.difficulty} · ${SHIELDS[wave.main].name.toUpperCase()}\n${wave.parts.map((p) => `${p.name} (${p.rating})${p.weapon ? `\n+ ${weaponName(p.weapon)} pattern` : ''}`).join('\n+ ')}`,
      120,
    );
    wave.spawn(a);
    for (let t = 0; t < 60 * 20 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

import type { ScriptGen } from '../core/script';
import { BOSS_MOVES } from '../enemies/bossMoves';
import { fitShields } from '../enemies/enemy';
import { FORMATION_NAMES, type FormationId } from '../enemies/formations';
import { DEPARTMENTS, DEPARTMENTS_PER_RUN, levelName, type LevelId } from '../run/run';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { pickMoves, spawnBoss } from './bosses';
import { ESCORTS } from './escorts';
import { PACE } from './levels';
import { dressSwarm, SWARMS } from './swarms';
import { makeWave, one } from './waves';

/** Practice mode: one swarm, escort or boss pattern, over and over. */
export type Drill =
  | { kind: 'swarm'; shape: FormationId }
  | { kind: 'escort'; name: string }
  /** Without a move: a whole fight, three moves drawn at random. */
  | { kind: 'boss'; boss: LevelId; move?: string };

export type DrillKind = Drill['kind'];
/** What swarms and escorts wear: one shield, or a different one each time. (A boss has its own.) */
export type DrillShield = ShieldId | 'random';

export const SHIELD_IDS = Object.keys(SHIELDS) as ShieldId[];

/** Seconds before a wave's survivors fly off, as in a run. */
const LIMIT = 45;
/** The whole shield of a wave: Procurement's largest, since you practise with level 1 weapons and no upgrades. */
const WAVE_SHIELD = Math.max(...PACE[0].shield);

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export function drillName(d: Drill): string {
  if (d.kind === 'swarm') return capital(FORMATION_NAMES[d.shape]);
  if (d.kind === 'escort') return capital(d.name);
  return d.move ? capital(d.move) : `${bossName(d.boss)}: whole fight`;
}

const bossName = (id: LevelId) => (id === 'boss' ? 'The Director' : levelName(id));

export interface DrillGroup {
  title: string;
  drills: { label: string; drill: Drill }[];
}

/** Everything there is to practise of one kind: swarms and escorts by difficulty, boss patterns by boss. */
export function drillGroups(kind: DrillKind): DrillGroup[] {
  if (kind === 'boss') {
    return (['intro', ...DEPARTMENTS, 'boss'] as LevelId[]).map((boss) => ({
      title: bossName(boss),
      drills: [
        { label: 'Whole fight', drill: { kind, boss } },
        ...BOSS_MOVES[boss].map((m) => ({ label: capital(m.name), drill: { kind, boss, move: m.name } })),
      ],
    }));
  }
  const all: { rating: number; drill: Drill }[] =
    kind === 'swarm'
      ? SWARMS.map(({ rating, shape }) => ({ rating, drill: { kind, shape } }))
      : ESCORTS.map(({ rating, name }) => ({ rating, drill: { kind, name } }));
  return [...new Set(all.map((d) => d.rating))].map((rating) => ({
    title: `Difficulty ${rating}`,
    drills: all.filter((d) => d.rating === rating).map(({ drill }) => ({ label: drillName(drill), drill })),
  }));
}

/** Spawns the drill again and again, each time once the last is beaten (or has flown off). */
export function* drillScript(a: Arena, d: Drill, shield: DrillShield): ScriptGen {
  yield 30;
  for (;;) {
    a.caption(drillName(d).toUpperCase(), 90);
    spawnDrill(a, d, shield);
    for (let t = 0; a.enemyCount() > 0; t++) {
      if (t === LIMIT * 60 && d.kind !== 'boss') a.retreatAll();
      yield 1;
    }
    yield 90;
  }
}

function spawnDrill(a: Arena, d: Drill, shield: DrillShield): void {
  const r = a.rng;
  if (d.kind === 'boss') {
    // Any departments will do for the Director's shields.
    const from = r.int(0, DEPARTMENTS.length - 1);
    const departments = Array.from({ length: DEPARTMENTS_PER_RUN }, (_, i) => DEPARTMENTS[(from + i) % DEPARTMENTS.length]);
    const moves = d.move ? BOSS_MOVES[d.boss].filter((m) => m.name === d.move) : pickMoves(r, d.boss);
    spawnBoss(a, d.boss, departments, 1, moves);
    return;
  }
  const main = shield === 'random' ? one(r, SHIELD_IDS) : shield;
  const specials = main === 'plain' ? [] : [main];
  const swarm = d.kind === 'swarm' ? SWARMS.find((s) => s.shape === d.shape)! : null;
  const escort = d.kind === 'escort' ? ESCORTS.find((e) => e.name === d.name)! : undefined;
  const wave = makeWave((swarm ?? escort)!.rating, main, specials, swarm ? dressSwarm(r, swarm, main, specials) : undefined, escort);
  const enemies = a.build(() => wave.spawn(a));
  fitShields(enemies, WAVE_SHIELD);
  for (const e of enemies) a.spawn(e);
}

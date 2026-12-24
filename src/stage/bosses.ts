import { W } from '../config';
import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { BOSS_MOVES, MAX_LEVEL, type BossMove } from '../enemies/bossMoves';
import { byPhase, createEnemy, INVULNERABLE_TICKS, type Enemy, type Path } from '../enemies/enemy';
import { DEPARTMENTS, FEATURED, levelName, type Department, type LevelId, type Run } from '../run/run';
import { MODES } from '../run/modes';
import type { Regen, ShieldId } from '../shields/shields';
import type { Arena } from './arena';

/**
 * The boss that ends each level. A department's wears its featured shield, Procurement's
 * the Plain one, and the Director's those of the run's departments. Each fight draws
 * three of the boss's signature moves (enemies/bossMoves.ts), one for each shield bar.
 */

export const MOVES_PER_FIGHT = 3;

/** Shield in each bar. A department boss's grows with the department's place in the run (1 to 3). */
const PROCUREMENT_BARS = [120, 135, 150];
const DEPARTMENT_BARS = [280, 330, 420];
const DIRECTOR_BAR = 500;
/**
 * A Resilience bar is smaller, waits longer to heal and heals 2% a second, not the usual 15%:
 * it heals by a share of its whole, which on a boss is more than some weapons can drain.
 */
const HEALING_BAR = 0.85;
const HEALING: Regen = { delay: 120, perSecond: 0.02 };

/** Three different moves of this boss, in random order. */
export function pickMoves(r: Rng, id: LevelId): BossMove[] {
  const left = BOSS_MOVES[id].slice();
  return Array.from({ length: Math.min(MOVES_PER_FIGHT, left.length) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/**
 * How hard this run's boss at `at` fights: a department's by its place in the run, 1 to 3;
 * Procurement's and the Director's always 1. A harder game adds 1 or 2.
 */
export function bossLevel(run: Run, at = run.at): number {
  const place = (DEPARTMENTS as readonly LevelId[]).includes(run.route[at]) ? at : 1;
  return Math.min(MAX_LEVEL, place + MODES[run.mode].harder);
}

/** How a boss moves unless its attack says otherwise. */
const sway: Path = (t) => [W / 2 + 110 * Math.sin((t / 420) * Math.PI * 2), 130];

/** The shield of bar `i` (from 0). `departments` are the run's; `plain` is what Procurement's wears. */
function barShield(id: LevelId, i: number, departments: readonly Department[], plain: ShieldId): ShieldId {
  if (id === 'intro') return plain;
  return FEATURED[id === 'boss' ? departments[i % departments.length] : id];
}

function barSize(shield: ShieldId, id: LevelId, i: number, at: number): number {
  const bar = id === 'intro' ? PROCUREMENT_BARS[i] : id === 'boss' ? DIRECTOR_BAR : DEPARTMENT_BARS[at - 1];
  return shield === 'resilience' ? Math.round(bar * HEALING_BAR) : bar;
}

/**
 * Spawns a level's boss. `at` is a department's place in the run, 1 to 3 (it doesn't matter
 * for the others). `plain` is worn in place of Plain (see run/secrets.ts). `level` is how
 * hard its moves are (see bossLevel).
 */
export function spawnBoss(
  a: Arena,
  id: LevelId,
  departments: readonly Department[],
  at = 1,
  moves = pickMoves(a.rng, id),
  plain: ShieldId = 'plain',
  level = 1,
): Enemy {
  const boss = createEnemy({
    kind: 'boss',
    radius: 46,
    regen: HEALING,
    score: id === 'boss' ? 10000 : 5000,
    move: byPhase(moves.map((m) => m.path?.(a, level) ?? sway)),
    phases: moves.map((m, i) => {
      const shield = barShield(id, i, departments, plain);
      return { shield, max: barSize(shield, id, i, at), pattern: m.pattern(a, level) };
    }),
  });
  boss.shield.locked = INVULNERABLE_TICKS;
  return a.spawn(boss);
}

// ------------------------------------------------------------------ preview

/** What the preview shows: these bosses in turn, with all their moves or only one. */
export interface BossGallery {
  bosses: LevelId[];
  move?: string;
  /** How hard, from 1 to 5. */
  level?: number;
}

const slug = (name: string) => name.replaceAll(/[ ,]+/g, '-');

/**
 * Reads `?boss=legal` from the page URL (a department, `intro` or `boss`), or `?boss=all`.
 * `&move=fine-print` shows only that move, `&level=3` how it is at that level. Null without a boss.
 */
export function bossGalleryFromUrl(search: string): BossGallery | null {
  const q = new URLSearchParams(search);
  const boss = q.get('boss');
  const bosses = (['intro', ...DEPARTMENTS, 'boss'] as LevelId[]).filter((id) => boss === 'all' || id === boss);
  if (!bosses.length) return null;
  const move = bosses.flatMap((id) => BOSS_MOVES[id]).find((m) => slug(m.name) === q.get('move'))?.name;
  const asked = Number(q.get('level'));
  const level = asked >= 1 && asked <= MAX_LEVEL ? { level: Math.floor(asked) } : {};
  if (!move) return { bosses, ...level };
  return { bosses: bosses.filter((id) => BOSS_MOVES[id].some((m) => m.name === move)), move, ...level };
}

/** Preview: boss after boss, naming each move as it starts. */
export function* bossGallery(a: Arena, g: BossGallery): ScriptGen {
  for (let n = 0; ; n++) {
    const id = g.bosses[n % g.bosses.length];
    const moves = g.move ? BOSS_MOVES[id].filter((m) => m.name === g.move) : pickMoves(a.rng, id);
    // Any three departments will do for the Director's shields.
    const from = a.rng.int(0, DEPARTMENTS.length - 1);
    const boss = spawnBoss(a, id, [0, 1, 2].map((i) => DEPARTMENTS[(from + i) % DEPARTMENTS.length]), 1, moves, undefined, g.level);
    for (let named = -1; a.enemyCount() > 0; ) {
      if (boss.phase !== named) {
        named = boss.phase;
        a.caption(`${levelName(id).toUpperCase()}\n${moves[named].name}${g.level ? `\nlevel ${g.level}` : ''}`, 90);
      }
      yield 1;
    }
    yield 90;
  }
}

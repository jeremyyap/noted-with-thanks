import { W } from '../config';
import type { Rng } from '../core/rng';
import type { ScriptGen } from '../core/script';
import { BOSS_MOVES, type BossMove } from '../enemies/bossMoves';
import { createEnemy, enterHover, type Enemy } from '../enemies/enemy';
import { DEPARTMENTS, FEATURED, levelName, type Department, type LevelId } from '../run/run';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';

/**
 * The boss that ends each level. A department's wears its featured shield, Procurement's
 * the Plain one, and the Director's those of the run's departments. Each fight draws
 * three of the boss's signature moves (enemies/bossMoves.ts), one for each shield bar.
 */

export const MOVES_PER_FIGHT = 3;

/** Shield in each bar: enough to see each move out. */
const BAR = 220;
/** Less for Sustainability, whose shield heals by a share of its whole. */
const HEALING_BAR = 160;
const PROCUREMENT_BARS = [80, 100, 120];

/** Three different moves of this boss, in random order. */
export function pickMoves(r: Rng, id: LevelId): BossMove[] {
  const left = BOSS_MOVES[id].slice();
  return Array.from({ length: Math.min(MOVES_PER_FIGHT, left.length) }, () => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/** The shield of bar `i` (from 0). `departments` are the run's. */
function barShield(id: LevelId, i: number, departments: readonly Department[]): ShieldId {
  if (id === 'intro') return 'plain';
  return FEATURED[id === 'boss' ? departments[i % departments.length] : id];
}

function barSize(shield: ShieldId, id: LevelId, i: number): number {
  if (id === 'intro') return PROCUREMENT_BARS[i];
  return shield === 'resilience' ? HEALING_BAR : BAR;
}

export function spawnBoss(a: Arena, id: LevelId, departments: readonly Department[], moves = pickMoves(a.rng, id)): Enemy {
  return a.spawn(
    createEnemy({
      kind: 'boss',
      radius: 46,
      score: id === 'boss' ? 10000 : 5000,
      move: enterHover(W / 2, 130, 110, 420, 120),
      phases: moves.map((m, i) => {
        const shield = barShield(id, i, departments);
        return { shield, max: barSize(shield, id, i), pattern: m.pattern(a) };
      }),
    }),
  );
}

// ------------------------------------------------------------------ preview

/** What the preview shows: these bosses in turn, with all their moves or only one. */
export interface BossGallery {
  bosses: LevelId[];
  move?: string;
}

const slug = (name: string) => name.replaceAll(' ', '-');

/**
 * Reads `?boss=legal` from the page URL (a department, `intro` or `boss`), or `?boss=all`.
 * `&move=fine-print` shows only that move. Null without a boss.
 */
export function bossGalleryFromUrl(search: string): BossGallery | null {
  const q = new URLSearchParams(search);
  const boss = q.get('boss');
  const bosses = (['intro', ...DEPARTMENTS, 'boss'] as LevelId[]).filter((id) => boss === 'all' || id === boss);
  if (!bosses.length) return null;
  const move = bosses.flatMap((id) => BOSS_MOVES[id]).find((m) => slug(m.name) === q.get('move'))?.name;
  if (!move) return { bosses };
  return { bosses: bosses.filter((id) => BOSS_MOVES[id].some((m) => m.name === move)), move };
}

/** Preview: boss after boss, naming each move as it starts. */
export function* bossGallery(a: Arena, g: BossGallery): ScriptGen {
  for (let n = 0; ; n++) {
    const id = g.bosses[n % g.bosses.length];
    const moves = g.move ? BOSS_MOVES[id].filter((m) => m.name === g.move) : pickMoves(a.rng, id);
    // Any three departments will do for the Director's shields.
    const from = a.rng.int(0, DEPARTMENTS.length - 1);
    const boss = spawnBoss(a, id, [0, 1, 2].map((i) => DEPARTMENTS[(from + i) % DEPARTMENTS.length]), moves);
    for (let named = -1; a.enemyCount() > 0; ) {
      if (boss.phase !== named) {
        named = boss.phase;
        a.caption(`${levelName(id).toUpperCase()}\n${moves[named].name}`, 90);
      }
      yield 1;
    }
    yield 90;
  }
}

import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover } from '../enemies/enemy';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';

const SHIELD_TYPES: ShieldId[] = ['normal', 'amplify', 'burst'];

/** Reads `?practice=burst` (or normal / amplify) from the page URL. */
export function practiceShieldFromUrl(search: string): ShieldId | null {
  const v = new URLSearchParams(search).get('practice');
  return SHIELD_TYPES.includes(v as ShieldId) ? (v as ShieldId) : null;
}

/**
 * Practice: one slowly swaying enemy with the given shield and no attacks of its own,
 * so everything on screen comes from your shots. It respawns when destroyed.
 */
export function* practice(a: Arena, shield: ShieldId): ScriptGen {
  a.caption(`PRACTICE: ${shield.toUpperCase()} SHIELD\nonly your own shots come back`, 150);
  for (;;) {
    yield 60;
    a.spawn(createEnemy({ phases: [{ shield, max: 200 }], move: enterHover(W / 2, 160, 70, 360) }));
    while (a.enemyCount() > 0) yield 1;
  }
}

import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover } from '../enemies/enemy';
import { clusters, mines, sprinklers } from '../enemies/patterns';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';

const SHIELD_TYPES = Object.keys(SHIELDS) as ShieldId[];

/** Reads `?practice=blitz` (or any other shield id) from the page URL. */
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

/** Reads `?demo=emitters` from the page URL. */
export function demoFromUrl(search: string): 'emitters' | null {
  return new URLSearchParams(search).get('demo') === 'emitters' ? 'emitters' : null;
}

/**
 * Demo of bullets that fire bullets: one Alignment-shield enemy cycles through
 * sprinklers, mines and cluster shells, about 8 seconds each.
 */
export function* emitterDemo(a: Arena): ScriptGen {
  const demos = [
    { name: 'SPRINKLERS', pattern: sprinklers },
    { name: 'MINES', pattern: mines },
    { name: 'CLUSTER SHELLS', pattern: clusters },
  ];
  for (let i = 0; ; i = (i + 1) % demos.length) {
    const d = demos[i];
    a.caption(`DEMO: ${d.name}\nbullets that fire bullets`, 120);
    a.spawn(
      createEnemy({
        phases: [{ shield: 'alignment', max: 400, pattern: d.pattern(a) }],
        move: enterHover(W / 2, 140, 60, 420),
      }),
    );
    for (let t = 0; t < 480 && a.enemyCount() > 0; t++) yield 1;
    a.retreatAll();
    while (a.enemyCount() > 0) yield 1;
    yield 60;
  }
}

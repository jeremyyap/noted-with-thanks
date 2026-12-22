import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover, totalShield, type Phase } from '../enemies/enemy';
import { bossAmplify, bossBurst, bossMirror } from '../enemies/patterns';
import { difficultyOf, FEATURED, levelName, shieldsForWave, type Department, type LevelId, type Run } from '../run/run';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { pickWaves, type WaveRequest } from './waves';

/**
 * The run's levels: a short intro, one template for the seven departments, both made of
 * random waves (waves.ts), and a boss whose phases are the shields of the departments
 * you went through. Each ends with a.stageClear(). In the intro and
 * the departments, each section but the last ends with a.sectionClear(): in a run,
 * that section's email goes out, the reply comes, then a choice of cards.
 */

/** How much harder a level's later sections are than the level itself. */
const HARDER = 1;

/** Waits until every enemy is gone; after `limit` ticks the survivors fly off. */
function* waitClear(a: Arena, limit = 60 * 30): ScriptGen {
  let t = 0;
  while (a.enemyCount() > 0) {
    if (t++ === limit) a.retreatAll();
    yield 1;
  }
}

/**
 * A section of a level: its waves one after another (each waits until the last is
 * gone). Every wave is built up front so the game knows the section's whole shield,
 * and your email types out as that much is drained, however many waves it takes.
 */
function* section(a: Arena, waves: ((a: Arena) => void)[]): ScriptGen {
  const built = waves.map((w) => a.build(() => w(a)));
  a.beginSection(built.flat().reduce((t, e) => t + totalShield(e), 0));
  for (let i = 0; i < built.length; i++) {
    if (i > 0) yield 40;
    for (const e of built[i]) a.spawn(e);
    yield* waitClear(a);
  }
}

/** A section of random waves (see waves.ts), one for each request, all led by different formations. */
const randomSection = (a: Arena, reqs: WaveRequest[]) =>
  section(
    a,
    pickWaves(a.rng, reqs).map((w) => (arena) => w.spawn(arena)),
  );

/** A level's opening caption: "STAGE n" and its name, nothing more. */
function stageTitle(n: number, id: LevelId): string {
  return `STAGE ${n}\n${levelName(id).toUpperCase()}`;
}

function* intro(a: Arena, difficulty: number): ScriptGen {
  a.caption(stageTitle(1, 'intro'), 200);
  yield 120;
  // Every enemy wears the Plain shield: no shields are introduced yet.
  const waves = (lead: WaveRequest['lead'], ...difficulties: number[]): WaveRequest[] =>
    difficulties.map((d) => ({ difficulty: d, lead, shields: [] }));
  const harder = difficulty + HARDER;
  // 1. A few Plain shields.
  yield* randomSection(a, waves('squad', difficulty, difficulty, difficulty));
  a.sectionClear();
  yield 60;
  // 2. Swarms: three different formations, the last one harder.
  yield* randomSection(a, waves('swarm', difficulty, difficulty, harder));
  a.sectionClear();
  yield 60;
  // 3. A harder mix: swarms, some with an escort, and squads.
  yield* randomSection(a, waves(undefined, harder, harder, harder));
  a.sectionClear();
  yield 60;
  // 4. Procurement's sign-off: a boss with three Plain phases.
  a.caption('PROCUREMENT SIGN-OFF', 200);
  yield 120;
  yield* section(a, [
    () =>
      void a.spawn(
        createEnemy({
          kind: 'boss',
          radius: 46,
          score: 5000,
          move: enterHover(W / 2, 130, 110, 420, 120),
          phases: [
            { shield: 'plain', max: 80, pattern: bossMirror(a) },
            { shield: 'plain', max: 100, pattern: bossBurst(a) },
            { shield: 'plain', max: 120, pattern: bossAmplify(a) },
          ],
        }),
      ),
  ]);
}

/** Waves in each of a department's sections. */
const DEPARTMENT_WAVES = [3, 3, 3, 2];

/**
 * A department: section 1 introduces its featured shield, section 2 a secondary one
 * (see shieldsForWave), section 3 is harder, and so is section 4, the approval.
 */
function* department(a: Arena, run: Run, dept: Department): ScriptGen {
  a.caption(stageTitle(run.at + 1, dept), 200);
  yield 120;
  for (let s = 1; s <= DEPARTMENT_WAVES.length; s++) {
    if (s > 1) {
      a.sectionClear();
      yield 60;
    }
    const difficulty = difficultyOf(run) + (s > 2 ? HARDER : 0);
    yield* randomSection(
      a,
      Array.from({ length: DEPARTMENT_WAVES[s - 1] }, (_, i) => ({ difficulty, shields: shieldsForWave(run, s, i + 1) })),
    );
  }
}

const BOSS_PATTERN: Partial<Record<ShieldId, (a: Arena) => Phase['pattern']>> = {
  leverage: bossAmplify,
  blitz: bossBurst,
};

function* boss(a: Arena, departments: Department[], n: number): ScriptGen {
  a.caption(stageTitle(n, 'boss'), 200);
  yield 120;
  const phases: Phase[] = (['plain', ...departments.map((d) => FEATURED[d])] as ShieldId[]).map((shield) => ({
    shield,
    max: 120,
    pattern: (BOSS_PATTERN[shield] ?? bossMirror)(a),
  }));
  a.spawn(createEnemy({ kind: 'boss', radius: 46, score: 10000, move: enterHover(W / 2, 130, 110, 420, 120), phases }));
  yield* waitClear(a, Infinity);
}

/** The script for the level the run is at. */
export function* levelScript(a: Arena, run: Run): ScriptGen {
  yield 60;
  const id = run.route[run.at];
  if (id === 'intro') yield* intro(a, difficultyOf(run));
  else if (id === 'boss') yield* boss(a, run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss'), run.at + 1);
  else yield* department(a, run, id);
  yield 60;
  a.stageClear();
}

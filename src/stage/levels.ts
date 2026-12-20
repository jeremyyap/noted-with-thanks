import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover, totalShield, type Phase } from '../enemies/enemy';
import { FORMATION_IDS, spawnFormation, swarmAttack } from '../enemies/formations';
import { aimedVolley, bossAmplify, bossBurst, bossMirror, ringPulse, spiral } from '../enemies/patterns';
import { FEATURED, levelName, type Department, type LevelId } from '../run/run';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';

/**
 * Placeholder levels for the run skeleton: a short intro, one template for the seven
 * departments (each featuring its shield), and a boss whose phases are the shields of
 * the departments you went through. Each ends with a.stageClear(). In the intro and
 * the departments, each section but the last ends with a.sectionClear(): in a run,
 * that section's email goes out, the reply comes, then a choice of cards.
 */

/** Waits until every enemy is gone; after `limit` ticks the survivors fly off. */
function* waitClear(a: Arena, limit = 60 * 30): ScriptGen {
  let t = 0;
  while (a.enemyCount() > 0) {
    if (t++ === limit) a.retreatAll();
    yield 1;
  }
}

function grunt(a: Arena, shield: ShieldId, max: number, x: number, y: number, pattern: Phase['pattern']): void {
  a.spawn(
    createEnemy({
      phases: [{ shield, max, pattern }],
      move: enterHover(x, y, 24, 200 + a.rng.int(0, 120)),
    }),
  );
}

const aim = (a: Arena, every: number) => aimedVolley(a, { every, n: 1, spread: 0, speed: 2.6 });

/** One wave: spawns its enemies and waits until they are gone. */
type Wave = () => void;

/**
 * A section of a level: its waves one after another (each waits until the last is
 * gone). Every wave is built up front so the game knows the section's whole shield,
 * and your email types out as that much is drained, however many waves it takes.
 */
function* section(a: Arena, waves: Wave[]): ScriptGen {
  const built = waves.map((w) => a.build(w));
  a.beginSection(built.flat().reduce((t, e) => t + totalShield(e), 0));
  for (let i = 0; i < built.length; i++) {
    if (i > 0) yield 40;
    for (const e of built[i]) a.spawn(e);
    yield* waitClear(a);
  }
}

/** A swarm: a random formation with `core` shields at its core. */
function swarmWave(a: Arena, core: ShieldId): void {
  const id = FORMATION_IDS[a.rng.int(0, FORMATION_IDS.length - 1)];
  spawnFormation(a, id, { shieldFor: (m) => (m.core ? core : 'plain'), pattern: swarmAttack(a, id) });
}

const ring = (a: Arena) => ringPulse(a, { every: 110, n: 10, speed: 1.8 });
const spin = (a: Arena) => spiral(a, { arms: 2, every: 12, turn: 0.23, speed: 1.8 });

/** A level's opening caption: "STAGE n" and its name, nothing more. */
function stageTitle(n: number, id: LevelId): string {
  return `STAGE ${n}\n${levelName(id).toUpperCase()}`;
}

function* intro(a: Arena): ScriptGen {
  a.caption(stageTitle(1, 'intro'), 200);
  yield 120;
  // 1. A few Plain shields.
  yield* section(a, [
    () => {
      grunt(a, 'plain', 24, 140, 140, aim(a, 100));
      grunt(a, 'plain', 24, 340, 140, aim(a, 100));
    },
    () => {
      grunt(a, 'plain', 24, 100, 150, aim(a, 100));
      grunt(a, 'plain', 24, 240, 110, aim(a, 100));
      grunt(a, 'plain', 24, 380, 150, aim(a, 100));
    },
    () => {
      grunt(a, 'plain', 26, 130, 150, aim(a, 90));
      grunt(a, 'plain', 30, 350, 120, ring(a));
    },
  ]);
  a.sectionClear();
  yield 60;
  // 2. Swarms.
  yield* section(a, [() => swarmWave(a, 'plain'), () => swarmWave(a, 'plain'), () => swarmWave(a, 'plain')]);
  a.sectionClear();
  yield 60;
  // 3. A mix.
  yield* section(a, [
    () => {
      grunt(a, 'plain', 26, 100, 160, aim(a, 90));
      grunt(a, 'plain', 32, 240, 110, ring(a));
      grunt(a, 'plain', 26, 380, 160, aim(a, 90));
    },
    () => {
      grunt(a, 'plain', 28, 120, 120, ring(a));
      grunt(a, 'plain', 28, 360, 120, ring(a));
      grunt(a, 'plain', 24, 240, 180, aim(a, 90));
    },
    () => {
      grunt(a, 'plain', 26, 90, 170, aim(a, 90));
      grunt(a, 'plain', 32, 190, 110, ring(a));
      grunt(a, 'plain', 32, 290, 110, ring(a));
      grunt(a, 'plain', 26, 390, 170, aim(a, 90));
    },
  ]);
  a.sectionClear();
  yield 60;
  // 4. Procurement's sign-off: a boss with three Plain phases.
  a.caption('PROCUREMENT SIGN-OFF', 200);
  yield 120;
  yield* section(a, [
    () =>
      a.spawn(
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

function* department(a: Arena, dept: Department, n: number): ScriptGen {
  const d = FEATURED[dept];
  a.caption(stageTitle(n, dept), 200);
  yield 120;
  // 1. The shield on its own.
  yield* section(a, [
    () => {
      grunt(a, d, 30, 150, 130, ring(a));
      grunt(a, d, 30, 330, 130, aim(a, 100));
    },
    () => {
      grunt(a, d, 28, 100, 150, aim(a, 100));
      grunt(a, d, 30, 240, 110, ring(a));
      grunt(a, d, 28, 380, 150, aim(a, 100));
    },
    () => {
      grunt(a, d, 32, 140, 120, ring(a));
      grunt(a, d, 32, 340, 120, ring(a));
    },
  ]);
  a.sectionClear();
  yield 60;
  // 2. Swarms with it at the core.
  yield* section(a, [() => swarmWave(a, d), () => swarmWave(a, d), () => swarmWave(a, d)]);
  a.sectionClear();
  yield 60;
  // 3. Mixed with an Alignment enemy, which copies its neighbours' echoes.
  yield* section(a, [
    () => {
      grunt(a, d, 34, 110, 150, aim(a, 100));
      grunt(a, 'alignment', 26, 240, 110, spin(a));
      grunt(a, d, 34, 370, 150, aim(a, 100));
    },
    () => {
      grunt(a, d, 32, 150, 160, ring(a));
      grunt(a, 'alignment', 26, 240, 100, aim(a, 90));
      grunt(a, d, 32, 330, 160, ring(a));
    },
    () => {
      grunt(a, d, 34, 90, 160, aim(a, 100));
      grunt(a, d, 34, 390, 160, aim(a, 100));
      grunt(a, 'alignment', 26, 190, 110, spin(a));
      grunt(a, 'alignment', 26, 290, 110, spin(a));
    },
  ]);
  a.sectionClear();
  yield 60;
  // 4. The approval: a swarm and the shield's grunts at once.
  yield* section(a, [
    () => {
      swarmWave(a, d);
      grunt(a, d, 30, 120, 150, aim(a, 110));
      grunt(a, d, 30, 360, 150, aim(a, 110));
    },
    () => {
      swarmWave(a, d);
      grunt(a, d, 34, 240, 120, ring(a));
    },
  ]);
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

/** The script for one level of a run. `route` gives the boss its phases. */
export function* levelScript(a: Arena, id: LevelId, route: readonly LevelId[]): ScriptGen {
  yield 60;
  const n = route.indexOf(id) + 1;
  if (id === 'intro') yield* intro(a);
  else if (id === 'boss') yield* boss(a, route.filter((l): l is Department => l !== 'intro' && l !== 'boss'), n);
  else yield* department(a, id, n);
  yield 60;
  a.stageClear();
}

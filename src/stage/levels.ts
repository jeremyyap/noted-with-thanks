import type { ScriptGen } from '../core/script';
import { fitShields, replacePlain, totalShield } from '../enemies/enemy';
import { difficultyOf, FEATURED, levelName, shieldsForWave, type Department, type LevelId, type Run } from '../run/run';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { spawnBoss } from './bosses';
import { pickWaves, type WaveRequest } from './waves';

/**
 * The run's levels: a short intro and one template for the seven departments, both made of
 * random waves (waves.ts) and ending in a boss (bosses.ts), then the Director, a boss
 * whose phases are the shields of the departments you went through. Each ends with a.stageClear(). In the intro and
 * the departments, each section but the last ends with a.sectionClear(): in a run,
 * that section's email goes out, the reply comes, then a choice of cards.
 */

/** How much harder a level's later sections are than the level itself. */
const HARDER = 1;

/**
 * How long each level's waves last. These, and the bosses' bars (bosses.ts), are set for a
 * run of 20 to 25 minutes: waves of about 16 seconds in Procurement, growing to 26. The
 * shields grow faster than that, since your cards add damage as you go.
 */
interface Pace {
  /** The whole shield of each wave in sections 1, 2 and 3, whatever enemies it draws. */
  shield: readonly [number, number, number];
  /** Seconds before a wave's survivors fly off. */
  limit: number;
}

/** By place in the run: Procurement, then the three departments. */
export const PACE: readonly Pace[] = [
  { shield: [105, 120, 145], limit: 30 },
  { shield: [165, 185, 215], limit: 35 },
  { shield: [220, 240, 280], limit: 40 },
  { shield: [300, 335, 380], limit: 45 },
];

/** Seconds on the clock for each level's boss, by place in the run: only for the speed bonus, as bosses never leave. */
const BOSS_CLOCK = [45, 60, 70, 80, 90];

/** Waits until every enemy is gone; after `limit` ticks the survivors fly off. */
function* waitClear(a: Arena, limit = Infinity): ScriptGen {
  let t = 0;
  while (a.enemyCount() > 0) {
    if (t++ === limit) a.retreatAll();
    yield 1;
  }
}

/**
 * A section of a level: its waves one after another (each waits until the last is
 * gone). Every wave is built up front so the game knows the section's whole shield,
 * and your email types out as that much is drained, however many waves it takes. With a
 * `shield`, each wave's enemies are resized to have that much between them. `plain` is
 * worn in place of Plain, if given. `boss`: its place in the run, if the section is a boss.
 */
function* section(a: Arena, waves: ((a: Arena) => void)[], shield?: number, limit?: number, plain?: ShieldId, boss?: number): ScriptGen {
  const built = waves.map((w) => a.build(() => w(a)));
  if (plain) for (const e of built.flat()) replacePlain(e, plain);
  if (shield) for (const wave of built) fitShields(wave, shield);
  a.beginSection(built.flat().reduce((t, e) => t + totalShield(e), 0));
  for (let i = 0; i < built.length; i++) {
    if (i > 0) yield 40;
    for (const e of built[i]) a.spawn(e);
    if (boss !== undefined) a.beginWave(BOSS_CLOCK[boss] * 60, true);
    else a.beginWave(limit ?? 0);
    yield* waitClear(a, limit);
    // The end of a section clears the screen: let the last Blitz shield's burst play out first.
    if (i === built.length - 1) while (a.finalBursting()) yield 1;
    a.waveClear();
  }
}

/** Section `s` (from 1) of the level the run is at: random waves (see waves.ts), one for each request, all led by different formations. */
const randomSection = (a: Arena, run: Run, s: number, reqs: WaveRequest[]) =>
  section(
    a,
    pickWaves(a.rng, reqs).map((w) => (arena) => w.spawn(arena)),
    PACE[run.at].shield[s - 1],
    PACE[run.at].limit * 60,
    run.secret?.plain,
  );

/** The departments of the run, in order. */
const departmentsOf = (run: Run) => run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss');

/** A level's opening caption: "STAGE n" and its name, nothing more. */
function stageTitle(n: number, id: LevelId): string {
  return `STAGE ${n}\n${levelName(id).toUpperCase()}`;
}

/** Shown at the start of every run. */
const HOW_TO_PLAY = 'Shoot at enemies to deplete their shields.\nBut beware - they will shoot back!';

/** Shown before the first wave with each special shield. Lines are broken by hand to fit phones: at most 46 characters. */
export const SHIELD_INTRO: Record<Exclude<ShieldId, 'plain'>, string> = {
  leverage: 'Red shields hit back harder.\nTheir pushback is bigger and faster!',
  resilience: 'Green shields heal when you leave them alone.\nKeep shooting until they break!',
  granularity: 'Yellow shields split every shot\ninto five slow bullets. Mind the clutter!',
  synergy: 'Violet shields protect enemies near them.\nBreak them first!',
  alignment: 'Indigo shields copy the pushback\nof enemies near them. Break them early!',
  blitz: 'Blue shields store up your hits,\nthen release them all in one burst!',
  disruption: 'Orange shields let your shots through.\nWatch your back - they return from below!',
};

/** Shows a message long enough to read before the next wave comes. */
function* explain(a: Arena, text: string): ScriptGen {
  a.caption(text, 240);
  yield 210;
}

/** Introduces a shield before the first wave with it. */
const introduce = (a: Arena, shield: Exclude<ShieldId, 'plain'>) =>
  explain(a, `NEW SHIELD: ${SHIELDS[shield].name.toUpperCase()}\n${SHIELD_INTRO[shield]}`);

function* intro(a: Arena, run: Run): ScriptGen {
  const difficulty = difficultyOf(run);
  a.caption(stageTitle(1, 'intro'), 120);
  yield 120;
  yield* explain(a, HOW_TO_PLAY);
  // Every enemy wears the Plain shield: no shields are introduced yet, unless a secret seed put one in its place.
  const plain = run.secret?.plain;
  if (plain && plain !== 'plain') yield* introduce(a, plain);
  const waves = (lead: WaveRequest['lead'], ...difficulties: number[]): WaveRequest[] =>
    difficulties.map((d) => ({ difficulty: d, lead, shields: [] }));
  const harder = difficulty + HARDER;
  // 1. A few Plain shields.
  yield* randomSection(a, run, 1, waves('squad', difficulty, difficulty, difficulty));
  a.sectionClear();
  yield 60;
  // 2. Swarms: three different formations, the last one harder.
  yield* randomSection(a, run, 2, waves('swarm', difficulty, difficulty, harder));
  a.sectionClear();
  yield 60;
  // 3. A harder mix: swarms, some with an escort, and squads.
  yield* randomSection(a, run, 3, waves(undefined, harder, harder, harder));
  a.sectionClear();
  yield 60;
  // 4. Procurement's sign-off: its boss.
  yield* bossSection(a, run, 'PROCUREMENT SIGN-OFF');
}

/** A level's last section: its boss, on its own. */
function* bossSection(a: Arena, run: Run, title: string): ScriptGen {
  a.caption(title, 200);
  yield 120;
  yield* section(a, [() => void spawnBoss(a, run.route[run.at], departmentsOf(run), run.at, undefined, run.secret?.plain)], undefined, undefined, undefined, run.at);
}

/** Waves in each of a department's sections before its boss. */
const DEPARTMENT_WAVES = [3, 3, 3];

/**
 * A department: section 1 introduces its featured shield, section 2 a secondary one
 * (see shieldsForWave), section 3 is harder, and section 4, the approval, is the boss.
 */
function* department(a: Arena, run: Run, dept: Department): ScriptGen {
  a.caption(stageTitle(run.at + 1, dept), 120);
  yield 120;
  for (let s = 1; s <= DEPARTMENT_WAVES.length; s++) {
    if (s > 1) {
      a.sectionClear();
      yield 60;
    }
    const shield = [FEATURED[dept], run.secondary[dept]][s - 1];
    if (shield && shield !== 'plain' && shield !== run.secret?.plain) yield* introduce(a, shield);
    const difficulty = difficultyOf(run) + (s > 2 ? HARDER : 0);
    yield* randomSection(
      a,
      run,
      s,
      Array.from({ length: DEPARTMENT_WAVES[s - 1] }, (_, i) => ({ difficulty, shields: shieldsForWave(run, s, i + 1) })),
    );
  }
  a.sectionClear();
  yield 60;
  yield* bossSection(a, run, `${levelName(dept).toUpperCase()}\nAPPROVAL`);
}

function* boss(a: Arena, run: Run): ScriptGen {
  a.caption(stageTitle(run.at + 1, 'boss'), 200);
  yield 120;
  spawnBoss(a, 'boss', departmentsOf(run));
  a.beginWave(BOSS_CLOCK[run.at] * 60, true);
  yield* waitClear(a);
  a.waveClear();
}

/** The script for the level the run is at. */
export function* levelScript(a: Arena, run: Run): ScriptGen {
  yield 60;
  const id = run.route[run.at];
  if (id === 'intro') yield* intro(a, run);
  else if (id === 'boss') yield* boss(a, run);
  else yield* department(a, run, id);
  yield 60;
  a.stageClear();
}

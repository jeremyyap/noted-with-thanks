import type { ScriptGen } from '../core/script';
import { fitShields, replacePlain, totalShield } from '../enemies/enemy';
import { FEATURED, levelName, shieldsForWave, waveDifficulties, type Department, type LevelId, type Run } from '../run/run';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import { bossLevel, spawnBoss } from './bosses';
import { NEEDS_SWARM, pickWaves, type WaveRequest } from './waves';

/**
 * The run's levels: a short intro and one template for the seven departments, both made of
 * random waves (waves.ts) and ending in a boss (bosses.ts), then the Director, a boss
 * whose phases are the shields of the departments you went through. Each ends with a.stageClear(). In the intro and
 * the departments, each section but the last ends with a.sectionClear(): in a run,
 * that section's email goes out, the reply comes, then a choice of cards.
 */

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

/** Sections of waves in each level, before its boss. */
const SECTIONS = 3;

/** Seconds on the clock for each level's boss, by place in the run, 15 of them for when it can't be hurt: only for the speed bonus, as bosses never leave. */
const BOSS_CLOCK = [60, 75, 85, 95, 105];

/** The same in ticks. Waiting a boss out earns no speed bonus. */
const bossClock = (run: Run) => (run.secret?.waitOut ? 0 : BOSS_CLOCK[run.at] * 60);

/**
 * Waits until every enemy is gone; after `limit` ticks the survivors fly off. With a secret seed
 * that has you wait them out, their shields run down by themselves instead, a boss's one by one.
 */
function* waitClear(a: Arena, run: Run, limit = Infinity): ScriptGen {
  let t = 0;
  const waitOut = (run.secret?.waitOut ?? 0) * 60;
  while (waitOut && a.enemyCount() > 0) {
    t++;
    a.runDown(1 - (t % waitOut || waitOut) / waitOut);
    yield 1;
  }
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
 * worn in place of Plain, if given. `boss`: the section is a boss.
 */
function* section(a: Arena, run: Run, waves: ((a: Arena) => void)[], shield?: number, limit?: number, plain?: ShieldId, boss = false): ScriptGen {
  const built = waves.map((w) => a.build(() => w(a)));
  if (plain) for (const e of built.flat()) replacePlain(e, plain);
  if (shield) for (const wave of built) fitShields(wave, shield);
  a.beginSection(built.flat().reduce((t, e) => t + totalShield(e), 0));
  for (let i = 0; i < built.length; i++) {
    if (i > 0) yield 40;
    for (const e of built[i]) a.spawn(e);
    if (boss) a.beginWave(bossClock(run), true);
    else a.beginWave(run.secret?.waitOut ? 0 : (limit ?? 0));
    yield* waitClear(a, run, limit);
    // The end of a section clears the screen: let the last Blitz shield's burst play out first.
    if (i === built.length - 1) while (a.finalBursting()) yield 1;
    a.waveClear();
  }
}

/** Section `s` (from 1) of the level the run is at: random waves (see waves.ts), one for each request, all made of different formations. */
const randomSection = (a: Arena, run: Run, s: number, reqs: WaveRequest[]) => {
  // A secret seed can put a shield that needs a swarm in place of Plain, which any wave may have.
  const plain = run.secret?.plain;
  const allowed = plain && NEEDS_SWARM.includes(plain) ? reqs.map((q) => ({ ...q, squadsOnly: false })) : reqs;
  return section(
    a,
    run,
    pickWaves(a.rng, allowed).map((w) => (arena) => w.spawn(arena)),
    PACE[run.at].shield[s - 1],
    PACE[run.at].limit * 60,
    plain,
  );
};

/** The departments of the run, in order. */
const departmentsOf = (run: Run) => run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss');

/** A level's opening caption: "STAGE n" and its name, nothing more. */
function stageTitle(n: number, id: LevelId): string {
  return `STAGE ${n}\n${levelName(id).toUpperCase()}`;
}

/** Shown at the start of every run. */
const HOW_TO_PLAY = 'Shoot at enemies to deplete their shields.\nBut beware - they will shoot back!';
/** Instead, when you have nothing to shoot with. */
const HOW_TO_WAIT = "You can't fire. Dodge until\ntheir shields run out!";

/** Shown before the first wave with each special shield. Lines are broken by hand to fit phones: at most 46 characters. */
export const SHIELD_INTRO: Record<Exclude<ShieldId, 'plain'>, string> = {
  leverage: 'Red shields hit back harder.\nTheir pushback is bigger and faster!',
  resilience: 'Green shields heal when left alone, and slowly\nheal enemies near them. Break them early!',
  granularity: 'Yellow shields split every shot\ninto three slow bullets. Mind the clutter!',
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
  a.caption(stageTitle(1, 'intro'), 120);
  yield 120;
  yield* explain(a, run.secret?.waitOut ? HOW_TO_WAIT : HOW_TO_PLAY);
  // Every enemy wears the Plain shield: no shields are introduced yet, unless a secret seed put one in its place.
  const plain = run.secret?.plain;
  if (plain && plain !== 'plain') yield* introduce(a, plain);
  // 1 to 3. Random waves, all Plain.
  for (let s = 1; s <= SECTIONS; s++) {
    yield* randomSection(a, run, s, waveDifficulties(run, s).map((difficulty) => ({ difficulty, shields: [] })));
    a.sectionClear();
    yield 60;
  }
  // 4. Procurement's sign-off: its boss.
  yield* bossSection(a, run, 'PROCUREMENT SIGN-OFF');
}

/** A level's last section: its boss, on its own. */
function* bossSection(a: Arena, run: Run, title: string): ScriptGen {
  a.caption(title, 200);
  yield 120;
  yield* section(a, run, [() => void spawnBoss(a, run.route[run.at], departmentsOf(run), run.at, undefined, run.secret?.plain, bossLevel(run))], undefined, undefined, undefined, true);
}

/**
 * A department: section 1 introduces its featured shield, section 2 a secondary one
 * (see shieldsForWave), each with an easier first wave, section 3 adds nothing new, and
 * section 4, the approval, is the boss.
 */
function* department(a: Arena, run: Run, dept: Department): ScriptGen {
  a.caption(stageTitle(run.at + 1, dept), 120);
  yield 120;
  for (let s = 1; s <= SECTIONS; s++) {
    if (s > 1) {
      a.sectionClear();
      yield 60;
    }
    const shield = [FEATURED[dept], run.secondary[dept]][s - 1];
    // What a shield does only matters if you shoot at it.
    if (shield && shield !== 'plain' && shield !== run.secret?.plain && !run.secret?.waitOut) yield* introduce(a, shield);
    yield* randomSection(
      a,
      run,
      s,
      waveDifficulties(run, s).map((difficulty, i) => ({ difficulty, shields: shieldsForWave(run, s, i + 1) })),
    );
  }
  a.sectionClear();
  yield 60;
  yield* bossSection(a, run, `${levelName(dept).toUpperCase()}\nAPPROVAL`);
}

function* boss(a: Arena, run: Run): ScriptGen {
  a.caption(stageTitle(run.at + 1, 'boss'), 200);
  yield 120;
  spawnBoss(a, 'boss', departmentsOf(run), undefined, undefined, undefined, bossLevel(run));
  a.beginWave(bossClock(run), true);
  yield* waitClear(a, run);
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

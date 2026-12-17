import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, crossing, enterHover, type Phase } from '../enemies/enemy';
import { aimedVolley, bossAmplify, bossBurst, bossMirror, dropper, ringPulse, spiral } from '../enemies/patterns';
import type { ShieldId } from '../shields/shields';
import type { Arena } from './arena';

/**
 * Waits until every enemy is gone. If `limit` ticks pass first, the survivors fly off
 * so waves never pile up on top of each other.
 */
function* waitClear(a: Arena, limit = Infinity): ScriptGen {
  let t = 0;
  while (a.enemyCount() > 0) {
    if (t++ === limit) a.retreatAll();
    yield 1;
  }
}

function grunt(a: Arena, shield: ShieldId, max: number, x: number, y: number, pattern: Phase['pattern'], sway = 24) {
  return a.spawn(
    createEnemy({
      phases: [{ shield, max, pattern }],
      move: enterHover(x, y, sway, 200 + a.rng.int(0, 120)),
    }),
  );
}

function passer(a: Arena, shield: ShieldId, x0: number, vx: number, delay: number) {
  return a.spawn(
    createEnemy({
      phases: [{ shield, max: 10, pattern: dropper(a, { every: 50, speed: 3 }) }],
      move: crossing(x0, -30 - delay * 1.4, vx, 1.4),
      leaves: true,
      score: 200,
    }),
  );
}

/**
 * Stage 1. Each section introduces one idea, then mixes it with the earlier ones:
 * alignment → leverage → blitz → wind → the Warden (a boss that changes shield each phase).
 */
export function* stage1(a: Arena): ScriptGen {
  yield 60;

  // 1. Alignment shields --------------------------------------------------------
  a.caption('ALIGNMENT SHIELD\nyour shots fall straight back down\nfire from an angle, then step aside');
  yield 90;
  const aim = (every: number) => aimedVolley(a, { every, n: 1, spread: 0, speed: 2.6 });
  grunt(a, 'alignment', 24, 120, 140, aim(100));
  grunt(a, 'alignment', 24, 360, 140, aim(100));
  yield* waitClear(a, 60 * 25);
  for (let i = 0; i < 6; i++) {
    passer(a, 'alignment', i % 2 ? W + 20 : -20, i % 2 ? -1.6 : 1.6, i * 30);
  }
  grunt(a, 'alignment', 30, 240, 120, aimedVolley(a, { every: 80, n: 3, spread: 0.4, speed: 2.4 }));
  yield* waitClear(a, 60 * 30);
  yield 60;

  // 2. Leverage shields -------------------------------------------------------
  a.caption('LEVERAGE SHIELD\nechoes come back bigger and faster\nthin shots make small echoes');
  yield 90;
  grunt(a, 'leverage', 30, 150, 130, ringPulse(a, { every: 110, n: 10, speed: 1.8 }));
  grunt(a, 'leverage', 30, 330, 130, ringPulse(a, { every: 110, n: 10, speed: 1.8 }));
  yield* waitClear(a, 60 * 25);
  grunt(a, 'alignment', 26, 90, 170, aim(90));
  grunt(a, 'leverage', 34, 240, 110, ringPulse(a, { every: 100, n: 12, speed: 1.9 }));
  grunt(a, 'alignment', 26, 390, 170, aim(90));
  yield* waitClear(a, 60 * 30);
  yield 60;

  // 3. Blitz shields ---------------------------------------------------------
  a.caption('BLITZ SHIELD\nswallows your hits, then bursts\nthe ring copies the shot that set it off');
  yield 90;
  grunt(a, 'blitz', 48, 240, 140, spiral(a, { arms: 2, every: 9, turn: 0.23, speed: 1.9 }), 60);
  yield* waitClear(a, 60 * 25);
  grunt(a, 'blitz', 40, 110, 150, aim(110));
  grunt(a, 'leverage', 30, 240, 100, ringPulse(a, { every: 120, n: 10, speed: 1.8 }));
  grunt(a, 'blitz', 40, 370, 150, aim(110));
  yield* waitClear(a, 60 * 30);
  yield 60;

  // 4. Wind ------------------------------------------------------------------
  a.caption('CROSSWIND\nheavy shots and their echoes drift\nwatch the gauge, top right');
  a.wind.set(1.3, 0, 120);
  yield 120;
  grunt(a, 'alignment', 26, 100, 150, aim(90));
  grunt(a, 'blitz', 40, 240, 110, ringPulse(a, { every: 120, n: 10, speed: 1.7 }));
  grunt(a, 'leverage', 30, 380, 150, aim(90));
  for (let t = 0; a.enemyCount() > 0; t++) {
    if (t === 60 * 35) a.retreatAll();
    if (t === 300) a.wind.set(-1.3, 0, 150);
    if (t === 600) a.wind.set(1.0, 0, 150);
    if (t > 0 && t % 420 === 0) a.wind.gust(a.wind.x > 0 ? 1.2 : -1.2, 70);
    yield 1;
  }
  a.wind.set(0.4, 0, 120);
  yield 120;

  // 5. The Warden ------------------------------------------------------------
  a.caption('THE WARDEN\nits shield changes each phase\nswitch weapons to match', 200);
  yield 120;
  a.spawn(
    createEnemy({
      kind: 'boss',
      radius: 46,
      score: 10000,
      move: enterHover(W / 2, 130, 110, 420, 120),
      phases: [
        { shield: 'alignment', max: 110, pattern: bossMirror(a) },
        { shield: 'leverage', max: 110, pattern: bossAmplify(a) },
        { shield: 'blitz', max: 150, pattern: bossBurst(a) },
      ],
    }),
  );
  yield* waitClear(a);
  a.wind.set(0, 0, 60);
  yield 90;
  a.stageClear();
}

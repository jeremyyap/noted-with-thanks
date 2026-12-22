import { describe, expect, it } from 'vitest';
import type { Arena } from '../src/stage/arena';
import { fire } from '../src/enemies/patterns';
import { createEnemy } from '../src/enemies/enemy';
import { FORMATIONS } from '../src/stage/waves';
import { dodge } from './dodge';

/** Of the places the bot could go, the share clear for the next second: at the worst moment, and 95% of the time. */
const LEAST_ROOM = 0.2;
const USUAL_ROOM = 0.33;

describe('safe space: every formation, against a bot that only dodges', () => {
  it.each(FORMATIONS.map((f) => [f.name, f] as const))('%s', (_, f) => {
    for (const seed of [1, 2]) {
      const r = dodge((a) => f.spawn(a, f.shields[0]), seed, 18);
      expect(r.hits).toBe(0);
      expect(r.room).toBeGreaterThanOrEqual(LEAST_ROOM);
      expect(r.usualRoom).toBeGreaterThanOrEqual(USUAL_ROOM);
    }
  });

  it('would notice a wave with nowhere to go', () => {
    const wall = (a: Arena) =>
      a.spawn(
        createEnemy({
          phases: [
            {
              shield: 'plain',
              max: 10,
              pattern: () =>
                (function* () {
                  for (;;) {
                    for (let x = 5; x < 480; x += 10) fire(a, x, 0, Math.PI / 2, 3);
                    yield 60;
                  }
                })(),
            },
          ],
          move: (e) => (e.x = e.y = 50),
        }),
      );
    const r = dodge(wall, 1, 18);
    expect(r.hits).toBeGreaterThan(0);
  });
});

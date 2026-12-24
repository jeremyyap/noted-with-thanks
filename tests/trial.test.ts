import { describe, expect, it } from 'vitest';
import { stepEmitter } from '../src/bullets/emitter';
import { bounceEdges, steerToward, stepBullet, stepReturn } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import { H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import { fire, type ShotStyle } from '../src/enemies/patterns';
import { makeShield, SHIELDS } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { trialEchoScale, trialFromUrl } from '../src/stage/trial';
import { WEAPONS } from '../src/weapons/weapons';

const PLAYER = { x: 300, y: 560 };

/** Fires one shot at a pace and follows everything it becomes for `ticks`, as the game does. Returns where each bullet is after each tick. */
function fly(pace: number, st: ShotStyle, ticks: number, speed = 2) {
  const pool = new BulletPool(256);
  pool.enemyPace = pace;
  fire({ pool, rng: new Rng(1), player: PLAYER } as unknown as Arena, 200, 100, 1, speed, st);
  const log: { x: number; y: number }[][] = [];
  for (let t = 0; t < ticks; t++) {
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      if (b.homeDist > 0) steerToward(b, PLAYER.x + b.homeDX, PLAYER.y);
      if (b.motion === 'return' && b.anchor && stepReturn(b, b.anchorX, b.anchorY)) {
        pool.release(b);
        continue;
      }
      stepBullet(b);
      bounceEdges(b, W, H);
      if (b.emit && stepEmitter(b, pool, PLAYER)) pool.release(b);
    }
    log.push(pool.active.slice(0, pool.count).map(({ x, y }) => ({ x, y })));
  }
  return log;
}

describe('slower enemy bullets', () => {
  const shots: [string, ShotStyle, number?][] = [
    ['straight', {}],
    ['weaving', { motion: 'sine', amp: 3.2, freq: 0.05, phase: 1 }],
    ['speeding up', { motion: 'accel', accel: 0.012, maxSpeed: 1.8 }, 0.4],
    ['falling and bouncing', { motion: 'boomerang', accel: 0.025, bounciness: 0.6, bounces: 3, radius: 10 }],
    ['gliding to a stop', { motion: 'brake', accel: 0.02 }, 6],
    ['bursting out, then drifting', { motion: 'brake', accel: 0.06, maxSpeed: 1.1 }, 6.5],
    ['swirling out', { motion: 'swirl', accel: 0.06, maxSpeed: 1.1, amp: 0.7 }, 6.5],
    ['swelling out and back', { motion: 'tide', phase: 1, amp: 410, freq: Math.PI / 540, accel: 0.002 }],
    ['returning', { motion: 'return', accel: 0.0098, maxSpeed: 1.6 }, 3.5],
    ['homing', { turnRadius: 158.3, homeDist: 400 }],
    ['waiting first', { hold: 60, motion: 'accel', accel: 0.015, maxSpeed: 1.6 }, 0.3],
    ['splitting', { emit: { shape: 'forward', count: 3, spread: 1.5, every: 100, times: 1, popAfter: true, child: { speed: 1.9 } } }],
    ['sprinkling', { emit: { shape: 'ring', count: 6, every: 80, times: 0, turn: 0.3, child: { speed: 1.5 } } }],
  ];
  it.each(shots)('%s: the same path, taking a quarter longer', (name, st, speed) => {
    const usual = fly(1, st, 400, speed);
    const slow = fly(0.8, st, 500, speed);
    for (let t = 40; t <= 400; t += 40) {
      const [was, now] = [usual[t - 1], slow[t * 1.25 - 1]];
      // A bullet let go on the very tick we look may differ by one tick; look at those there in both.
      expect(Math.abs(was.length - now.length)).toBeLessThanOrEqual(6);
      // One that returns turns round at a set speed, so a slower one does so a few px sooner.
      // One that swirls winds fastest at the very start, where a few shorter steps come out a little further round.
      for (let i = 0; i < Math.min(was.length, now.length); i++) {
        expect(Math.hypot(was[i].x - now[i].x, was[i].y - now[i].y)).toBeLessThan(name === 'returning' || name === 'swirling out' ? 18 : 7);
      }
    }
  });
});

describe('the trial in the page address', () => {
  it('is off unless asked for, and each speed can be tried alone', () => {
    expect(trialFromUrl('')).toBeNull();
    expect(trialFromUrl('?boss=all')).toBeNull();
    expect(trialFromUrl('?bullets=x')).toBeNull();
    expect(trialEchoScale(null)).toBe(1);
    expect(trialFromUrl('?boss=all&bullets=100&pushback=40')).toEqual({ bullets: 1, pushback: 0.4 });
    expect(trialFromUrl('?bullets=60')).toEqual({ bullets: 0.6, pushback: 0.3 });
    // The usual speeds.
    expect(trialFromUrl('?bullets=80&pushback=30')).toBeNull();
  });

  it("pushback flies at the share asked for of its shot's speed, for every weapon that fires bullets", () => {
    for (const w of WEAPONS) {
      const pool = new BulletPool(64);
      w.fire({ x: 240, y: 500, focus: false, pool, power: 1, size: 1 });
      const b = pool.active.slice(0, pool.count).find((s) => !s.drainOnly);
      if (!b) continue; // Stream: a beam
      const shot = b.speed();
      const ctx = { pool, rng: new Rng(1), target: PLAYER, echoScale: trialEchoScale(trialFromUrl('?pushback=40')) };
      SHIELDS.plain.onHit(makeShield('plain', 50, 22), b, 240, 100, ctx);
      expect(b.speed(), w.id).toBeCloseTo(shot * 0.4);
    }
  });
});

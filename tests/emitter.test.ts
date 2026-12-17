import { describe, expect, it } from 'vitest';
import { armEmitter, stepEmitter, type EmitterSpec } from '../src/bullets/emitter';
import { stepBullet } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';

const TARGET = { x: 200, y: 500 };
const CALM = { x: 0, y: 0 };

function parent(pool: BulletPool, spec: EmitterSpec) {
  const b = pool.alloc()!;
  b.x = 200;
  b.y = 100;
  b.tint = 0x123456;
  b.faction = 'enemy';
  armEmitter(b, spec);
  return b;
}

/** Runs `ticks` ticks of the emitter on one bullet; returns the tick (1-based) it popped, or 0. */
function run(b: ReturnType<typeof parent>, pool: BulletPool, ticks: number): number {
  for (let t = 1; t <= ticks; t++) if (stepEmitter(b, pool, TARGET)) return t;
  return 0;
}

describe('emitters', () => {
  it('fires a ring every `every` ticks, starting after the delay', () => {
    const pool = new BulletPool(256);
    const b = parent(pool, { shape: 'ring', count: 8, delay: 10, every: 5, times: 3, child: { speed: 2 } });
    run(b, pool, 9);
    expect(pool.count).toBe(1);
    run(b, pool, 1);
    expect(pool.count).toBe(1 + 8);
    run(b, pool, 100);
    expect(pool.count).toBe(1 + 3 * 8);
    expect(b.emit).toBeNull(); // spent, but the parent stays
  });

  it('gives children the parent position, colour and faction unless overridden', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'ring', count: 4, every: 1, times: 1, child: { speed: 3, radius: 2 } });
    run(b, pool, 1);
    for (const c of pool.active.slice(1, pool.count)) {
      expect([c.x, c.y]).toEqual([b.x, b.y]);
      expect(c.tint).toBe(0x123456);
      expect(c.faction).toBe('enemy');
      expect(c.radius).toBe(2);
      expect(c.speed()).toBeCloseTo(3);
    }
  });

  it('turns each ring by `turn`', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'ring', count: 1, every: 1, times: 2, turn: 0.5, child: { speed: 1 } });
    run(b, pool, 2);
    const [first, second] = pool.active.slice(1, 3).map((c) => Math.atan2(c.vy, c.vx));
    expect(second - first).toBeCloseTo(0.5);
  });

  it('aims a fan at the target', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'aimed', count: 3, spread: 0.4, every: 1, times: 1, child: { speed: 2 } });
    run(b, pool, 1);
    const aim = Math.atan2(TARGET.y - b.y, TARGET.x - b.x);
    const angles = pool.active.slice(1, 4).map((c) => Math.atan2(c.vy, c.vx)).sort((x, y) => x - y);
    expect(angles[0]).toBeCloseTo(aim - 0.2);
    expect(angles[1]).toBeCloseTo(aim);
    expect(angles[2]).toBeCloseTo(aim + 0.2);
  });

  it('fires a forward fan along the parent heading', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'forward', count: 3, spread: 0.4, every: 1, times: 1, child: { speed: 2, power: 1.5 } });
    b.vx = 0;
    b.vy = -5; // heading straight up
    run(b, pool, 1);
    const kids = pool.active.slice(1, 4);
    const angles = kids.map((c) => Math.atan2(c.vy, c.vx)).sort((x, y) => x - y);
    expect(angles[1]).toBeCloseTo(-Math.PI / 2);
    expect(angles[2] - angles[0]).toBeCloseTo(0.4);
    expect(kids.every((c) => c.power === 1.5)).toBe(true);
  });

  it('pops the parent after its last volley when popAfter is set', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'ring', count: 6, every: 20, times: 1, popAfter: true, child: { speed: 1 } });
    expect(run(b, pool, 50)).toBe(20);
  });

  it('lets children carry emitters of their own (nested splits)', () => {
    const pool = new BulletPool(256);
    const b = parent(pool, {
      shape: 'ring',
      count: 4,
      every: 5,
      times: 1,
      popAfter: true,
      child: { speed: 1, emit: { shape: 'aimed', count: 3, spread: 0.3, every: 5, times: 1, popAfter: true, child: { speed: 2 } } },
    });
    // Drive the whole pool like the game does, releasing popped bullets.
    for (let t = 0; t < 20; t++) {
      for (let i = pool.count - 1; i >= 0; i--) {
        const x = pool.active[i];
        stepBullet(x, CALM);
        if (x.emit && stepEmitter(x, pool, TARGET)) pool.release(x);
      }
    }
    // Only the 12 grandchildren remain: the parent and its 4 children all popped.
    expect(b.emit).toBeNull();
    expect(pool.count).toBe(4 * 3);
    expect(pool.active.slice(0, pool.count).every((x) => x.emit === null)).toBe(true);
  });

  it('keeps firing forever with times 0', () => {
    const pool = new BulletPool(1024);
    const b = parent(pool, { shape: 'ring', count: 2, every: 3, times: 0, child: { speed: 1 } });
    run(b, pool, 300);
    expect(pool.count).toBe(1 + 2 * 100);
    expect(b.emit).not.toBeNull();
  });

  it('brake motion glides a bullet to a near stop', () => {
    const pool = new BulletPool(4);
    const b = pool.alloc()!;
    b.vx = 4;
    b.motion = 'brake';
    b.accel = 0.05;
    for (let t = 0; t < 120; t++) stepBullet(b, CALM);
    expect(b.speed()).toBeLessThan(0.01);
    expect(b.x).toBeLessThan(4 / 0.05 + 1); // total travel is bounded
  });

  it('fires nothing while off screen, but still counts volleys and pops', () => {
    const pool = new BulletPool(64);
    const b = parent(pool, { shape: 'ring', count: 6, every: 5, times: 2, popAfter: true, child: { speed: 1 } });
    b.y = -20; // just above the screen
    expect(run(b, pool, 5)).toBe(0);
    expect(pool.count).toBe(1);
    b.y = 100; // back on screen for the second volley
    expect(run(b, pool, 5)).toBe(5);
    expect(pool.count).toBe(1 + 6);
  });

  it('resets emitter state when a slot is reused', () => {
    const pool = new BulletPool(4);
    const b = parent(pool, { shape: 'ring', count: 1, every: 1, times: 0, child: { speed: 1 } });
    pool.release(b);
    const again = pool.alloc()!;
    expect(again.emit).toBeNull();
  });
});

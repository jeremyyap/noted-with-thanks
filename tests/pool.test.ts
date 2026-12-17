import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';

describe('BulletPool', () => {
  it('allocates up to capacity, then returns null', () => {
    const pool = new BulletPool(3);
    expect(pool.alloc()).not.toBeNull();
    expect(pool.alloc()).not.toBeNull();
    expect(pool.alloc()).not.toBeNull();
    expect(pool.alloc()).toBeNull();
    expect(pool.count).toBe(3);
  });

  it('keeps the active list consistent through swap-removes and reuse', () => {
    const pool = new BulletPool(64);
    const live = new Set<number>();
    for (let round = 0; round < 500; round++) {
      if (round % 3 !== 2 || pool.count === 0) {
        const b = pool.alloc();
        if (b) live.add(b.id);
      } else {
        const b = pool.active[(round * 7) % pool.count];
        live.delete(b.id);
        pool.release(b);
      }
      expect(pool.count).toBe(live.size);
      for (let i = 0; i < pool.count; i++) {
        expect(pool.active[i].activeIdx).toBe(i);
        expect(pool.active[i].alive).toBe(true);
      }
    }
    pool.clear();
    expect(pool.count).toBe(0);
    expect(pool.slots.every((b) => !b.alive)).toBe(true);
    // Every slot can be handed out again: nothing leaked.
    for (let i = 0; i < 64; i++) expect(pool.alloc()).not.toBeNull();
  });

  it('tracks reflected bullets and ignores double release', () => {
    const pool = new BulletPool(4);
    const b = pool.alloc()!;
    pool.markReflected(b);
    pool.markReflected(b);
    expect(pool.reflectedCount).toBe(1);
    pool.release(b);
    pool.release(b);
    expect(pool.reflectedCount).toBe(0);
    expect(pool.count).toBe(0);
  });

  it('resets a reused slot', () => {
    const pool = new BulletPool(1);
    const b = pool.alloc()!;
    b.radius = 20;
    b.faction = 'player';
    pool.markReflected(b);
    pool.release(b);
    const again = pool.alloc()!;
    expect(again).toBe(b);
    expect(again.radius).toBe(4);
    expect(again.faction).toBe('enemy');
    expect(again.reflected).toBe(false);
  });
});

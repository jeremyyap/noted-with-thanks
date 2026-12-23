import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { Wipe, WIPE_TICKS } from '../src/bullets/wipe';
import { H, W } from '../src/config';

describe('the wipe after a boss loses a shield', () => {
  const at = (pool: BulletPool, x: number, y: number, faction: 'enemy' | 'player' = 'enemy') => Object.assign(pool.alloc()!, { x, y, faction });

  it('takes enemy bullets from the nearest to the farthest, harmless from the start', () => {
    const pool = new BulletPool(10);
    const near = at(pool, W / 2, 200);
    const far = at(pool, 0, H);
    const gone: number[] = [];
    const wipe = new Wipe(pool, W / 2, 130, (_, y) => gone.push(y));
    expect([near.doomed, far.doomed]).toEqual([true, true]);
    for (let t = 1; t < WIPE_TICKS; t++) {
      expect(wipe.step()).toBe(false);
      if (gone.length === 1) expect(pool.count).toBe(1);
    }
    expect(wipe.step()).toBe(true);
    expect(gone).toEqual([200, H]);
    expect(pool.count).toBe(0);
  });

  it("leaves your own shots, and whatever is fired after it starts", () => {
    const pool = new BulletPool(10);
    const mine = at(pool, W / 2, 300, 'player');
    at(pool, 100, 100);
    const wipe = new Wipe(pool, W / 2, 130, () => {});
    const later = at(pool, W / 2, 140);
    while (!wipe.step());
    expect(pool.active.slice(0, pool.count)).toEqual([mine, later]);
    expect(later.doomed).toBe(false);
  });
});

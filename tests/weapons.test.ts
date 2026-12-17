import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { NEEDLE, ORB, SPREAD } from '../src/weapons/weapons';

function fire(w: typeof NEEDLE, focus = false) {
  const pool = new BulletPool(32);
  w.fire({ x: 100, y: 500, focus, pool });
  return pool.active.slice(0, pool.count);
}

describe('weapons', () => {
  it('fire upward as player bullets tagged with their shot type', () => {
    for (const w of [NEEDLE, SPREAD, ORB]) {
      const shots = fire(w);
      expect(shots.length).toBeGreaterThan(0);
      for (const b of shots) {
        expect(b.faction).toBe('player');
        expect(b.shot).toBe(w.shot);
        expect(b.vy).toBeLessThan(0);
        expect(b.speed()).toBeCloseTo(w.bullet.speed);
      }
    }
  });

  it('needle fires two parallel fast thin shots', () => {
    const shots = fire(NEEDLE);
    expect(shots).toHaveLength(2);
    expect(shots.every((b) => b.vx === 0 || Math.abs(b.vx) < 1e-9)).toBe(true);
    expect(shots[0].radius).toBeLessThan(ORB.bullet.radius);
  });

  it('spread fires a 5-way fan that narrows in focus mode', () => {
    const wide = fire(SPREAD);
    const narrow = fire(SPREAD, true);
    expect(wide).toHaveLength(5);
    const width = (s: typeof wide) => Math.max(...s.map((b) => b.vx)) - Math.min(...s.map((b) => b.vx));
    expect(width(narrow)).toBeLessThan(width(wide));
  });

  it('orb is slow, big, heavy, and fully wind-driven', () => {
    const [b] = fire(ORB);
    expect(b.speed()).toBeLessThan(NEEDLE.bullet.speed);
    expect(b.radius).toBeGreaterThan(NEEDLE.bullet.radius * 2);
    expect(b.windFactor).toBe(1);
    expect(b.motion).toBe('sine');
  });
});

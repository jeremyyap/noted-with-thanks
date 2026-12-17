import { describe, expect, it } from 'vitest';
import { Bullet } from '../src/bullets/bullet';
import { stepBullet } from '../src/bullets/motion';
import { Rng } from '../src/core/rng';
import { Wind } from '../src/stage/wind';

const still = { x: 0, y: 0 };

function bullet(init: Partial<Bullet>): Bullet {
  return Object.assign(new Bullet(0), init);
}

describe('wind', () => {
  it('pushes bullets in proportion to windFactor, up to the wind speed', () => {
    const wind = { x: 2, y: 0 };
    const heavy = bullet({ windFactor: 1 });
    const light = bullet({ windFactor: 0.1 });
    const immune = bullet({ windFactor: 0 });
    for (let i = 0; i < 600; i++) [heavy, light, immune].forEach((b) => stepBullet(b, wind));
    expect(heavy.dx).toBeCloseTo(2, 2);
    expect(light.dx).toBeCloseTo(0.2, 2);
    expect(immune.x).toBe(0);
    expect(heavy.x).toBeGreaterThan(light.x * 5);
  });

  it('ramps smoothly to its target', () => {
    const w = new Wind();
    w.set(1.5, 0, 60);
    w.step();
    expect(w.x).toBeGreaterThan(0);
    expect(w.x).toBeLessThan(0.1);
    for (let i = 0; i < 100; i++) w.step();
    expect(w.x).toBeCloseTo(1.5);
  });
});

describe('motion', () => {
  it('straight moves by velocity', () => {
    const b = bullet({ vx: 1, vy: -2 });
    stepBullet(b, still);
    expect([b.x, b.y]).toEqual([1, -2]);
  });

  it('sine wobbles sideways but keeps net heading', () => {
    const b = bullet({ vy: -5, motion: 'sine', amp: 1.2, freq: 0.15 });
    let maxX = 0;
    for (let i = 0; i < 84; i++) {
      stepBullet(b, still);
      maxX = Math.max(maxX, Math.abs(b.x));
    }
    expect(maxX).toBeGreaterThan(3);
    expect(Math.abs(b.x)).toBeLessThan(maxX);
    expect(b.y).toBeCloseTo(-5 * 84);
  });

  it('accel speeds up to maxSpeed and no further', () => {
    const b = bullet({ vx: 1, motion: 'accel', accel: 0.5, maxSpeed: 4 });
    for (let i = 0; i < 20; i++) stepBullet(b, still);
    expect(b.speed()).toBeCloseTo(4);
  });

  it('boomerang reverses vertical direction', () => {
    const b = bullet({ vy: -4, motion: 'boomerang', accel: 0.2 });
    for (let i = 0; i < 40; i++) stepBullet(b, still);
    expect(b.vy).toBeGreaterThan(0);
  });
});

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const sa = Array.from({ length: 10 }, () => a.next());
    const sb = Array.from({ length: 10 }, () => b.next());
    const sc = Array.from({ length: 10 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(sa.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

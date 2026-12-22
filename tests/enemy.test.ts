import { describe, expect, it } from 'vitest';
import { createEnemy, fitShields, retreat, touches } from '../src/enemies/enemy';
import type { ShieldId } from '../src/shields/shields';

describe('touching an enemy', () => {
  const enemy = () =>
    createEnemy({ phases: [{ shield: 'plain', max: 8 }], radius: 14, move: (e) => ((e.x = 100), (e.y = 100)) });

  it('counts from where your hitbox meets its shield', () => {
    expect(touches(enemy(), 100, 100, 3)).toBe(true);
    expect(touches(enemy(), 116, 100, 3)).toBe(true);
    expect(touches(enemy(), 118, 100, 3)).toBe(false);
  });

  it('does no harm once the enemy is broken or flying away', () => {
    const broken = enemy();
    broken.alive = false;
    expect(touches(broken, 100, 100, 3)).toBe(false);
    const leaving = enemy();
    retreat(leaving);
    expect(touches(leaving, 100, 100, 3)).toBe(false);
  });
});

describe('sizing a wave', () => {
  const wave = (...shields: ShieldId[]) =>
    shields.map((shield) => createEnemy({ phases: [{ shield, max: 10 }], radius: 14, move: () => {} }));

  it('gives Resilience and Synergy shields 15% less, without handing it to the others', () => {
    const enemies = wave('plain', 'resilience', 'synergy', 'leverage');
    fitShields(enemies, 400);
    expect(enemies.map((e) => e.shield.max)).toEqual([100, 85, 85, 100]);
    const alone = wave('resilience', 'resilience');
    fitShields(alone, 200);
    expect(alone.map((e) => e.shield.value)).toEqual([85, 85]);
  });
});

import { describe, expect, it } from 'vitest';
import { createEnemy, retreat, touches } from '../src/enemies/enemy';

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

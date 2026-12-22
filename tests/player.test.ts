import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config';
import { createPlayer, spendBomb } from '../src/player';

describe('bombs', () => {
  it('starts with 3 and runs out', () => {
    const p = createPlayer();
    expect(p.bombs).toBe(3);
    expect([spendBomb(p), spendBomb(p), spendBomb(p), spendBomb(p)]).toEqual([true, true, true, false]);
    expect(p.bombs).toBe(0);
  });

  it('makes you invulnerable, without cutting a longer spell short', () => {
    const p = createPlayer();
    spendBomb(p);
    expect(p.invuln).toBe(PLAYER.bombInvulnTicks);
    p.invuln = 120;
    spendBomb(p);
    expect(p.invuln).toBe(120);
  });

  it('does nothing when empty', () => {
    const p = createPlayer();
    p.bombs = 0;
    spendBomb(p);
    expect(p.invuln).toBe(0);
  });
});

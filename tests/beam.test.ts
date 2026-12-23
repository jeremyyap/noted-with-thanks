import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { SHOTS } from '../src/bullets/shots';
import { Rng } from '../src/core/rng';
import { advancePhase, createEnemy } from '../src/enemies/enemy';
import { tickShield, type ShieldCtx, type ShieldId } from '../src/shields/shields';
import { Beam } from '../src/weapons/beam';

describe('the beam on a boss that changes phase', () => {
  const PLAYER = { x: 240, y: 560 };

  /** Holds the beam on a boss through a change from one shield to the next, as the game does it. Returns the lances out some time after. */
  function lancesAfter(first: ShieldId, second: ShieldId): number {
    const pool = new BulletPool(256);
    const ctx: ShieldCtx = { pool, rng: new Rng(1), target: PLAYER, echoes: [] };
    const boss = createEnemy({
      kind: 'boss',
      phases: [
        { shield: first, max: 24 },
        { shield: second, max: 500 },
      ],
      move: (e) => {
        e.x = 240;
        e.y = 120;
      },
    });
    const beam = new Beam(() => {});
    let changed = false;
    for (let t = 0; t < 250; t++) {
      beam.step(SHOTS.stream.beam!, PLAYER, [boss], ctx, () => 1);
      if (boss.shield.value <= 0 && !changed) {
        changed = true;
        advancePhase(boss);
        pool.clear((b) => b.faction === 'enemy');
      }
      tickShield(boss.shield, boss.x, boss.y, ctx);
    }
    expect(changed).toBe(true);
    return pool.active.slice(0, pool.count).filter((b) => b.faction === 'enemy' && b.length > 0).length;
  }

  it('gets pushback from the new shield without letting go', () => {
    expect(lancesAfter('plain', 'leverage')).toBeGreaterThan(0);
    expect(lancesAfter('blitz', 'plain')).toBeGreaterThan(0);
    expect(lancesAfter('disruption', 'blitz')).toBeGreaterThan(0);
  });
});

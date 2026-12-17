import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import type { Enemy } from '../src/enemies/enemy';
import { FORMATION_IDS, formation, SWARM_RADIUS, type FormationId } from '../src/enemies/formations';

/** Where each member of a formation is at age t. */
function at(id: FormationId, t: number) {
  return formation(id).map((m) => {
    const e = { t, x: 0, y: 0 } as Enemy;
    m.move(e);
    return e;
  });
}

function minGap(ps: { x: number; y: number }[]): number {
  let g = Infinity;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) g = Math.min(g, Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y));
  return g;
}

describe('swarm formations', () => {
  it('each has 8-16 members, with at least one in the middle for a Synergy', () => {
    for (const id of FORMATION_IDS) {
      const ms = formation(id);
      expect(ms.length).toBeGreaterThanOrEqual(8);
      expect(ms.length).toBeLessThanOrEqual(16);
      expect(ms.some((m) => m.core)).toBe(true);
    }
  });

  it('start off screen and come in', () => {
    for (const id of FORMATION_IDS) {
      for (const p of at(id, 0)) {
        const off = p.y < 0 || p.x < 0 || p.x > W;
        expect(off, `${id} at ${p.x},${p.y}`).toBe(true);
      }
      const later = at(id, 300);
      expect(later.every((p) => p.x > 0 && p.x < W && p.y > 0 && p.y < H)).toBe(true);
    }
  });

  it('are packed tightly but shields never overlap (except where the conga crosses itself)', () => {
    for (const id of ['v', 'block', 'cloud', 'pincer'] as const) {
      for (let t = 150; t <= 2000; t += 37) {
        const g = minGap(at(id, t));
        expect(g, `${id} at t=${t}`).toBeGreaterThanOrEqual(2 * SWARM_RADIUS - 1e-9);
        expect(g).toBeLessThan(60);
      }
    }
  });

  it('the conga is a single file: each member about 30 px behind the one in front', () => {
    for (let t = 400; t <= 2000; t += 53) {
      const ps = at('conga', t);
      for (let i = 1; i < ps.length; i++) {
        const d = Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y);
        expect(d).toBeGreaterThan(15);
        expect(d).toBeLessThan(40);
      }
    }
  });

  it('the block drifts down and leaves; the others stay', () => {
    const early = at('block', 200);
    const late = at('block', 1200);
    expect(late[0].y).toBeGreaterThan(early[0].y + 150);
    expect(formation('block').every((m) => m.leaves)).toBe(true);
    for (const id of ['v', 'conga', 'cloud', 'pincer'] as const) expect(formation(id).every((m) => !m.leaves)).toBe(true);
  });

  it('the pincer comes in from both sides and holds low, beside the player', () => {
    const start = at('pincer', 0);
    expect(start.filter((p) => p.x < 0)).toHaveLength(5);
    expect(start.filter((p) => p.x > W)).toHaveLength(5);
    const held = at('pincer', 400);
    expect(held.every((p) => p.y > H / 2)).toBe(true);
    expect(held.filter((p) => p.x < W / 3)).toHaveLength(5);
    expect(held.filter((p) => p.x > (2 * W) / 3)).toHaveLength(5);
  });
});

import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import type { Enemy } from '../src/enemies/enemy';
import { BulletPool } from '../src/bullets/pool';
import { lookOf } from '../src/bullets/shots';
import { steerToward, stepBullet } from '../src/bullets/motion';
import { Rng } from '../src/core/rng';
import { FORMATION_IDS, formation, SWARM_RADIUS, SWARM_SHIELD, swarmAttack, type FormationId } from '../src/enemies/formations';
import { SWARM_FIRE } from '../src/enemies/patterns';
import type { Arena } from '../src/stage/arena';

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
  it('each has 6-16 members, with at least one on the inside for a Synergy', () => {
    for (const id of FORMATION_IDS) {
      const ms = formation(id);
      expect(ms.length).toBeGreaterThanOrEqual(6);
      expect(ms.length).toBeLessThanOrEqual(16);
      expect(ms.some((m) => m.group === 0)).toBe(true);
    }
  });

  it('start off screen and come in', () => {
    for (const id of FORMATION_IDS) {
      for (const p of at(id, 0)) {
        const off = p.y < 0 || p.y > H || p.x < 0 || p.x > W;
        expect(off, `${id} at ${p.x},${p.y}`).toBe(true);
      }
      const later = at(id, 420);
      expect(later.every((p) => p.x > 0 && p.x < W && p.y > 0 && p.y < H)).toBe(true);
    }
  });

  it('are packed tightly but shields never overlap (except where the conga crosses itself)', () => {
    for (const id of ['v', 'block', 'cloud', 'pincer', 'ripple', 'wheel', 'undertow', 'patrol'] as const) {
      for (let t = 300; t <= 2000; t += 37) {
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

  it('the pincer comes in from both sides and holds in the upper half, within reach from below', () => {
    const start = at('pincer', 0);
    expect(start.filter((p) => p.x < 0)).toHaveLength(5);
    expect(start.filter((p) => p.x > W)).toHaveLength(5);
    const held = at('pincer', 400);
    expect(held.every((p) => p.y < H / 2)).toBe(true);
    expect(held.filter((p) => p.x < W / 3)).toHaveLength(5);
    expect(held.filter((p) => p.x > (2 * W) / 3)).toHaveLength(5);
  });
});

describe('swarms that use the bottom', () => {
  it('undertow rises from below the screen, along the sides', () => {
    expect(at('undertow', 0).every((p) => p.y > H)).toBe(true);
    for (let t = 0; t <= 260; t += 10) for (const p of at('undertow', t)) expect(Math.min(p.x, W - p.x)).toBeLessThan(40);
    expect(at('undertow', 400).every((p) => p.y < H / 2)).toBe(true);
  });

  it('patrol goes all the way round the edge without jumping', () => {
    for (let t = 1; t < 2500; t++) {
      const now = at('patrol', t);
      at('patrol', t - 1).forEach((p, i) => expect(Math.hypot(p.x - now[i].x, p.y - now[i].y)).toBeLessThan(4));
    }
    const ys = Array.from({ length: 1000 }, (_, t) => at('patrol', t + 300)[0].y);
    expect(Math.max(...ys)).toBeGreaterThan(H - 40);
    expect(Math.min(...ys)).toBeLessThan(100);
  });
});

/** Every bullet one member of a formation at (x, y) fires in 20 seconds, with the player at (px, py). */
function shotsOf(id: FormationId, x: number, y: number, px: number, py: number) {
  const pool = new BulletPool(512);
  const arena = { pool, rng: new Rng(5), player: { x: px, y: py } } as unknown as Arena;
  const gen = swarmAttack(arena, id)({ t: 0, x, y, alive: true } as Enemy);
  for (let t = 0; t < 1200; ) t += gen.next().value as number;
  return pool.active.slice(0, pool.count);
}

describe('swarm attacks', () => {
  it('the harder swarms each have their own bullet', () => {
    const shot = (id: FormationId) => shotsOf(id, 60, 100, 240, 560)[0];
    expect(shot('ripple').motion).toBe('sine');
    expect(shot('patrol').motion).toBe('sine');
    expect(shot('wheel').homeTicks).toBeGreaterThan(0);
    expect(shot('undertow').bounces).toBeGreaterThan(0);
    expect(shot('minelayers').emit?.popAfter).toBe(true);
  });

  it('are drawn like the weapon that behaves the same way', () => {
    const shot = (id: FormationId) => shotsOf(id, 60, 100, 240, 560)[0];
    expect(lookOf(shot('minelayers'))).toBe('mine');
    expect(lookOf(shot('undertow'))).toBe('spin');
    expect(lookOf(shot('wheel'))).toBe('comet');
    expect(lookOf(shot('ripple'))).toBe('rim');
    expect(lookOf(shot('v'))).toBeUndefined();
    const spent = shot('undertow');
    spent.bounces = 0;
    expect(lookOf(spent)).toBe('spin');
    const straight = shot('wheel');
    straight.homeTicks = 0;
    expect(lookOf(straight)).toBeUndefined();
  });

  it('homing shots never stop homing, but always leave the screen in the end', () => {
    for (const [px, py] of [[240, 560], [100, 380], [240, 250], [440, 600]]) {
      for (const b of [...shotsOf('wheel', 200, 120, px, py), ...shotsOf('wheel', 320, 200, px, py)]) {
        let t = 0;
        while (b.x > -46 && b.x < W + 46 && b.y > -46 && b.y < H + 46 && t < 3000) {
          steerToward(b, px + b.homeDX, py);
          stepBullet(b, { x: 0, y: 0 });
          t++;
        }
        expect(b.homeTicks).toBe(Infinity);
        expect(t).toBeLessThan(60 * 15);
      }
    }
  });

  it('mines stop in the lower part of the screen, then burst', () => {
    for (const b of shotsOf('minelayers', 240, 100, 100, 560)) {
      for (let t = 0; t < 199; t++) stepBullet(b, { x: 0, y: 0 });
      expect(b.y).toBeGreaterThan(H * 0.55);
      expect(b.y).toBeLessThan(H - 30);
      expect(b.vy).toBeLessThan(1);
    }
  });

  it('hold their fire close to the player', () => {
    for (const id of FORMATION_IDS) expect(shotsOf(id, 240, 500, 240, 560)).toHaveLength(0);
  });

  it('fire at a steady rate: about every SWARM_FIRE.every ticks, never ramping up', () => {
    const pool = new BulletPool(512);
    const arena = { pool, rng: new Rng(2), player: { x: 240, y: 600 } } as unknown as Arena;
    const e = { t: 0, x: 240, y: 200, alive: true } as Enemy;
    const gen = swarmAttack(arena, 'v')(e);
    const times: number[] = [];
    let t = 0;
    for (let n = 0; n < 40; n++) {
      const r = gen.next();
      if (pool.count > times.length) times.push(t);
      t += r.value as number;
    }
    const gaps = times.slice(1).map((x, i) => x - times[i]);
    for (const g of gaps) {
      expect(g).toBeGreaterThanOrEqual(SWARM_FIRE.every * 0.8 - 1);
      expect(g).toBeLessThanOrEqual(SWARM_FIRE.every * 1.2 + 1);
    }
    const early = gaps.slice(0, 10).reduce((x, y) => x + y) / 10;
    const late = gaps.slice(-10).reduce((x, y) => x + y) / 10;
    expect(Math.abs(late - early)).toBeLessThan(SWARM_FIRE.every * 0.2);
  });

  it('a member fires small enemy shots, aimed or dropped by formation', () => {
    for (const [id, aimed] of [
      ['v', true],
      ['block', false],
    ] as const) {
      const pool = new BulletPool(64);
      const arena = { pool, rng: new Rng(1), player: { x: 100, y: 600 } } as unknown as Arena;
      const e = { t: 0, x: 240, y: 200, alive: true } as Enemy;
      const gen = swarmAttack(arena, id)(e);
      for (let ticks = 0; pool.count === 0 && ticks < 50; ticks++) gen.next();
      expect(pool.count).toBe(1);
      const b = pool.active[0];
      expect(b.faction).toBe('enemy');
      const a = Math.atan2(b.vy, b.vx);
      if (aimed) expect(a).toBeCloseTo(Math.atan2(600 - 200, 100 - 240));
      else expect(a).toBeCloseTo(Math.PI / 2);
    }
  });

  it('swarm enemies are tougher than a Broadcast volley', () => {
    expect(SWARM_SHIELD).toBeGreaterThan(5 * 0.8);
  });
});

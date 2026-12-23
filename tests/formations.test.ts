import { describe, expect, it } from 'vitest';
import { ENEMY_PACE, H, PLAYER, W } from '../src/config';
import type { Enemy } from '../src/enemies/enemy';
import { BulletPool } from '../src/bullets/pool';
import { lookOf } from '../src/bullets/shots';
import { Rng } from '../src/core/rng';
import { Script } from '../src/core/script';
import { FORMATION_IDS, formation, SWARM_RADIUS, SWARM_SHIELD, swarmAttack, type FormationId } from '../src/enemies/formations';
import { SWARM_FIRE } from '../src/enemies/patterns';
import type { Arena } from '../src/stage/arena';
import { SWARMS } from '../src/stage/swarms';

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
      // These go in and out of sight all the time.
      if (id === 'crossroads' || id === 'avalanche' || id === 'flyby') continue;
      const later = at(id, 420);
      expect(later.every((p) => p.x > 0 && p.x < W && p.y > 0 && p.y < H)).toBe(true);
    }
  });

  it('are packed tightly but shields never overlap (except where the conga crosses itself)', () => {
    for (const id of ['v', 'block', 'cloud', 'pincer', 'ripple', 'wheel', 'patrol'] as const) {
      for (let t = 300; t <= 2000; t += 37) {
        const g = minGap(at(id, t));
        expect(g, `${id} at t=${t}`).toBeGreaterThanOrEqual(2 * SWARM_RADIUS - 1e-9);
        expect(g).toBeLessThan(60);
      }
    }
  });

  it('the shields of the looser ones never overlap either', () => {
    for (const id of ['escalator', 'invaders', 'carousel', 'undertow', 'crossroads', 'tide', 'net', 'whirlpool', 'avalanche', 'flyby'] as const) {
      for (let t = 300; t <= 2600; t += 7) {
        const seen = at(id, t).filter((p) => p.x > 0 && p.x < W && p.y > 0 && p.y < H);
        expect(minGap(seen), `${id} at t=${t}`).toBeGreaterThanOrEqual(2 * SWARM_RADIUS - 1e-9);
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
  it('undertow surfaces from below the screen, one file on each side, and goes up to the top and down again', () => {
    expect(at('undertow', 0).every((p) => p.y > H)).toBe(true);
    for (let t = 0; t <= 2000; t += 10) at('undertow', t).forEach((p, i) => expect(Math.sign(p.x - W / 2)).toBe(i < 6 ? -1 : 1));
    const ys = Array.from({ length: 700 }, (_, t) => at('undertow', t + 200)[0].y);
    expect(Math.min(...ys)).toBeLessThan(140);
    expect(Math.max(...ys)).toBeGreaterThan(H - 40);
  });

  it('patrol has a file of 4 on each edge', () => {
    const ps = at('patrol', 160);
    expect(ps).toHaveLength(16);
    expect(ps.filter((p) => p.y === 95)).toHaveLength(4);
    expect(ps.filter((p) => p.y === H - 30)).toHaveLength(4);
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

describe('swarms of rating 4 and 5', () => {
  /** The range of heights a formation covers once it is in. */
  const span = (id: FormationId) => {
    const ys = Array.from({ length: 120 }, (_, i) => at(id, 300 + i * 15).filter((p) => p.x > 0 && p.x < W && p.y < H).map((p) => p.y)).flat();
    return [Math.min(...ys), Math.max(...ys)];
  };

  it('come down past the middle of the screen, or to the bottom', () => {
    for (const id of ['whirlpool', 'crossroads'] as const) expect(span(id)[1], id).toBeGreaterThan(H * 0.7);
    for (const id of ['tide', 'divers', 'undertow', 'net', 'avalanche', 'flyby'] as const) expect(span(id)[1], id).toBeGreaterThan(H * 0.9);
  });

  it('spend time where a shot straight up can reach them too', () => {
    for (const id of ['tide', 'net', 'avalanche', 'flyby'] as const) {
      formation(id).forEach((_, i) => {
        let reach = 0;
        for (let t = 0; t < 1200; t += 10) {
          const p = at(id, t)[i];
          if (p.x > 0 && p.x < W && p.y > 0 && p.y < PLAYER.startY - 60) reach++;
        }
        expect(reach / 120, `${id} ${i}`).toBeGreaterThan(0.2);
      });
    }
  });

  it('the invaders march in steps to each side, and lower at every edge, but never to the bottom', () => {
    const lead = (t: number) => at('invaders', t)[0];
    // Still for part of each step.
    const still = Array.from({ length: 120 }, (_, i) => lead(200 + i).x === lead(201 + i).x).filter(Boolean).length;
    expect(still).toBeGreaterThan(40);
    expect(lead(1500).y).toBeGreaterThan(lead(200).y + 60);
    expect(Math.max(...at('invaders', 20000).map((p) => p.y))).toBeLessThan(H - 100);
  });

  it('dive bombers set off one at a time, from the left and the right by turns, and come back to their places', () => {
    const setOff: { t: number; side: number }[] = [];
    let before = at('divers', 199).map((p) => p.y > 200);
    for (let t = 200; t < 1500; t++) {
      const down = at('divers', t).map((p) => p.y > 200);
      down.forEach((d, i) => d && !before[i] && setOff.push({ t, side: i % 2 }));
      expect(down.some((d) => !d)).toBe(true);
      before = down;
    }
    expect(setOff.length).toBeGreaterThan(15);
    for (let i = 1; i < setOff.length; i++) {
      expect(setOff[i].side).not.toBe(setOff[i - 1].side);
      expect(setOff[i].t - setOff[i - 1].t).toBeGreaterThan(30);
    }
  });

  it('the avalanche waits still before it falls', () => {
    const xs = Array.from({ length: 30 }, (_, i) => at('avalanche', 68 + i)[0]);
    for (const p of xs) expect([p.x, p.y]).toEqual([xs[0].x, xs[0].y]);
  });

  it('the whirlpool and the siege come in slowly', () => {
    for (const id of ['whirlpool', 'siege'] as const) {
      const ms = formation(id);
      const es = ms.map((m) => {
        const e = { t: 0, x: 0, y: 0 } as Enemy;
        m.move(e);
        return e;
      });
      for (let t = 1; t < 420; t++) {
        ms.forEach((m, i) => {
          const e = es[i];
          const [x, y] = [e.x, e.y];
          e.t = t;
          m.move(e);
          if (e.x > 0 && e.x < W && e.y > 0 && e.y < H) expect(Math.hypot(e.x - x, e.y - y), `${id} at t=${t}`).toBeLessThan(4);
        });
      }
    }
  });

  it('those that go out of sight never jump while you can see them', () => {
    for (const id of ['crossroads', 'avalanche', 'flyby', 'net'] as const) {
      const ms = formation(id);
      const es = ms.map(() => ({ t: 0, x: 0, y: 0 }) as Enemy);
      for (let t = 0; t < 2000; t++) {
        ms.forEach((m, i) => {
          const e = es[i];
          const [x, y] = [e.x, e.y];
          e.t = t;
          m.move(e);
          const visible = [[x, y], [e.x, e.y]].some(([px, py]) => px > -14 && px < W + 14 && py > -14 && py < H + 14);
          if (t > 0 && visible) expect(Math.hypot(e.x - x, e.y - y), `${id} at t=${t}`).toBeLessThan(9);
        });
      }
    }
  });

  it('the siege closes in round the player, wherever they are, and stays on screen', () => {
    for (const player of [{ x: 40, y: H - 30 }, { x: W - 40, y: 200 }, { x: W / 2, y: H - 80 }]) {
      const ring = formation('siege', player).map((m) => ({ m, e: { t: 0, x: 0, y: 0 } as Enemy }));
      const radii: number[] = [];
      for (let t = 0; t <= 1500; t++) {
        for (const { m, e } of ring) (e.t = t), m.move(e);
        const cx = ring.reduce((s, { e }) => s + e.x, 0) / ring.length;
        const cy = ring.reduce((s, { e }) => s + e.y, 0) / ring.length;
        if (t % 100 === 0) radii.push(Math.hypot(ring[0].e.x - cx, ring[0].e.y - cy));
        if (t > 420) for (const { e } of ring) expect(e.x > 0 && e.x < W && e.y > 84 && e.y < H).toBe(true);
        // Its middle ends up on the player's side of the screen.
        if (t === 1500 && player.x !== W / 2) expect(Math.sign(cx - W / 2)).toBe(Math.sign(player.x - W / 2));
      }
      for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeLessThanOrEqual(radii[i - 1] + 1e-6);
    }
  });
});

/** What members of a formation at (x, y) fire in 20 seconds, with the player at (px, py). */
function shotsOf(id: FormationId, x: number, y: number, px: number, py: number) {
  const pool = new BulletPool(2048);
  const arena = { pool, rng: new Rng(5), player: { x: px, y: py } } as unknown as Arena;
  for (const m of formation(id)) {
    const gen = swarmAttack(arena, id, m)({ t: 0, x, y, alive: true } as Enemy);
    for (let t = 0; t < 1200; ) t += gen.next().value as number;
  }
  return pool.active.slice(0, pool.count);
}

/** Plays a formation for `ticks` with the player at (px, py): when each bullet was fired, where from, and which way. */
function play(id: FormationId, ticks: number, px = W / 2, py = H - 80) {
  const pool = new BulletPool(4096);
  const arena = { pool, rng: new Rng(5), player: { x: px, y: py } } as unknown as Arena;
  const all = formation(id, arena.player).map((m) => {
    const e = { t: 0, x: -100, y: -100, alive: true } as Enemy;
    return { m, e, script: new Script(swarmAttack(arena, id, m)(e)) };
  });
  const shots: { t: number; i: number; x: number; y: number; angle: number }[] = [];
  for (let t = 1; t <= ticks; t++) {
    all.forEach(({ m, e, script }, i) => {
      e.t = t;
      m.move(e);
      script.step();
      for (let k = 0; k < pool.count; k++) shots.push({ t, i, x: pool.active[k].x, y: pool.active[k].y, angle: Math.atan2(pool.active[k].vy, pool.active[k].vx) });
      pool.clear();
    });
  }
  return shots;
}

/** The swarms that fire few but fast shots, and the speed those are written with. */
const FAST: readonly FormationId[] = ['typewriter', 'crossroads', 'flyby'];
const FAST_SPEED = 3.2 / ENEMY_PACE;

describe('swarm attacks', () => {
  it.each(FORMATION_IDS)('%s: only fires small, plain, straight bullets', (id) => {
    const shots = shotsOf(id, 60, 150, 240, 560);
    expect(shots.length).toBeGreaterThan(0);
    for (const b of shots) {
      expect(b.radius).toBe(4);
      expect(b.motion).toBe('straight');
      expect(b.homeDist).toBe(0);
      expect(b.bounciness).toBe(0);
      expect(b.emit).toBeNull();
      expect(lookOf(b)).toBeUndefined();
      if (FAST.includes(id)) expect(b.speed()).toBeCloseTo(FAST_SPEED);
      else expect(b.speed()).toBeLessThan(2.5);
    }
  });

  it('the fast ones come one at a time, from above you, one for each rating from 3 to 5', () => {
    expect(FAST.map((id) => SWARMS.find((s) => s.shape === id)?.rating)).toEqual([3, 4, 5]);
    for (const id of FAST) {
      for (const py of [H - 60, 300]) {
        const shots = play(id, 2400, W / 2, py);
        expect(shots.length, id).toBeGreaterThan(py === 300 ? 12 : 40);
        for (const s of shots) expect(s.y).toBeLessThan(py);
        for (let i = 1; i < shots.length; i++) expect(shots[i].t - shots[i - 1].t, id).toBeGreaterThanOrEqual(16);
      }
    }
  });

  it('the carousel fires all together, and the siege one after another', () => {
    const times = (id: FormationId) => new Set(play(id, 700).filter((s) => s.t > 480 && s.t <= 480 + (id === 'siege' ? 140 : 120)).map((s) => s.t)).size;
    expect(times('carousel')).toBe(1);
    expect(times('siege')).toBeGreaterThan(8);
  });

  it("patrol fires inward from every edge, and undertow across from both sides", () => {
    const from = new Set(play('patrol', 1500).map((s) => Math.round((s.angle / Math.PI) * 2)));
    expect([0, 1, -1].every((q) => from.has(q)) && (from.has(2) || from.has(-2))).toBe(true);
    for (const s of play('undertow', 1200)) {
      expect(Math.sign(Math.cos(s.angle))).toBe(s.x < W / 2 ? 1 : -1);
    }
  });

  it('the tide fires toward your side of it', () => {
    for (const s of play('tide', 1200, W / 2, 300)) expect(Math.sign(Math.sin(s.angle))).toBe(s.y < 300 ? 1 : -1);
  });

  it('nowhere low on the screen is safe from a rating 4 or 5 swarm for a minute', () => {
    for (const { shape } of SWARMS.filter((s) => s.rating >= 4)) {
      for (const x of [PLAYER.margin, 100, 165, W / 2, W - 165, W - 100, W - PLAYER.margin]) {
        const [px, py] = [x, H - 60];
        const hits = play(shape, 3600, px, py).filter((s) => {
          const ahead = (px - s.x) * Math.cos(s.angle) + (py - s.y) * Math.sin(s.angle);
          return ahead > 0 && Math.abs((px - s.x) * Math.sin(s.angle) - (py - s.y) * Math.cos(s.angle)) < 7;
        });
        expect(hits.length, `${shape} at ${x}`).toBeGreaterThan(0);
      }
    }
  });

  it('hold their fire close to the player', () => {
    for (const id of FORMATION_IDS) expect(shotsOf(id, 240, 500, 240, 560)).toHaveLength(0);
  });

  it('fire at a steady rate: about every SWARM_FIRE.every ticks, never ramping up', () => {
    const pool = new BulletPool(512);
    const arena = { pool, rng: new Rng(2), player: { x: 240, y: 600 } } as unknown as Arena;
    const e = { t: 0, x: 240, y: 200, alive: true } as Enemy;
    const gen = swarmAttack(arena, 'v', formation('v')[0])(e);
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
      const gen = swarmAttack(arena, id, formation(id)[0])(e);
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

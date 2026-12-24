import { describe, expect, it } from 'vitest';
import { BOSS_MOVES } from '../src/enemies/bossMoves';
import type { Enemy } from '../src/enemies/enemy';
import type { Arena } from '../src/stage/arena';
import { spawnBoss } from '../src/stage/bosses';
import { BulletPool } from '../src/bullets/pool';
import { lookOf, MINE_MIN_RADIUS, SHOTS, spawnImpact, tickEdgeBurst } from '../src/bullets/shots';
import { stepBullet } from '../src/bullets/motion';
import { Rng } from '../src/core/rng';
import { MAX_DRAFTS, savedDrafts, sendDrafts, type DraftTarget } from '../src/weapons/drafts';
import { DRAFT, SPAM, STREAM, PING, PAYLOAD, CHASER, BROADCAST, WEAPONS } from '../src/weapons/weapons';

function fire(w: typeof PING, focus = false) {
  const pool = new BulletPool(32);
  w.fire({ x: 100, y: 500, focus, pool });
  return pool.active.slice(0, pool.count);
}

describe('weapons', () => {
  it('fire upward as player bullets tagged with their shot type (Spam: both ways)', () => {
    for (const w of WEAPONS.filter((x) => x !== STREAM)) {
      const shots = fire(w);
      expect(shots.length).toBeGreaterThan(0);
      for (const b of shots) {
        expect(b.faction).toBe('player');
        expect(b.shot).toBe(w.shot);
        if (w !== SPAM) expect(b.vy).toBeLessThan(0);
        expect(b.speed()).toBeCloseTo(w.bullet.speed);
      }
    }
  });

  it('needle fires two parallel fast thin shots', () => {
    const shots = fire(PING);
    expect(shots).toHaveLength(2);
    expect(shots.every((b) => b.vx === 0 || Math.abs(b.vx) < 1e-9)).toBe(true);
    expect(shots[0].radius).toBeLessThan(PAYLOAD.bullet.radius);
  });

  it('spread fires a 3-way fan that narrows in focus mode', () => {
    const wide = fire(BROADCAST);
    const narrow = fire(BROADCAST, true);
    expect(wide).toHaveLength(3);
    const width = (s: typeof wide) => Math.max(...s.map((b) => b.vx)) - Math.min(...s.map((b) => b.vx));
    expect(width(narrow)).toBeLessThan(width(wide));
  });

  it('payload is slow, the biggest shot, heavy, and weaves', () => {
    const [b] = fire(PAYLOAD);
    expect(b.speed()).toBeLessThan(PING.bullet.speed);
    for (const w of WEAPONS) if (w !== PAYLOAD) expect(b.radius).toBeGreaterThan(w.bullet.radius);
    expect(b.motion).toBe('sine');
  });

  it('payload shots weave to alternate sides', () => {
    const pool = new BulletPool(8);
    for (let fired = 0; fired < 3; fired++) PAYLOAD.fire({ x: 100, y: 500, focus: false, pool, fired });
    const shots = pool.active.slice(0, 3);
    for (let t = 0; t < 12; t++) shots.forEach((b) => stepBullet(b));
    const [a, b, c] = shots.map((s) => s.x - 100);
    expect(Math.abs(a)).toBeGreaterThan(10);
    expect(b).toBeCloseTo(-a);
    expect(c).toBeCloseTo(a);
  });

  it('has one weapon per shot type, seven in all', () => {
    expect(WEAPONS).toHaveLength(7);
    expect(new Set(WEAPONS.map((w) => w.shot)).size).toBe(7);
  });

  it('seeker fires one big, slow homing shot straight up', () => {
    const shots = fire(CHASER);
    expect(shots).toHaveLength(1);
    const [b] = shots;
    expect(b.vx).toBeCloseTo(0);
    expect(b.turnRadius).toBe(SHOTS.chaser.homing!.turnRadius);
    expect(b.homeDist).toBe(SHOTS.chaser.homing!.dist);
    expect(b.speed()).toBeLessThan(PING.bullet.speed);
  });

  it('seeker shots are fewer and bigger than needle shots, with a comet tail', () => {
    expect(CHASER.fireInterval).toBeGreaterThan(PING.fireInterval * 2);
    expect(CHASER.bullet.radius).toBeGreaterThan(PING.bullet.radius);
    expect(SHOTS.chaser.look).toBe('comet');
  });

  it('cluster fires a shell that bursts on impact, not in flight', () => {
    const [b] = fire(SPAM);
    expect(b.emit).toBeNull();
    expect(SHOTS.spam.impact).toBeDefined();
  });

  it('laser fires no bullets: it is a beam', () => {
    expect(fire(STREAM)).toHaveLength(0);
    expect(SHOTS.stream.beam).toBeDefined();
  });

  it('cluster fires one shell forward and one backward', () => {
    const [up, down] = fire(SPAM);
    expect(up.vy).toBeLessThan(0);
    expect(up.y).toBeLessThan(500);
    expect(down.vy).toBeGreaterThan(0);
    expect(down.y).toBeGreaterThan(500);
  });
});

describe('shot looks', () => {
  function fire(w: typeof BROADCAST) {
    const pool = new BulletPool(64);
    w.fire({ x: 240, y: 600, focus: false, pool });
    return pool.active.slice(0, pool.count);
  }

  it("Broadcast's pellets are all rings", () => {
    expect(fire(BROADCAST).map(lookOf)).toEqual(['ring', 'ring', 'ring']);
  });

  it('Payload has a dark rim, Spam is a mine', () => {
    expect(fire(PAYLOAD).map(lookOf)).toEqual(fire(PAYLOAD).map(() => 'rim'));
    expect(fire(SPAM).map(lookOf).every((l) => l === 'mine')).toBe(true);
  });

  it("Spam's impact fragments and small fuse fragments stay plain", () => {
    const pool = new BulletPool(64);
    spawnImpact(pool, SHOTS.spam.impact!, 100, 100, 20, 100, 120);
    const frags = pool.active.slice(0, pool.count);
    expect(frags.length).toBeGreaterThan(0);
    expect(frags.every((b) => lookOf(b) === undefined)).toBe(true);
    const tiny = fire(SPAM)[0];
    tiny.radius = MINE_MIN_RADIUS - 1;
    expect(lookOf(tiny)).toBeUndefined();
  });
});

describe('size tells you what echoes', () => {
  it('every shot that echoes is bigger than every drain-only bullet', () => {
    const drainOnly = SHOTS.spam.impact!.radius;
    for (const w of WEAPONS) {
      if (w.shot === 'stream') continue; // a beam, drawn as a line
      const pool = new BulletPool(64);
      w.fire({ x: 240, y: 600, focus: false, pool });
      for (const b of pool.active.slice(0, pool.count)) {
        if (!b.drainOnly) expect(b.radius, w.name).toBeGreaterThan(drainOnly);
      }
    }
  });
});

describe('Spam at the top and bottom of the screen', () => {
  function shells() {
    const pool = new BulletPool(64);
    SPAM.fire({ x: 240, y: 560, focus: false, pool });
    const [up, down] = pool.active;
    return { pool, up, down };
  }

  it('the backward shell bursts there, its fragments all going up', () => {
    const { pool, down } = shells();
    down.y = 600;
    expect(tickEdgeBurst(down, pool, 640)).toBe(false);
    down.y = 632;
    expect(tickEdgeBurst(down, pool, 640)).toBe(true);
    const frags = pool.active.slice(0, pool.count).filter((b) => b.drainOnly);
    expect(frags).toHaveLength(SHOTS.spam.impact!.count);
    expect(frags.every((f) => f.vy < 0 && f.faction === 'player')).toBe(true);
    // Evenly to either side.
    expect(frags.reduce((t, f) => t + f.vx, 0)).toBeCloseTo(0);
  });

  it('the forward shell bursts at the top, its fragments all going down', () => {
    const { pool, up } = shells();
    up.y = 40;
    expect(tickEdgeBurst(up, pool, 640)).toBe(false);
    up.y = 8;
    expect(tickEdgeBurst(up, pool, 640)).toBe(true);
    const frags = pool.active.slice(0, pool.count).filter((b) => b.drainOnly);
    expect(frags).toHaveLength(SHOTS.spam.impact!.count);
    expect(frags.every((f) => f.vy > 0 && f.faction === 'player')).toBe(true);
  });

  it('a shell flying away from the edge, an echo and other shots do not', () => {
    const { pool, up, down } = shells();
    up.y = 632;
    expect(tickEdgeBurst(up, pool, 640)).toBe(false);
    down.y = 632;
    down.faction = 'enemy';
    expect(tickEdgeBurst(down, pool, 640)).toBe(false);
    down.faction = 'player';
    down.shot = 'ping';
    expect(tickEdgeBurst(down, pool, 640)).toBe(false);
  });
});

describe('weapon levels', () => {
  it("reach Spam's fragments too, on a shield and at the edge of the screen, and so does its size", () => {
    const pool = new BulletPool(64);
    SPAM.fire({ x: 240, y: 600, focus: false, pool, power: 1.4, size: 1.5 });
    const [up] = pool.active;
    expect(up.radius).toBe(SHOTS.spam.spec.radius * 1.5);
    up.y = 8;
    expect(tickEdgeBurst(up, pool, 640)).toBe(true);
    const impact = SHOTS.spam.impact!;
    spawnImpact(pool, impact, 100, 100, 20, 100, 120, 1.4, 1.5);
    const frags = pool.active.slice(0, pool.count).filter((b) => b.drainOnly);
    expect(frags).toHaveLength(impact.count * 2);
    for (const f of frags) expect([f.power, f.boost, f.radius]).toEqual([impact.power * 1.4, 1.4, impact.radius * 1.5]);
  });

  it('scale every shot a weapon fires by the power multiplier', () => {
    for (const w of [PING, BROADCAST, SPAM]) {
      const a = new BulletPool(64);
      const b = new BulletPool(64);
      w.fire({ x: 240, y: 600, focus: false, pool: a });
      w.fire({ x: 240, y: 600, focus: false, pool: b, power: 1.4 });
      a.active.slice(0, a.count).forEach((x, i) => expect(b.active[i].power).toBeCloseTo(x.power * 1.4));
    }
  });
});

describe('Draft', () => {
  const at = (x: number, y: number, more: Partial<DraftTarget> = {}): DraftTarget => ({ x, y, vx: 0, vy: 0, left: 100, ...more });

  /** Saves `n` drafts with the ship at (240, 400). */
  function save(n: number, power = 1) {
    const pool = new BulletPool(64);
    for (let i = 0; i < n; i++) DRAFT.fire({ x: 240, y: 400, focus: false, pool, power });
    return pool;
  }

  it('saves emails that hang where they are, up to a limit, not on top of each other', () => {
    const pool = save(MAX_DRAFTS + 5);
    const saved = savedDrafts(pool);
    expect(saved).toHaveLength(MAX_DRAFTS);
    const spots = new Set(saved.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`));
    expect(spots.size).toBe(MAX_DRAFTS);
    const { x, y } = saved[0];
    for (let t = 0; t < 600; t++) stepBullet(saved[0]);
    expect([saved[0].x, saved[0].y]).toEqual([x, y]);
  });

  it('sends each at the enemy nearest to it, behind the ship too', () => {
    const pool = save(1);
    sendDrafts(pool, [at(240, 60), at(240, 600)]);
    const b = pool.active[0];
    expect(savedDrafts(pool)).toHaveLength(0);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.speed()).toBeCloseTo(SHOTS.draft.spec.speed);
  });

  it('moves on to the next enemy once one is sure to be finished off', () => {
    const pool = save(6);
    const left = SHOTS.draft.spec.power * 2;
    // Two drafts are enough for each.
    sendDrafts(pool, [at(240, 200, { left }), at(240, 620, { left }), at(240, 20)]);
    const down = pool.active.slice(0, pool.count).filter((b) => b.vy > 0);
    expect(down).toHaveLength(2);
  });

  it('aims ahead of a moving enemy, so it hits', () => {
    const pool = save(1);
    const t = at(100, 100, { vx: 1.5, vy: 0.5 });
    sendDrafts(pool, [t]);
    const b = pool.active[0];
    let closest = Infinity;
    for (let i = 0; i < 80; i++) {
      stepBullet(b);
      t.x += t.vx;
      t.y += t.vy;
      closest = Math.min(closest, Math.hypot(b.x - t.x, b.y - t.y));
    }
    expect(closest).toBeLessThan(10);
  });

  it('hits a boss it is sent at in the middle of a dash', () => {
    const profitMargin = BOSS_MOVES.finance.find((m) => m.name === 'profit margin')!;
    const arena = { pool: new BulletPool(64), rng: new Rng(3), player: { x: 240, y: 560 }, spawn: (e: Enemy) => e } as unknown as Arena;
    const boss = spawnBoss(arena, 'finance', ['finance'], 1, [profitMargin]);
    const tick = () => {
      const { x, y } = boss;
      boss.t++;
      boss.move(boss);
      [boss.vx, boss.vy] = [boss.x - x, boss.y - y];
    };
    let sent = 0;
    for (let t = 0; t < 1500; t++) {
      tick();
      if (!boss.stop || boss.y < 130) continue;
      sent++;
      const pool = new BulletPool(64);
      DRAFT.fire({ x: 240, y: 560, focus: false, pool });
      sendDrafts(pool, [at(boss.x, boss.y, { vx: boss.vx, vy: boss.vy, stop: boss.stop })]);
      const b = pool.active[0];
      const from = boss.t;
      let closest = Infinity;
      for (let i = 0; i < 75; i++) {
        stepBullet(b);
        tick();
        closest = Math.min(closest, Math.hypot(b.x - boss.x, b.y - boss.y));
      }
      expect(closest).toBeLessThan(boss.shield.radius);
      boss.t = from;
      boss.move(boss);
    }
    expect(sent).toBeGreaterThan(200);
  });

  it('flies straight up when there is nobody to send to', () => {
    const pool = save(2);
    expect(sendDrafts(pool, [])).toBe(2);
    for (const b of pool.active.slice(0, pool.count)) {
      expect(b.hold).toBe(0);
      expect(b.vy).toBeCloseTo(-SHOTS.draft.spec.speed);
    }
  });
});

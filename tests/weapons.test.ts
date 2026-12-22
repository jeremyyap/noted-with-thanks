import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { AIRBURST_JITTER, lookOf, MINE_MIN_RADIUS, SHOTS, spawnImpact, tickAirburst } from '../src/bullets/shots';
import { Rng } from '../src/core/rng';
import { BOUNCE, SPAM, STREAM, PING, PAYLOAD, CHASER, BROADCAST, WEAPONS } from '../src/weapons/weapons';

function fire(w: typeof PING, focus = false) {
  const pool = new BulletPool(32);
  w.fire({ x: 100, y: 500, focus, pool });
  return pool.active.slice(0, pool.count);
}

describe('weapons', () => {
  it('fire upward as player bullets tagged with their shot type (Spam: backward, Bounce: all round)', () => {
    for (const w of WEAPONS.filter((x) => x !== STREAM)) {
      const shots = fire(w);
      expect(shots.length).toBeGreaterThan(0);
      for (const b of shots) {
        expect(b.faction).toBe('player');
        expect(b.shot).toBe(w.shot);
        if (w === SPAM) expect(b.vy).toBeGreaterThan(0);
        else if (w !== BOUNCE) expect(b.vy).toBeLessThan(0);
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

  it('spread fires a 5-way fan that narrows in focus mode', () => {
    const wide = fire(BROADCAST);
    const narrow = fire(BROADCAST, true);
    expect(wide).toHaveLength(5);
    const width = (s: typeof wide) => Math.max(...s.map((b) => b.vx)) - Math.min(...s.map((b) => b.vx));
    expect(width(narrow)).toBeLessThan(width(wide));
  });

  it('payload is slow, the biggest shot, heavy, and fully wind-driven', () => {
    const [b] = fire(PAYLOAD);
    expect(b.speed()).toBeLessThan(PING.bullet.speed);
    for (const w of WEAPONS) if (w !== PAYLOAD) expect(b.radius).toBeGreaterThan(w.bullet.radius);
    expect(b.windFactor).toBe(1);
    expect(b.motion).toBe('sine');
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
    expect(b.turnRate).toBe(SHOTS.chaser.homing!.turnRate);
    expect(b.homeTicks).toBe(SHOTS.chaser.homing!.ticks);
    expect(b.speed()).toBeLessThan(PING.bullet.speed / 2);
  });

  it('seeker shots are fewer and bigger than needle shots, with a comet tail', () => {
    expect(CHASER.fireInterval).toBeGreaterThan(PING.fireInterval * 2);
    expect(CHASER.bullet.radius).toBeGreaterThan(PING.bullet.radius);
    expect(SHOTS.chaser.look).toBe('comet');
    expect(SHOTS.bounce.look).toBe('spin');
  });

  it('bounce fires six balls evenly all round, none of them level', () => {
    const shots = fire(BOUNCE);
    expect(shots).toHaveLength(6);
    expect(shots.every((b) => b.ricochet)).toBe(true);
    const angles = shots.map((b) => Math.atan2(b.vy, b.vx)).sort((x, y) => x - y);
    for (let i = 1; i < 6; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(Math.PI / 3);
    for (const b of shots) expect(Math.abs(b.vy)).toBeGreaterThanOrEqual(b.speed() / 2 - 1e-9);
  });

  it('cluster fires a wind-carried shell that bursts on impact, not in flight', () => {
    const [b] = fire(SPAM);
    expect(b.emit).toBeNull();
    expect(SHOTS.spam.impact).toBeDefined();
    expect(b.windFactor).toBeGreaterThan(0.8);
  });

  it('laser fires no bullets: it is a beam', () => {
    expect(fire(STREAM)).toHaveLength(0);
    expect(SHOTS.stream.beam).toBeDefined();
  });

  it('cluster fires backward from the tail, and may wrap once off the bottom', () => {
    const [b] = fire(SPAM);
    expect(b.y).toBeGreaterThan(500);
    expect(b.wrapsBottom).toBe(1);
    expect(b.wraps).toBe(0);
  });
});

describe('shot looks', () => {
  function fire(w: typeof BROADCAST) {
    const pool = new BulletPool(64);
    w.fire({ x: 240, y: 600, focus: false, pool });
    return pool.active.slice(0, pool.count);
  }

  it("only Broadcast's centre pellet is a ring; the side pellets are plain", () => {
    const looks = fire(BROADCAST).map(lookOf);
    expect(looks.filter((l) => l === 'ring')).toHaveLength(1);
    expect(looks.filter((l) => l === undefined)).toHaveLength(4);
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
    const drainOnly = Math.max(BROADCAST.bullet.radius, SHOTS.spam.impact!.radius);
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

describe('Spam airburst', () => {
  function shell() {
    const pool = new BulletPool(64);
    SPAM.fire({ x: 240, y: 560, focus: false, pool });
    return { pool, b: pool.active[0], rng: new Rng(3) };
  }
  const Y = SHOTS.spam.airburstY!;

  it('does not burst on the way out, before it has wrapped', () => {
    const { pool, b, rng } = shell();
    b.y = Y + AIRBURST_JITTER + 10;
    expect(tickAirburst(b, pool, rng)).toBe(false);
    expect(pool.count).toBe(1);
    expect(b.burstY).toBe(0);
  });

  it('after wrapping, picks its own height within the jitter and bursts there into a full ring', () => {
    const { pool, b, rng } = shell();
    b.wrapsBottom = 0;
    b.y = 0;
    expect(tickAirburst(b, pool, rng)).toBe(false);
    expect(Math.abs(b.burstY - Y)).toBeLessThanOrEqual(AIRBURST_JITTER);
    b.y = b.burstY - 1;
    expect(tickAirburst(b, pool, rng)).toBe(false);
    b.y = b.burstY;
    expect(tickAirburst(b, pool, rng)).toBe(true);
    const frags = pool.active.slice(0, pool.count);
    expect(frags).toHaveLength(SHOTS.spam.impact!.count);
    expect(frags.every((f) => f.drainOnly && f.faction === 'player')).toBe(true);
    expect(frags.some((f) => f.vy < 0) && frags.some((f) => f.vy > 0)).toBe(true);
  });

  it('different shells burst at different heights', () => {
    const rng = new Rng(5);
    const heights = new Set<number>();
    for (let i = 0; i < 6; i++) {
      const pool = new BulletPool(64);
      SPAM.fire({ x: 240, y: 560, focus: false, pool });
      const b = pool.active[0];
      b.wrapsBottom = 0;
      b.y = 0;
      tickAirburst(b, pool, rng);
      heights.add(Math.round(b.burstY));
    }
    expect(heights.size).toBeGreaterThan(3);
  });

  it('echoes never airburst', () => {
    const { pool, b, rng } = shell();
    b.wrapsBottom = 0;
    b.faction = 'enemy';
    b.y = Y + AIRBURST_JITTER + 10;
    expect(tickAirburst(b, pool, rng)).toBe(false);
  });
});

describe('weapon levels', () => {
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

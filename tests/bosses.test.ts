import { describe, expect, it } from 'vitest';
import { applySpec, type Bullet } from '../src/bullets/bullet';
import { stepEmitter } from '../src/bullets/emitter';
import { bounceEdges, stepBullet, stepReturn } from '../src/bullets/motion';
import { canHit } from '../src/bullets/laser';
import { BulletPool } from '../src/bullets/pool';
import { hasTail, isPale, launchShot, lookOf, SHOTS, WHITE, type ShotType } from '../src/bullets/shots';
import { H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import { SCHEMES } from '../src/enemies/bossColours';
import { BOSS_MOVES } from '../src/enemies/bossMoves';
import { advancePhase, createEnemy, totalShield, WAVE_SHARE, type Enemy } from '../src/enemies/enemy';
import { DEPARTMENTS, FEATURED, newRun, type LevelId } from '../src/run/run';
import { beamHit, hitShield, SHIELDS, tickShield, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { bossGalleryFromUrl, bossLevel, MOVES_PER_FIGHT, pickMoves, spawnBoss } from '../src/stage/bosses';
import { levelScript, PACE } from '../src/stage/levels';

const LEVELS = Object.keys(BOSS_MOVES) as LevelId[];

/** An arena that keeps every enemy spawned; `spawned` are those of the current section. */
function arena(seed = 1) {
  const log = { spawned: [] as Enemy[], sections: [] as Enemy[][], cleared: false };
  let building: Enemy[] | null = null;
  const next = () => {
    log.sections.push(log.spawned);
    log.spawned = [];
  };
  const a: Arena = {
    pool: new BulletPool(4000),
    rng: new Rng(seed),
    player: { x: W / 2, y: H - 80 },
    enemyCount: () => 0,
    finalBursting: () => false,
    spawn: (e) => ((building ?? log.spawned).push(e), e),
    retreatAll() {},
    caption() {},
    build(wave) {
      const built: Enemy[] = (building = []);
      wave();
      building = null;
      return built;
    },
    beginSection() {},
    beginWave() {},
    waveClear() {},
    sectionClear: next,
    stageClear() {
      next();
      log.cleared = true;
    },
  };
  return { a, log };
}

describe('boss moves', () => {
  it('every boss has at least enough for a fight, all with different names', () => {
    for (const id of LEVELS) expect(BOSS_MOVES[id].length, id).toBeGreaterThanOrEqual(MOVES_PER_FIGHT);
    const names = LEVELS.flatMap((id) => BOSS_MOVES[id].map((m) => m.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it('a fight has three different ones, in an order that varies', () => {
    const orders = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const names = pickMoves(new Rng(seed), 'legal').map((m) => m.name);
      expect(new Set(names).size).toBe(MOVES_PER_FIGHT);
      orders.add(names.join());
    }
    expect(orders.size).toBeGreaterThan(2);
  });

  const LEVELLED = (id: LevelId, name: string) => id === 'finance' || ['carbon footprint', 'biophilic design', 'greenwashing', 'circularity', 'loopholes', 'poison pill'].includes(name);
  const moves = LEVELS.flatMap((id) => BOSS_MOVES[id].flatMap((m) => (LEVELLED(id, m.name) ? [1, 2, 3, 4, 5] : [1]).map((level) => ({ id, m, level, name: `${m.name}, level ${level}` }))));
  it.each(moves)("$name: keeps firing, in all of its boss's colours and no others, and never on top of you", ({ id, m, level }) => {
    const { a, log } = arena();
    const e = spawnBoss(a, id, ['finance', 'legal', 'audit'], 1, [m], 'plain', level);
    let last = 0;
    const colours = new Set<number>();
    for (let t = 0; t < 1200; t++) {
      e.t++;
      e.move(e);
      const before = a.pool.count;
      // Bullets that something may burst out of.
      const shown = a.pool.active.slice(0, before).map((b) => ({ x: b.x, y: b.y }));
      e.script!.step();
      for (let i = before; i < a.pool.count; i++) {
        const b = a.pool.active[i];
        last = t;
        // A bullet's own colour, and that of what it fires.
        colours.add(b.tint);
        for (let c = b.emit?.child; c; c = c.emit?.child) {
          if (c.tint !== undefined) colours.add(c.tint);
          if (c.beam) colours.add(c.beam.tint);
        }
        // Lasers show a warning line first, or are placed off the screen as they appear.
        if (b.length > 0 && b.arming === 0) expect(Math.min(b.x, W - b.x, b.y, H - b.y)).toBeLessThan(0);
        else if (b.length > 0) expect(b.arming).toBeGreaterThan(m.name === 'biophilic design' ? 45 : 55);
        // What appears on you is harmless at first.
        else if (b.arming > 0) expect(b.arming).toBeGreaterThan(55);
        else if (!shown.some((p) => p.x === b.x && p.y === b.y)) expect(Math.hypot(b.x - a.player.x, b.y - a.player.y)).toBeGreaterThan(70);
      }
      // Some change colour later.
      if (t % 30 === 0) for (const b of a.pool.active.slice(0, a.pool.count)) colours.add(b.tint);
    }
    expect(log.spawned).toEqual([e]);
    expect(last).toBeGreaterThan(800);
    // White is for its pushback, and cream is too close to it.
    expect([...colours].some(isPale)).toBe(false);
    // Greenwashing's blue drops only come once its bullets have met, and none move here: they have a test of their own.
    const { second, ...rest } = SCHEMES[id];
    expect(colours).toEqual(new Set(Object.values(m.name === 'greenwashing' ? rest : { second, ...rest })));
  });
});

describe("a boss's movement", () => {
  const move = (name: string) => BOSS_MOVES.finance.find((m) => m.name === name)!;
  /** Where it is every tick. If there is a second attack, the first shield bar breaks at tick 700. */
  const track = (moves: string[], seed = 1) => {
    const e = spawnBoss(arena(seed).a, 'finance', ['finance', 'legal', 'audit'], 1, moves.map(move));
    return Array.from({ length: 2000 }, (_, t) => {
      if (t === 700) advancePhase(e);
      e.t++;
      e.move(e);
      return { x: e.x, y: e.y };
    });
  };

  it('in Profit Margin is a dash sideways, then a stop, on the screen and at one height', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const at = track(['profit margin'], seed).slice(120);
      const still = at.filter((p, i) => i > 0 && p.x === at[i - 1].x).length / at.length;
      expect(still).toBeGreaterThan(0.75);
      expect(new Set(at.map((p) => Math.round(p.x))).size).toBeGreaterThan(50);
      for (const p of at) {
        expect(p.y).toBe(130);
        expect(Math.abs(p.x - W / 2)).toBeLessThanOrEqual(W / 2 - 80);
      }
    }
  });

  it('glides into that of the next attack, without a jump', () => {
    for (const moves of [['compound interest', 'profit margin'], ['profit margin', 'compound interest'], ['clawback provision', 'cost containment']]) {
      const at = track(moves);
      for (let t = 690; t < 790; t++) expect(Math.hypot(at[t + 1].x - at[t].x, at[t + 1].y - at[t].y)).toBeLessThan(20);
    }
  });
});

describe('Clawback Provision', () => {
  it('closes in from off the screen in even circles that land on the boss as it moves', () => {
    for (const level of [1, 2, 4]) {
      const { a } = arena();
      a.pool.enemyPace = 0.8;
      const e = spawnBoss(a, 'finance', ['finance'], 1, [BOSS_MOVES.finance.find((m) => m.name === 'clawback provision')!], 'plain', level);
      const where = new Set<number>();
      let landed = 0;
      for (let t = 0; t < 1800; t++) {
        e.t++;
        e.move(e);
        const before = a.pool.count;
        e.script!.step();
        for (const b of a.pool.active.slice(before, a.pool.count).filter((b) => b.motion === 'return')) expect(Math.min(b.x, W - b.x, b.y, H - b.y)).toBeLessThan(0);
        for (const b of a.pool.active.slice(0, a.pool.count).filter((b) => b.motion === 'return')) {
          stepReturn(b, b.anchorX, b.anchorY);
          stepBullet(b);
          if (--b.life > 0) continue;
          // All at the edge of its shield, whichever side they came from.
          expect(Math.abs(Math.hypot(b.x - e.x, b.y - e.y) - 46)).toBeLessThan(2);
          where.add(Math.round(e.x));
          landed++;
          a.pool.release(b);
        }
      }
      expect(landed).toBeGreaterThan(100);
      expect(where.size).toBeGreaterThan(2);
    }
  });
});

describe('Carbon Footprint', () => {
  const start = (level: number) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'carbon footprint')!], 'plain', level);
    const emissions = () => a.pool.active.slice(0, a.pool.count).filter((b) => b.tint === SCHEMES.sustainability.third);
    const tick = (fires = true) => {
      e.t++;
      e.move(e);
      if (fires) e.script!.step();
      for (let i = a.pool.count - 1; i >= 0; i--) {
        const b = a.pool.active[i];
        stepBullet(b);
        if (b.arming > 0) b.arming--;
        if (stepEmitter(b, a.pool, a.player)) a.pool.release(b);
      }
    };
    return { a, emissions, tick };
  };

  it('makes an emission where you are at a steady beat, harmless until you have had time to leave', () => {
    const { a, emissions, tick } = start(1);
    const born = new Set<number>();
    for (let t = 0; t < 300; t++) {
      a.player.x = W / 2 + 60 * Math.sin(t / 40);
      const before = new Set(emissions());
      tick();
      for (const b of emissions()) {
        if (before.has(b)) continue;
        born.add(t);
        expect(Math.hypot(b.x - a.player.x, b.y - a.player.y)).toBeLessThan(1);
        expect(b.arming).toBeGreaterThan(55);
      }
    }
    const at = [...born];
    expect(at.length).toBeGreaterThan(3);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBe(60);
    expect(emissions().some(canHit)).toBe(true);
  });

  it('sends every one of them off the screen in the end, in pieces at levels 4 and 5', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const { a, emissions, tick } = start(level);
      for (let t = 0; t < 200 && !emissions().length; t++) tick();
      const [first] = emissions();
      const { x, y } = first;
      let most = 0;
      for (let t = 0; t < 1500; t++) {
        tick(false);
        most = Math.max(most, emissions().length);
      }
      expect(most).toBe(level >= 4 ? 4 : 1);
      for (const b of emissions()) expect(Math.hypot(b.x - x, b.y - y)).toBeGreaterThan(800);
      expect(a.pool.count).toBeGreaterThan(0);
    }
  });

  it('splits each water drop into three smaller ones at levels 3 and 5 only', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const { a, tick } = start(level);
      const drops = () => a.pool.active.slice(0, a.pool.count).filter((b) => b.look === 'drop');
      while (!drops().length) tick();
      const [{ radius }] = drops();
      const first = drops().length;
      for (let t = 0; t < 110; t++) tick(false);
      const twist = level === 3 || level === 5;
      expect(drops()).toHaveLength(twist ? first * 3 : first);
      for (const b of drops()) expect(b.radius < radius).toBe(twist);
    }
  });
});

describe('Greenwashing', () => {
  it.each([1, 2, 3, 4, 5])('level %i: brings the gap you are in under the boss, at the start, after a bomb, and if you get into another', (level) => {
    for (const [x, y] of [[60, 560], [420, 560], [30, 200], [450, 300], [240, 400]]) {
      const { a } = arena();
      const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'greenwashing')!], 'plain', level);
      const p = a.player;
      [p.x, p.y] = [x, y];
      let blue = 0;
      let nearest = Infinity;
      const drops = () => a.pool.active.slice(0, a.pool.count).filter((b) => b.look === 'drop' && b.tint === SCHEMES.sustainability.main);
      /** How far round the boss from the player (radians). */
      const round = (b: { x: number; y: number }) => {
        const [bx, by, px, py] = [b.x - e.x, b.y - e.y, p.x - e.x, p.y - e.y];
        return Math.atan2(px * by - py * bx, px * bx + py * by);
      };
      for (let t = 0; t < 1800; t++) {
        if (t === 600) {
          a.pool.clear();
          [p.x, p.y] = [W - x, y];
        }
        if (t === 1200) [p.x, p.y] = [W - p.x, p.y];
        e.t++;
        e.move(e);
        e.script!.step();
        for (const b of [...a.pool.active.slice(0, a.pool.count)]) stepBullet(b);
        blue += Number(a.pool.active.slice(0, a.pool.count).some((b) => b.tint === SCHEMES.sustainability.second));
        // Keep to the middle of the gap, no faster than a ship flies.
        const far = Math.hypot(p.x - e.x, p.y - e.y);
        const beside = drops().filter((b) => Math.abs(Math.hypot(b.x - e.x, b.y - e.y) - far) < 25).map(round);
        if (beside.length) {
          const middle = (Math.min(...beside.filter((r) => r > 0)) + Math.max(...beside.filter((r) => r <= 0))) / 2;
          const ang = Math.atan2(p.y - e.y, p.x - e.x) + Math.max(-4 / far, Math.min(4 / far, middle));
          [p.x, p.y] = [e.x + Math.cos(ang) * far, e.y + Math.sin(ang) * far];
        }
        // It may land on a hose when it is put somewhere else.
        if (t < 1200 || t > 1300) expect(Math.min(Infinity, ...drops().map((b) => Math.hypot(b.x - p.x, b.y - p.y) - b.radius))).toBeGreaterThan(5);
        // Within 10 seconds of each: at levels 4 and 5 this player gets carried along as the hoses spin, and has to come back.
        nearest = t % 600 ? Math.min(nearest, Math.abs(Math.atan2(p.x - e.x, p.y - e.y))) : Infinity;
        if (t % 600 === 599) expect(level > 1 ? nearest : Math.abs(Math.atan2(p.x - e.x, p.y - e.y))).toBeLessThan(level > 1 ? 0.3 : 0.6);
      }
      // The dirt they painted has burst into blue drops.
      expect(blue).toBeGreaterThan(0);
    }
  });
});

describe("Greenwashing's rings of dirt", () => {
  it.each([[1, 1, 0], [2, 2, 0], [3, 2, 1], [4, 2, 0], [5, 2, 1]])('level %i: %i that stop, and %i that leave the screen', (level, stop, leave) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'greenwashing')!], 'plain', level);
    const gold = () => a.pool.active.slice(0, a.pool.count).filter((b) => b.tint === SCHEMES.sustainability.third);
    while (!gold().length) {
      e.t++;
      e.move(e);
      e.script!.step();
    }
    expect(gold().length).toBe(16 * (stop + leave));
    // Six seconds on, just the ones that stopped are left.
    const first = new Set(gold());
    const kept = new Set<Bullet>();
    for (let t = 0; t < 360; t++) for (const b of first) stepBullet(b);
    for (const b of first) if (Math.hypot(b.x - e.x, b.y - e.y) < 400) kept.add(b);
    expect(kept.size).toBe(16 * stop);
    // Even the corners of the screen are nearer than where the others are by then.
    for (const b of first) if (!kept.has(b)) expect(Math.hypot(b.x - e.x, b.y - e.y)).toBeGreaterThan(Math.hypot(W / 2, H - e.y) + b.radius);
  });
});

describe('Greenwashing, levels 4 and 5', () => {
  it.each([4, 5])('level %i: turns up to 26 degrees either way, with ten hoses', (level) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'greenwashing')!], 'plain', level);
    const counts = new Set<number>();
    /** How far round from straight down the middle of your cone is, each time the hoses spray (radians). */
    const middles: number[] = [];
    const spins: number[] = [];
    let started = 0;
    [a.player.x, a.player.y] = [W / 2, 230];
    for (let t = 0; t < 1500; t++) {
      const before = a.pool.count;
      e.t++;
      e.move(e);
      e.script!.step();
      const fresh = a.pool.active.slice(before, a.pool.count).filter((b) => b.look === 'drop' && b.tint === SCHEMES.sustainability.main);
      if (fresh.length) {
        counts.add(fresh.length);
        started ||= t;
        const middle = Math.atan2(-fresh[0].vx, fresh[0].vy) - Math.PI / 10;
        // Once it has swung to one side, it spins round both ways, and then swings to the other.
        if ((t - started) % 430 > 135 && (t - started) % 430 <= 295) {
          spins.push(middle);
        } else middles.push(middle);
        // Keep to the same cone, close to the boss.
        const at = middles.at(-1)!;
        [a.player.x, a.player.y] = [e.x - Math.sin(at) * 100, e.y + Math.cos(at) * 100];
      }
      for (const b of [...a.pool.active.slice(0, a.pool.count)]) stepBullet(b);
    }
    expect(counts).toEqual(new Set([10]));
    expect(Math.max(...middles)).toBeCloseTo(0.45, 1);
    expect(Math.min(...middles)).toBeCloseTo(-0.45, 1);
    expect(Math.min(...spins)).toBeLessThan(-2.5);
    expect(Math.max(...spins)).toBeGreaterThan(2.5);
  });
});

describe('Circularity', () => {
  it.each([[1, 7.5], [2, 3.75], [4, 2.5]])('level %i: the boss stops at one side and then the other to send out its leaves, every %f seconds', (level, seconds) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'circularity')!], 'plain', level);
    const from: number[] = [];
    const at: number[] = [];
    for (let t = 0; t < 4000; t++) {
      const was = e.x;
      e.t++;
      e.move(e);
      e.script!.step();
      if (a.pool.active.slice(0, a.pool.count).some((b) => b.look === 'leaf')) {
        // Standing still as they set off.
        expect(e.x).toBeCloseTo(was);
        from.push(Math.round(e.x));
        at.push(t);
      }
      a.pool.clear();
    }
    expect(from.length).toBeGreaterThan(3);
    from.forEach((x, i) => expect(x).toBe(i % 2 ? W - from[0] : from[0]));
    expect(Math.abs(from[0] - W / 2)).toBe(110);
    expect(new Set(at.slice(1).map((t, i) => t - at[i]))).toEqual(new Set([seconds * 60]));
  });

  it.each([[1, 0], [2, 0], [3, 1], [4, 0], [5, 1]])('level %i: %i extra large with each ring of leaves, which comes at you and leaves the screen', (level, large) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'circularity')!], 'plain', level);
    [a.player.x, a.player.y] = [150, 480];
    let rings = 0;
    for (let t = 0; t < 1500; t++) {
      e.t++;
      e.move(e);
      e.script!.step();
      const ring = a.pool.active.slice(0, a.pool.count);
      a.pool.clear();
      if (!ring.length) continue;
      rings++;
      const giants = ring.filter((b) => b.radius > 20);
      expect(giants.length).toBe(ring[0].look === 'leaf' ? large : 0);
      for (const b of giants) {
        let nearest = Infinity;
        for (let k = 0; k < 400; k++) {
          stepBullet(b);
          nearest = Math.min(nearest, Math.hypot(b.x - 150, b.y - 480));
        }
        expect(nearest).toBeLessThan(5);
        expect(b.x < -b.radius || b.x > W + b.radius || b.y > H + b.radius).toBe(true);
      }
    }
    expect(rings).toBeGreaterThan(3);
  });
});

describe('Biophilic Design', () => {
  it.each([1, 2])('level %i: splits, flies at you or a spot near you, and becomes a laser from the edge of the screen to the boss', (level) => {
    const { a } = arena();
    const e = spawnBoss(a, 'sustainability', ['finance'], 1, [BOSS_MOVES.sustainability.find((m) => m.name === 'biophilic design')!], 'plain', level);
    const { main, second, third } = SCHEMES.sustainability;
    const seen: number[] = [];
    let [aimed, back] = [0, 0];
    const isLeaf = (b: Bullet) => b.look === 'leaf';
    for (let t = 0; t < 1500; t++) {
      e.t++;
      e.move(e);
      // One throw.
      if (!seen.length) e.script!.step();
      for (let i = a.pool.count - 1; i >= 0; i--) {
        const b = a.pool.active[i];
        if (!seen.includes(b.tint)) seen.push(b.tint);
        stepBullet(b);
        if (bounceEdges(b, W, H)) {
          expect(b.tint).toBe(third);
          expect(canHit(b)).toBe(false);
          expect(b.arming).toBeGreaterThan(45);
          expect(Math.abs(Math.hypot(b.x - e.x, b.y - e.y) - 54)).toBeLessThan(1);
          back++;
        }
        if (b.arming > 0) b.arming--;
        if (b.life > 0 && --b.life === 0) {
          a.pool.release(b);
          continue;
        }
        const before = a.pool.count;
        if (!stepEmitter(b, a.pool, a.player)) continue;
        const c = a.pool.active[before];
        // At level 1 the middle one of the three.
        if (level === 1 && c) {
          const middle = a.pool.active[before + 1];
          expect(isLeaf(middle)).toBe(true);
          expect(Math.atan2(middle.vy, middle.vx)).toBeCloseTo(Math.atan2(a.player.y - middle.y, a.player.x - middle.x));
          aimed++;
        } else if (b.tint === main && c) {
          expect(isLeaf(c)).toBe(true);
          // How far from you its line passes.
          expect(Math.abs((a.player.x - c.x) * c.vy - (a.player.y - c.y) * c.vx) / Math.hypot(c.vx, c.vy)).toBeLessThanOrEqual(80);
          aimed++;
        }
        a.pool.release(b);
      }
    }
    expect(seen).toEqual([second, main, third]);
    // Of the pieces that turn into leaves, those that got off the screen first are gone.
    if (level === 1) expect([aimed, back]).toEqual([1, 3]);
    else expect(back).toBe(aimed);
    expect(aimed).toBeGreaterThan(0);
    expect(a.pool.count).toBe(0);
  });
});

describe('Cost Containment', () => {
  const containment = BOSS_MOVES.finance.find((m) => m.name === 'cost containment')!;
  /** The squares that lasers of one kind (an outline never arms) make: middle and half their width. */
  const boxes = (a: Arena, outline: boolean) => {
    const lasers = a.pool.active.slice(0, a.pool.count).filter((b) => b.length > 1 && (b.arming === Infinity) === outline && b.life === 0);
    const squares: { x: number; y: number; half: number }[] = [];
    while (lasers.length) {
      // Each side starts where the one before ends.
      const sides = [lasers.pop()!];
      for (;;) {
        const { x, y } = sides[sides.length - 1];
        const next = lasers.findIndex((b) => {
          const v = b.speed();
          return Math.hypot(b.x - (b.vx / v) * b.length - x, b.y - (b.vy / v) * b.length - y) < 0.01;
        });
        if (next < 0) break;
        sides.push(...lasers.splice(next, 1));
      }
      const mean = (k: 'x' | 'y') => sides.reduce((sum, b) => sum + b[k], 0) / 4;
      if (sides.length === 4) squares.push({ x: mean('x'), y: mean('y'), half: sides[0].length / 2 });
    }
    return squares;
  };

  it('shuts its lasers on the outline, which is on the screen and smaller at every level', () => {
    const halves: number[] = [];
    for (let level = 1; level <= 5; level++) {
      const { a } = arena(level);
      const e = spawnBoss(a, 'finance', ['finance'], 1, [containment], 'plain', level);
      let shut = 0;
      for (let t = 0; t < 1500; t++) {
        e.t++;
        e.move(e);
        const before = boxes(a, true);
        e.script!.step();
        const after = boxes(a, true);
        // An outline goes as its lasers shut on it.
        const gone = before.length > after.length ? before.filter((o) => !after.some((p) => p.x === o.x && p.y === o.y)) : [];
        for (const outline of gone) {
          shut++;
          expect(boxes(a, false).some((l) => Math.hypot(l.x - outline.x, l.y - outline.y) < 0.1 && Math.abs(l.half - 7 - outline.half) < 0.1)).toBe(true);
          expect(outline.x - outline.half).toBeGreaterThan(0);
          expect(outline.x + outline.half).toBeLessThan(W);
          expect(outline.y + outline.half).toBeLessThan(H);
          halves[level - 1] = outline.half;
        }
      }
      expect(shut).toBeGreaterThan(1);
    }
    for (let i = 1; i < 5; i++) expect(halves[i]).toBeLessThan(halves[i - 1]);
  });

  it('has the boss go over to above each square, without a jump', () => {
    const { a } = arena(5);
    const e = spawnBoss(a, 'finance', ['finance'], 1, [containment], 'plain', 5);
    let [x, since, above] = [e.x, 0, 0];
    let newest = { x: -1, y: -1 };
    for (let t = 0; t < 2400; t++) {
      e.t++;
      e.move(e);
      e.script!.step();
      expect(Math.abs(e.x - x)).toBeLessThan(13);
      x = e.x;
      const fresh = boxes(a, true).find((s) => e.sent && Math.abs(s.x - e.sent.to) < 0.01);
      if (fresh && fresh.x !== newest.x) [newest, since] = [fresh, t];
      if (t > 200 && t === since + 70) {
        expect(e.x).toBeCloseTo(newest.x);
        above++;
      }
    }
    expect(above).toBeGreaterThan(3);
  });

  it('starts as a harmless red patch, with the outline only when the burst comes', () => {
    const { a } = arena(1);
    const e = spawnBoss(a, 'finance', ['finance'], 1, [containment], 'plain', 1);
    const all = () => a.pool.active.slice(0, a.pool.count);
    while (!a.pool.count) e.script!.step();
    expect(all()).toHaveLength(1);
    const [patch] = all();
    const { x, y, length, radius, life } = patch;
    expect(canHit(patch)).toBe(false);
    // It is there until the very tick of the burst, as bullets age on the tick they appear too.
    for (let t = 1; t < life - 1; t++) e.script!.step();
    expect(all()).toHaveLength(1);
    e.script!.step();
    expect(all().some((b) => b.look === 'coin')).toBe(true);
    const [square] = boxes(a, true);
    expect([square.x, square.y, square.half]).toEqual([x - length / 2, y, radius]);
  });

  it('keeps a square clear of the one before that is still there', () => {
    for (const level of [3, 5]) {
      const { a } = arena(level);
      const e = spawnBoss(a, 'finance', ['finance'], 1, [containment], 'plain', level);
      let both = 0;
      let red = 0;
      let nearest = Infinity;
      for (let t = 0; t < 12000; t++) {
        e.script!.step();
        const [one, two] = boxes(a, true);
        // Shut in one square, you can see the lasers of the next, but they don't reach you.
        const lit = boxes(a, false).sort((p, q) => p.half - q.half);
        if (lit.length > 1 && lit[0].half < 100) {
          red++;
          const [inner, outer] = lit;
          expect(Math.hypot(Math.abs(inner.x - outer.x) + inner.half, Math.abs(inner.y - outer.y) + inner.half)).toBeLessThan(outer.half);
        }
        // You are in the square that shuts, as you must be.
        if (one && !two) Object.assign(a.player, { x: one.x, y: one.y });
        if (!two) continue;
        both++;
        nearest = Math.min(nearest, Math.max(Math.abs(one.x - two.x), Math.abs(one.y - two.y)) - one.half - two.half);
      }
      expect(both).toBeGreaterThan(1000);
      expect(red).toBeGreaterThan(500);
      expect(nearest).toBeGreaterThan(55);
    }
  });

  it('leaves alone whatever bullets take the place of lasers that a bomb cleared', () => {
    const { a } = arena();
    const e = spawnBoss(a, 'finance', ['finance'], 1, [containment], 'plain', 1);
    for (let t = 0; t < 100; t++) e.script!.step();
    a.pool.clear();
    const others = Array.from({ length: 60 }, () => a.pool.alloc()!);
    for (let t = 0; t < 100; t++) e.script!.step();
    for (const b of others) expect([b.x, b.y, b.length]).toEqual([0, 0, 0]);
  });
});

describe('boss levels', () => {
  it('rise with the place in the run and the difficulty, except for Procurement and the Director', () => {
    const levels = (mode: 'office' | 'overtime' | 'burnout') => {
      const run = { ...newRun(new Rng(1)), mode };
      return run.route.map((_, at) => bossLevel(run, at));
    };
    expect(levels('office')).toEqual([1, 1, 2, 3, 1]);
    expect(levels('overtime')).toEqual([2, 2, 3, 4, 2]);
    expect(levels('burnout')).toEqual([3, 3, 4, 5, 3]);
  });
});

describe('boss colours', () => {
  it('no two bosses have the same main one, and a department\'s is its shield\'s', () => {
    expect(new Set(LEVELS.map((id) => SCHEMES[id].main)).size).toBe(LEVELS.length);
    for (const dept of DEPARTMENTS) expect(SCHEMES[dept].main, dept).toBe(SHIELDS[FEATURED[dept]].color);
  });
});

describe("a boss's pushback", () => {
  const TYPES = Object.keys(SHIELDS) as ShieldId[];
  /** Hits an enemy of this kind until its shield breaks; returns the colours of all that comes back. */
  const pushback = (kind: 'boss' | 'grunt', shield: ShieldId, shot: ShotType) => {
    const pool = new BulletPool(3000);
    const ctx = { pool, rng: new Rng(1), target: { x: W / 2, y: H - 80 } };
    // Its second bar, to check that the colour outlasts the first.
    const e = createEnemy({ kind, phases: [{ shield: 'plain', max: 10 }, { shield, max: 40 }], move: () => {} });
    advancePhase(e, 0);
    for (let n = 0; n < 60 && e.shield.value > 0; n++) {
      if (shot === 'stream') beamHit(e.shield, 3, 200, 100, ctx);
      const b = pool.alloc()!;
      applySpec(b, SHOTS[shot].spec, -Math.PI / 2);
      b.faction = 'player';
      launchShot(b, SHOTS[shot]);
      hitShield(e.shield, b, 200, 100, ctx);
      for (let t = 0; t < 15; t++) tickShield(e.shield, 200, 100, ctx);
    }
    return new Set(pool.active.slice(0, pool.count).filter((b) => b.faction === 'enemy').map((b) => b.tint));
  };

  it.each(TYPES)('%s: is white whatever you shoot, and an ordinary enemy keeps its colour', (shield) => {
    for (const shot of Object.keys(SHOTS) as ShotType[]) {
      expect([...pushback('boss', shield, shot)], shot).toEqual([WHITE]);
      expect([...pushback('grunt', shield, shot)], shot).toEqual([SHIELDS[shield].color]);
    }
  });
});

describe('homing bullets', () => {
  it('keep their tail while they home, whatever they look like', () => {
    const { a } = arena();
    const m = BOSS_MOVES.audit.find((x) => x.name === 'follow-ups')!;
    const e = spawnBoss(a, 'audit', [], 1, [m]);
    for (let t = 0; t < 60; t++) e.script!.step();
    const b = a.pool.active[0];
    expect(lookOf(b)).toBe('target');
    expect(hasTail(b)).toBe(true);
    b.homeDist = 0;
    expect(hasTail(b)).toBe(false);
  });
});

describe('the last section of a level', () => {
  it.each(DEPARTMENTS)('%s: only its boss, with its own shield on every bar', (dept) => {
    const { a, log } = arena();
    const run = { ...newRun(new Rng(1)), route: ['intro', dept, 'boss'] as LevelId[], at: 1 };
    const script = levelScript(a, run);
    while (!log.cleared) script.next();
    expect(log.sections).toHaveLength(4);
    for (const wave of log.sections.slice(0, 3)) expect(wave.every((e) => e.kind === 'grunt')).toBe(true);
    const last = log.sections[3];
    expect(last.map((e) => e.kind)).toEqual(['boss']);
    expect(last[0].phases.map((p) => p.shield)).toEqual(Array(MOVES_PER_FIGHT).fill(FEATURED[dept]));
  });

  it("the Director wears the run's departments' shields, Procurement the Plain one", () => {
    const shields = (id: LevelId) => spawnBoss(arena().a, id, ['hr', 'comms', 'audit']).phases.map((p) => p.shield);
    expect(shields('boss')).toEqual(['synergy', 'alignment', 'disruption']);
    expect(shields('intro')).toEqual(['plain', 'plain', 'plain']);
  });
});

describe('how long a run lasts', () => {
  it.each([0, 1, 2, 3])('level %i: every wave has the shield set for its section', (at) => {
    for (let seed = 1; seed <= 15; seed++) {
      const { a, log } = arena(seed);
      // Each wave is one build(); keep them apart.
      const waves: Enemy[][] = [];
      const build = a.build;
      a.build = (wave) => {
        const built = build(wave);
        waves.push(built);
        return built;
      };
      const script = levelScript(a, { ...newRun(new Rng(seed)), at });
      while (!log.cleared) script.next();
      expect(waves).toHaveLength(10);
      waves.slice(0, 9).forEach((wave, i) => {
        // Without the cut that Resilience and Synergy shields get.
        const total = wave.reduce((t, e) => t + totalShield(e) / (WAVE_SHARE[e.shield.type] ?? 1), 0);
        const target = PACE[at].shield[Math.floor(i / 3)];
        // Rounding, and Blitz shields rounded up to whole bursts: up to 44% over, for 12 enemies sharing 300.
        expect(total).toBeGreaterThan(target * 0.9);
        expect(total).toBeLessThan(target * 1.45);
        for (const e of wave) {
          expect(e.shield.value).toBe(e.phases[0].max);
          expect(e.shield.burstThreshold).toBe(e.phases[0].burstThreshold);
        }
      });
    }
  });

  it('bosses have more shield the later they come, and Resilience ones less, which heals slower', () => {
    const boss = (id: LevelId, at?: number) => spawnBoss(arena().a, id, ['hr', 'comms', 'audit'], at);
    const totals = [boss('intro'), boss('legal', 1), boss('legal', 2), boss('legal', 3), boss('boss')].map(totalShield);
    expect(totals).toEqual([405, 840, 990, 1260, 1500]);
    expect(totalShield(boss('sustainability', 1))).toBe(714);
    const { shield } = boss('sustainability', 1);
    shield.value = 100;
    const ctx = { pool: new BulletPool(10), player: { x: 0, y: 0 }, rng: new Rng(1) } as never;
    for (let t = 0; t < 180; t++) tickShield(shield, 0, 0, ctx);
    expect(shield.value).toBe(100);
    for (let t = 0; t < 60; t++) tickShield(shield, 0, 0, ctx);
    expect(shield.value).toBeCloseTo(100 + 0.01 * shield.max);
  });
});

describe('the start of each shield bar', () => {
  it('has the boss unhurt for 5 seconds, and sending no pushback', () => {
    const pool = new BulletPool(100);
    const ctx = { pool, rng: new Rng(1), target: { x: W / 2, y: H - 80 } };
    const e = spawnBoss(arena().a, 'legal', ['legal', 'hr', 'comms']);
    const shoot = () => {
      const b = pool.alloc()!;
      applySpec(b, SHOTS.ping.spec, -Math.PI / 2);
      b.faction = 'player';
      launchShot(b, SHOTS.ping);
      hitShield(e.shield, b, 200, 100, ctx);
    };
    for (let bar = 0; bar < 3; bar++) {
      if (bar > 0) advancePhase(e);
      for (let t = 0; t < 300; t++) {
        shoot();
        tickShield(e.shield, 200, 100, ctx);
      }
      expect(e.shield.value).toBe(e.shield.max);
      expect(pool.count).toBe(0);
      shoot();
      expect(e.shield.value).toBeLessThan(e.shield.max);
      expect(pool.count).toBeGreaterThan(0);
      pool.clear();
    }
  });
});

describe('previewing bosses', () => {
  it('?boss= shows one boss or all of them, and &move= a single move', () => {
    expect(bossGalleryFromUrl('?boss=all')!.bosses).toHaveLength(LEVELS.length);
    expect(bossGalleryFromUrl('?boss=legal')).toEqual({ bosses: ['legal'] });
    expect(bossGalleryFromUrl('?boss=all&move=fine-print')).toEqual({ bosses: ['legal'], move: 'fine print' });
    expect(bossGalleryFromUrl('?boss=finance&level=4')).toEqual({ bosses: ['finance'], level: 4 });
    expect(bossGalleryFromUrl('?boss=nobody')).toBeNull();
    expect(bossGalleryFromUrl('?waves=3')).toBeNull();
  });
});

describe('Loopholes', () => {
  it('at level 1 fires every 2.4 seconds, and never while the boss moves', () => {
    const { a } = arena();
    const e = spawnBoss(a, 'legal', ['legal'], 1, [BOSS_MOVES.legal.find((m) => m.name === 'loopholes')!], 'plain', 1);
    const fired: number[] = [];
    const xs = new Set<number>();
    for (let t = 1; t <= 1800; t++) {
      e.t++;
      e.move(e);
      e.script!.step();
      const rings = a.pool.active.slice(0, a.pool.count).filter((b) => b.look === 'diamond');
      if (rings.length) {
        fired.push(t);
        xs.add(Math.round(e.x));
        // In the middle of a square.
        expect(Math.min(...[W / 2 - 144, W / 2, W / 2 + 144].map((x) => Math.abs(e.x - x)))).toBeLessThan(0.1);
      }
      a.pool.clear();
    }
    expect(fired.length).toBeGreaterThan(10);
    // The first one waits for the boss to be in its place.
    fired.slice(2).forEach((t, i) => expect(t - fired[i + 1]).toBe(144));
    expect(xs.size).toBeGreaterThan(1);
  });
});

describe('Poison Pill', () => {
  /** Runs it with you staying at `x`, then going up to the pill nearest to you from tick `near` on. Returns how near they came before that, when the first turned red, and the most there were at once. */
  function run(near = Infinity, x = W / 2) {
    const { a } = arena();
    a.player.x = x;
    a.player.y = 400;
    const e = spawnBoss(a, 'legal', ['legal'], 1, [BOSS_MOVES.legal.find((m) => m.name === 'poison pill')!], 'plain', 1);
    let closest = Infinity;
    let firstRed = Infinity;
    let most = 0;
    for (let t = 0; t < 1500; t++) {
      e.t++;
      e.move(e);
      e.script!.step();
      const live = [...a.pool.active.slice(0, a.pool.count)];
      for (const b of live) {
        stepBullet(b);
        if (b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) a.pool.release(b);
      }
      const pills = a.pool.active.slice(0, a.pool.count).filter((b) => b.look === 'pill');
      const far = pills.map((b) => Math.hypot(b.x - a.player.x, b.y - a.player.y));
      if (t < near) closest = Math.min(closest, ...far);
      if (t === near) {
        const { x, y } = pills[far.indexOf(Math.min(...far))];
        [a.player.x, a.player.y] = [x, y + 60];
      }
      if (pills.some((b) => b.tint === SCHEMES.legal.third)) firstRed = Math.min(firstRed, t);
      most = Math.max(most, pills.length);
    }
    return { closest, firstRed, most };
  }

  it('come in from off the screen and stop short of you, and wait until the next ring if you keep away', () => {
    const { closest, firstRed, most } = run();
    expect(closest).toBeGreaterThan(110);
    // 50 ticks before the first ring, 420 to the next.
    expect(firstRed).toBeGreaterThan(460);
    expect(firstRed).toBeLessThan(480);
    // So they never pile up.
    expect(most).toBeLessThanOrEqual(12);
  });

  it('go off without waiting where they come in beside you, if you stay by a wall', () => expect(run(Infinity, 20).firstRed).toBeLessThan(250));

  it('turn red when you come near', () => expect(run(300).firstRed).toBeLessThanOrEqual(301));
});

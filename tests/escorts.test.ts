import { describe, expect, it } from 'vitest';
import { H, PLAYER, W } from '../src/config';
import { stepEmitter } from '../src/bullets/emitter';
import { canHit, laserStrength } from '../src/bullets/laser';
import { bounceEdges, growLance, stepBullet, stepReturn } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import type { Bullet } from '../src/bullets/bullet';
import { Rng } from '../src/core/rng';
import { crossfire, risers, wall } from '../src/enemies/bossPatterns';
import type { EscortAttack } from '../src/enemies/escortPatterns';
import type { Enemy } from '../src/enemies/enemy';
import type { Arena } from '../src/stage/arena';
import { ESCORTS } from '../src/stage/escorts';
import { Kit, SQUADS, type Formation } from '../src/stage/squads';
import { SHIELDS } from '../src/shields/shields';
import { dressSwarm, SWARMS } from '../src/stage/swarms';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';

const PLAIN_SWARM_BULLET = 4;

/** Plays an escort or a squad on its own for `ticks`, calling `look` with every bullet on every tick, and `shot` with each bullet an enemy fires. */
function watch(formation: string | Formation, ticks: number, look: (b: Bullet, t: number) => void, shot?: (b: Bullet, e: Enemy) => void, seen?: (e: Enemy) => void, difficulty = 2, player = { x: W / 2, y: H - 80 }): void {
  const enemies: Enemy[] = [];
  const pool = new BulletPool(4000);
  const a = { pool, rng: new Rng(1), wind: { x: 0, y: 0 }, player, spawn: (e: Enemy) => (enemies.push(e), e) } as unknown as Arena;
  const f = typeof formation === 'string' ? ESCORTS.find((e) => e.name === formation)! : formation;
  f.build(new Kit(a, difficulty, 'plain', []));
  for (let t = 0; t < ticks; t++) {
    for (const e of enemies) {
      e.t++;
      e.move(e);
      seen?.(e);
      const before = pool.count;
      e.script?.step();
      for (let i = before; i < pool.count; i++) shot?.(pool.active[i], e);
    }
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      look(b, t);
      const back = b.motion === 'return' && stepReturn(b, b.anchorX, b.anchorY);
      stepBullet(b, a.wind);
      bounceEdges(b, W, H);
      growLance(b);
      const gone = b.y > H + 40 + b.length || b.y < -200 - b.length;
      if (b.arming > 0) b.arming--;
      if (back || gone || (b.life > 0 && --b.life === 0) || stepEmitter(b, pool, player)) pool.release(b);
    }
  }
}

describe('escorts', () => {
  it('are listed easiest first: 2 rated 1, 4 rated 2, and 5 each of 3 to 5', () => {
    expect(ESCORTS.map((e) => e.rating)).toEqual([1, 1, 2, 2, 2, 2, ...Array(5).fill(3), ...Array(5).fill(4), ...Array(5).fill(5)]);
  });

  it.each(ESCORTS.map((e) => e.name))('%s: fires, with bullets at least twice the size of a plain swarm bullet', (name) => {
    let seen = 0;
    watch(name, 900, (b) => {
      if (b.arming > 0) return;
      seen++;
      // A laser is as wide as it is thick, and very long.
      // Only the lawyer's sparks and the event organiser's confetti are small.
      const small = name === 'lawyer' || (name === 'event organiser' && b.look === 'square');
      if (b.length === 0) expect(b.radius).toBeGreaterThanOrEqual(small ? 5 : 2 * PLAIN_SWARM_BULLET);
    });
    expect(seen).toBeGreaterThan(0);
  });

  it.each(['lawyer', 'micromanager', 'management'])('%s: a thin line shows for a second where each laser will be, then all of it fires at once', (name) => {
    const ends = new Map<Bullet, { angle: number; from: number }>();
    let fired = 0;
    watch(name, 600, (b, t) => {
      if (b.length === 0) return;
      const angle = Math.atan2(b.vy, b.vx);
      const line = b.age > 0 ? ends.get(b) : undefined;
      if (!line) {
        expect(b.arming).toBeGreaterThan(55);
        ends.set(b, { angle, from: t });
      } else if (b.arming === 0) {
        fired++;
        expect(t - line.from).toBeGreaterThan(name === 'micromanager' ? 55 : 85);
        expect(angle).toBeCloseTo(line.angle, 5);
        // Longer than the screen from the first moment.
        expect(b.length).toBeGreaterThanOrEqual(Math.hypot(W, H) - 1);
      }
    });
    expect(ends.size).toBeGreaterThanOrEqual(2);
    expect(fired).toBeGreaterThan(0);
  });

  it("a laser fades in and out, and can only hit you in between, the lawyer's for about 48 ticks", () => {
    const seen: { strength: number; hits: boolean }[] = [];
    let laser: Bullet | null = null;
    watch('lawyer', 400, (b) => {
      if (b.length === 0 || (laser && b !== laser)) return;
      if (laser && b.age === 0) return;
      laser = b;
      seen.push({ strength: laserStrength(b), hits: canHit(b) });
    });
    const first = seen.slice(0, 153);
    expect(first.filter((s) => s.strength > 0 && s.strength < 1).length).toBeGreaterThan(20);
    expect(first.every((s) => s.hits === (s.strength === 1))).toBe(true);
    const window = first.filter((s) => s.hits).length;
    expect(window).toBeGreaterThanOrEqual(46);
    expect(window).toBeLessThanOrEqual(50);
  });

  it("management's lasers come one at a time, in harder waves too", () => {
    for (const difficulty of [3, 7]) {
      let most = 0;
      let now = 0;
      let last = -1;
      watch('management', 1500, (b, t) => {
        if (t !== last) now = 0;
        last = t;
        // Up to the end of the beam; it can't hit you while it fades.
        if (b.length > 0 && (b.arming > 0 || canHit(b))) most = Math.max(most, ++now);
      }, undefined, undefined, difficulty);
      expect(most).toBe(1);
    }
  });

  it('the consultant never stops firing', () => {
    let last = 0;
    let longest = 0;
    watch('consultant', 1200, (b, t) => {
      if (b.age !== 0) return;
      if (last) longest = Math.max(longest, t - last);
      last = t;
    });
    expect(last).toBeGreaterThan(1180);
    expect(longest).toBeLessThan(12);
  });

  it.each([...ESCORTS, ...SQUADS])('$name: every bullet comes from the enemy that fires it', (f) => {
    let shots = 0;
    watch(f, 900, () => {}, (b, e) => {
      shots++;
      // The lawyer's sparks come from where its lasers hit the edge.
      if (f.name === 'lawyer' && b.length === 0) {
        expect(Math.min(b.x, W - b.x, b.y, H - b.y)).toBeLessThan(1);
        return;
      }
      // (x, y) of a laser is its far end.
      const v = Math.hypot(b.vx, b.vy);
      const [x, y] = [b.x - (b.vx / v) * b.length, b.y - (b.vy / v) * b.length];
      // The accountant's blocks are the widest thing to come out of an enemy.
      expect(Math.hypot(x - e.x, y - e.y)).toBeLessThan(45);
    });
    expect(shots).toBeGreaterThan(0);
  });

  it.each(ESCORTS)('$name: every bullet, and what it fires, is the colour of its shield', (f) => {
    watch(f, 900, (b) => expect(b.tint).toBe(SHIELDS.plain.color));
  });

  it("the technician's nut keeps firing until it leaves at the bottom", () => {
    let nut: Bullet | undefined;
    let last = 0;
    watch('technician', 700, (b) => {
      if (b.look !== 'hexagon' || (nut && b !== nut)) return;
      if (nut && b.age < last) return;
      nut = b;
      last = b.age;
      if (b.y < H) expect(b.emit).not.toBeNull();
    });
    // About as long as when it hung in place (9 rings, 60 ticks apart).
    expect(last).toBeGreaterThan(500);
  });

  it('the hot desker fires each time it stops, and never from the bottom', () => {
    const stops = new Set<string>();
    watch('hot desker', 900, () => {}, (_, e) => {
      stops.add(`${Math.round(e.x)} ${Math.round(e.y)}`);
      expect(e.y).toBeLessThan(H * 0.55);
    });
    expect(stops.size).toBeGreaterThanOrEqual(5);
  });

  it("the lift operators' and fire wardens' shots reach the lower half from the side", () => {
    for (const name of ['lift operators', 'fire wardens']) {
      let low = 0;
      watch(name, 900, (b) => {
        if (b.y > H * 0.7 && b.x > 60 && b.x < W - 60) low++;
      });
      expect(low, name).toBeGreaterThan(500);
    }
  });

  it("the security guard's arcs are shut from side to side but for one way through, on the screen", () => {
    const arcs = new Map<number, number[]>();
    let radius = 0;
    watch('security guard', 1200, (b, t) => {
      if (b.age === 0) arcs.set(t, [...(arcs.get(t) ?? []), Math.atan2(b.vy, b.vx)]);
      radius = b.radius;
      expect(radius).toBeGreaterThan(10);
    });
    expect(arcs.size).toBeGreaterThan(3);
    // At the player's height, below the guard: the way through is wide enough, and the rest too tight.
    const depth = H - 80 - 105;
    for (const angles of arcs.values()) {
      angles.sort((x, y) => x - y);
      expect(angles[0]).toBeLessThan(0.06);
      expect(angles[angles.length - 1]).toBeGreaterThan(Math.PI - 0.06);
      const gaps = angles.slice(1).map((x, i) => [angles[i], x]).filter(([from, to]) => to - from > 0.066);
      // Too tight to slip through anywhere you can go.
      const furthest = Math.hypot(W / 2 - PLAYER.margin, H - PLAYER.margin - 105);
      expect((angles[1] - angles[0]) * furthest).toBeLessThan(2 * (radius + PLAYER.hitbox));
      expect(gaps).toHaveLength(1);
      const [from, to] = gaps[0];
      expect((to - from) * depth).toBeGreaterThan(120);
      const x = W / 2 + depth / Math.tan((from + to) / 2);
      expect(x).toBeGreaterThan(40);
      expect(x).toBeLessThan(W - 40);
    }
  });

  it("the auditor's small bullets stay put for three seconds before they drift off", () => {
    const start = new Map<Bullet, number>();
    watch('auditor', 900, (b) => {
      if (b.radius > 10) return;
      if (b.age === 0) start.set(b, b.x);
      else if (b.age <= 180) expect(b.x).toBe(start.get(b));
    });
    expect(start.size).toBeGreaterThan(3);
  });

  it("the recyclers' rings reach the bottom of the screen, turn round smoothly, and come back", () => {
    let lowest = 0;
    let back = 0;
    const speeds = new Map<number, number>();
    watch('recyclers', 700, (b) => {
      lowest = Math.max(lowest, b.y);
      const out = Math.hypot(b.x - b.anchorX, b.y - b.anchorY);
      if (b.age > 400 && out < 60) back++;
      const v = Math.hypot(b.vx, b.vy);
      const before = b.age > 1 ? speeds.get(b.id) : undefined;
      if (before !== undefined) expect(Math.abs(v - before)).toBeLessThan(0.05);
      speeds.set(b.id, v);
      expect(v).toBeLessThan(2.6);
    });
    expect(lowest).toBeGreaterThan(H - 40);
    expect(back).toBeGreaterThan(0);
  });

  it.each([[PLAYER.margin, H - PLAYER.margin], [W - PLAYER.margin, H - PLAYER.margin], [PLAYER.margin, H / 2]])("the recyclers' rings go through you wherever you hide: %d, %d", (x, y) => {
    let hits = 0;
    let last = -100;
    watch('recyclers', 1200, (b, t) => {
      if (Math.hypot(b.x - x, b.y - y) > b.radius) return;
      if (t - last > 20) hits++;
      last = t;
    }, undefined, undefined, 5, { x, y });
    expect(hits).toBeGreaterThanOrEqual(3);
  });

  it("none of the auditor's bullets vanish: they all fly off the screen", () => {
    watch('auditor', 900, (b) => expect(b.life).toBe(0));
  });
});

describe('attacks kept for bosses', () => {
  /** One enemy near the top with the attack. */
  const boss = (attack: EscortAttack, every: number): Formation => ({
    name: 'boss',
    rating: 1,
    build: (k) => k.hover('main', 100, W / 2, 60, (kit) => attack(kit.a, every)),
  });

  it("risers come from the bottom, and crossfire from both sides", () => {
    watch(boss(risers, 90), 600, (b) => {
      expect(b.vy).toBeLessThan(0);
      if (b.age === 0) expect(b.y).toBeGreaterThan(H);
    });
    const from = new Set<number>();
    watch(boss(crossfire, 45), 600, (b) => {
      if (b.age === 0) from.add(Math.sign(b.x));
      expect(Math.abs(b.vy)).toBeLessThan(1e-9);
    });
    expect(from).toEqual(new Set([-1, 1]));
  });

  it("a wall always leaves a way through", () => {
    const rows = new Map<number, number[]>();
    watch(boss(wall, 235), 900, (b, t) => {
      if (b.age === 0) rows.set(t, [...(rows.get(t) ?? []), b.x]);
    });
    expect(rows.size).toBeGreaterThan(1);
    for (const xs of rows.values()) {
      xs.sort((x, y) => x - y);
      // Flush with both edges, and closed but for the one gap.
      expect(xs[0]).toBeLessThanOrEqual(10);
      expect(xs[xs.length - 1]).toBeGreaterThanOrEqual(W - 10);
      const gaps = xs.slice(1).map((x, i) => x - xs[i]).filter((d) => d > 20);
      expect(gaps).toHaveLength(1);
      expect(gaps[0]).toBeGreaterThan(140);
    }
  });
});

describe('the lives and bombs', () => {
  /** Below the hearts, and room for an enemy's own shield bar. */
  const CLEAR = 60 + 10;

  it('no enemy stays in front of them', () => {
    const groups: [string, (k: Kit) => void][] = [
      ...[...ESCORTS, ...SQUADS].map((f) => [f.name, f.build] as [string, (k: Kit) => void]),
      ...SWARMS.map((sw) => [sw.shape, (k: Kit) => k.swarm(dressSwarm(new Rng(1), sw, 'plain', []))] as [string, (k: Kit) => void]),
    ];
    for (const [name, build] of groups) {
      // Swoopers dip in and out of the top corners; everything else holds or crosses below.
      watch({ name, rating: 1, build }, 900, () => {}, undefined, (e) => {
        if (e.t > 300 && !(e.shield.radius === 16 && /swoop|courier/.test(name)) && e.x > 0 && e.x < W) expect(e.y - e.shield.radius, name).toBeGreaterThan(CLEAR);
      });
    }
  });
});

describe('previewing escorts', () => {
  it('?escort=all shows every one in turn, and a swarm can be added', () => {
    const g = waveGalleryFromUrl('?escort=all&swarm=v')!;
    const names = ESCORTS.map((e) => e.name);
    const waves = [...names, names[0]].map((_, n) => galleryWave(new Rng(n), g, [], n));
    expect(waves.map((w) => w.parts[1].name)).toEqual([...names, names[0]]);
    expect(waves.every((w) => w.parts[0].shape === 'v')).toBe(true);
  });

  it('?escort=lawyer shows only that one, Plain unless told otherwise', () => {
    const w = galleryWave(new Rng(1), waveGalleryFromUrl('?escort=lawyer')!);
    expect(w.parts.map((p) => p.name)).toEqual(['lawyer']);
    expect(w.main).toBe('plain');
    expect(galleryWave(new Rng(1), waveGalleryFromUrl('?escort=lawyer&shields=blitz')!).main).toBe('blitz');
    expect(waveGalleryFromUrl('?escort=nobody')).toBeNull();
  });
});

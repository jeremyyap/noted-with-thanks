import { describe, expect, it } from 'vitest';
import type { Bullet } from '../src/bullets/bullet';
import { stepEmitter } from '../src/bullets/emitter';
import { growLance, steerToward, stepBullet } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import { WHITE } from '../src/bullets/shots';
import { ENEMY_PACE, H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import type { Enemy } from '../src/enemies/enemy';
import { PATTERN_IDS } from '../src/enemies/weaponPatterns';
import type { Arena } from '../src/stage/arena';
import { SQUADS } from '../src/stage/squads';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';
import { makeWave, pickWave } from '../src/stage/waves';
import { WEAPONS, type WeaponId } from '../src/weapons/weapons';

const squad = (name: string) => SQUADS.find((s) => s.name === name)!;

/** Plays a squad on its own with a weapon's attack for `ticks`: `look` gets every white bullet on every tick, `shot` each one an enemy fires. */
function play(name: string, weapon: WeaponId, ticks: number, look: (b: Bullet, t: number) => void, shot: (b: Bullet, e: Enemy, t: number) => void = () => {}): Enemy[] {
  const pool = new BulletPool(4000);
  pool.enemyPace = ENEMY_PACE;
  const player = { x: W / 2, y: H - 60 };
  const enemies: Enemy[] = [];
  const a = { pool, rng: new Rng(4), player, spawn: (e: Enemy) => (enemies.push(e), e) } as unknown as Arena;
  makeWave(3, 'leverage', undefined, { ...squad(name), weapon }).spawn(a);
  for (let t = 0; t < ticks; t++) {
    for (const e of enemies) {
      e.t++;
      e.move(e);
      const before = pool.count;
      e.script?.step();
      for (let i = before; i < pool.count; i++) if (pool.active[i].tint === WHITE) shot(pool.active[i], e, t);
    }
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      steerToward(b, player.x, player.y);
      stepBullet(b);
      growLance(b);
      if (b.tint === WHITE) look(b, t);
      const gone = b.y > H + 40 + b.length || b.y < -200 || b.x < -200 || b.x > W + 200;
      if (gone || stepEmitter(b, pool, player)) pool.release(b);
    }
  }
  return enemies;
}

describe("a weapon's attack for a squad on its own", () => {
  it('there is one for each weapon', () => {
    expect([...PATTERN_IDS].sort()).toEqual(WEAPONS.map((w) => w.id).sort());
  });

  it.each(PATTERN_IDS)('%s: fires white bullets from the squad, on top of its own attack', (weapon) => {
    let shots = 0;
    play('supervisor', weapon, 1200, () => {}, (b, e) => {
      shots++;
      expect(Math.hypot(b.x - e.x, b.y - e.y)).toBeLessThan(45);
    });
    expect(shots).toBeGreaterThanOrEqual(5);
  });

  it('comes about as often from three enemies as from one', () => {
    const count = (name: string) => {
      let n = 0;
      play(name, 'payload', 3000, () => {}, () => n++);
      return n;
    };
    expect(count('management') / count('supervisor')).toBeCloseTo(1, 0);
  });

  it('drafts wait round the squad, then all fly at you', () => {
    const held = new Set<Bullet>();
    let closest = Infinity;
    play('manager', 'draft', 500, (b) => {
      if (b.hold > 0) held.add(b);
      closest = Math.min(closest, Math.hypot(b.x - W / 2, b.y - (H - 60)));
    });
    expect(held.size).toBeGreaterThanOrEqual(7);
    expect(closest).toBeLessThan(60);
  });

  it("spam's shell goes up, and its pieces fall off the bottom", () => {
    const shells: number[] = [];
    let lowest = 0;
    play('manager', 'spam', 900, (b) => {
      if (b.motion === 'boomerang') lowest = Math.max(lowest, b.y);
    }, (b) => shells.push(b.vy));
    expect(shells.length).toBeGreaterThan(0);
    for (const vy of shells) expect(vy).toBeLessThan(0);
    expect(lowest).toBeGreaterThan(H);
  });

  it("stream's lance grows out of the squad", () => {
    let longest = 0;
    play('manager', 'stream', 400, (b) => (longest = Math.max(longest, b.length)));
    expect(longest).toBe(180);
  });
});

describe('waves of squads only', () => {
  it('give a squad on its own a random weapon, the same for the same seed, and two squads none', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const draw = () => pickWave(new Rng(seed), { difficulty: 4, shields: ['blitz'], squadsOnly: true }).parts;
      const parts = draw();
      expect(draw()).toEqual(parts);
      if (parts.length === 1) seen.add(parts[0].weapon!);
      else for (const p of parts) expect(p.weapon).toBeUndefined();
    }
    expect([...seen].sort()).toEqual([...PATTERN_IDS].sort());
  });

  it('with a swarm have none', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const p of pickWave(new Rng(seed), { difficulty: 5, shields: [], squadsOnly: false }).parts) expect(p.weapon).toBeUndefined();
    }
  });

  it('?squad=lawyer&pattern=spam previews one, and pattern=all each in turn', () => {
    const weapons = (search: string) => Array.from({ length: 8 }, (_, n) => galleryWave(new Rng(n), waveGalleryFromUrl(search)!, [], n).parts[0].weapon);
    expect(new Set(weapons('?squad=lawyer&pattern=spam'))).toEqual(new Set(['spam']));
    expect(weapons('?squad=lawyer&pattern=all')).toEqual([...PATTERN_IDS, PATTERN_IDS[0]]);
    expect(weapons('?squad=lawyer')[0]).toBeUndefined();
  });
});

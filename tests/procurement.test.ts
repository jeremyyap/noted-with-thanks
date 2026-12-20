import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { BulletPool } from '../src/bullets/pool';
import { Rng } from '../src/core/rng';
import type { Enemy } from '../src/enemies/enemy';
import { FORMATION_IDS } from '../src/enemies/formations';
import type { Arena } from '../src/stage/arena';
import { EASY_WAVES, MIXED_WAVES, procurementWaves, type ProcurementWave } from '../src/stage/procurement';

/** Just enough of an arena to spawn a wave and let it fire. */
function arena(seed: number) {
  const enemies: Enemy[] = [];
  const a = {
    pool: new BulletPool(4000),
    rng: new Rng(seed),
    wind: { x: 0, y: 0 },
    player: { x: W / 2, y: H - 80 },
    spawn: (e: Enemy) => (enemies.push(e), e),
  } as unknown as Arena;
  return { a, enemies };
}

/** Runs a wave for `ticks` with nobody shooting back: returns its enemies and how many bullets it fired. */
function play(wave: ProcurementWave, seed: number, ticks: number) {
  const { a, enemies } = arena(seed);
  wave(a);
  let fired = 0;
  for (let t = 0; t < ticks; t++) {
    for (const e of enemies) {
      if (!e.alive) continue;
      e.t++;
      e.move(e);
      e.script?.step();
      if (e.leaves && e.t > 60 && (e.y > H + 60 || e.x < -60 || e.x > W + 60)) e.alive = false;
    }
    fired += a.pool.count;
    a.pool.clear();
  }
  return { enemies, fired };
}

const ALL = [...EASY_WAVES.map((w, i) => ['easy', i, w] as const), ...MIXED_WAVES.map((w, i) => ['mixed', i, w] as const)];

describe('Procurement waves', () => {
  it.each(ALL)('%s wave %i: Plain shields only, and it shoots', (_, __, wave) => {
    for (let seed = 1; seed <= 5; seed++) {
      const { enemies, fired } = play(wave, seed, 60 * 10);
      expect(enemies.length).toBeGreaterThan(0);
      for (const e of enemies) for (const p of e.phases) expect(p.shield).toBe('plain');
      expect(fired).toBeGreaterThan(5);
    }
  });

  // The busiest of the old fixed waves (two aimers and two 10-shot rings) fired about 12 a second.
  it.each(ALL)('%s wave %i is no busier than the old waves: under 12.5 bullets a second', (_, __, wave) => {
    for (let seed = 1; seed <= 5; seed++) expect(play(wave, seed, 60 * 20).fired / 20).toBeLessThan(12.5);
  });

  it('enemies that fly through leave the screen on their own', () => {
    for (const wave of [...EASY_WAVES, ...MIXED_WAVES]) {
      const { enemies } = play(wave, 2, 60 * 20);
      for (const e of enemies) if (e.leaves) expect(e.alive).toBe(false);
    }
  });

  it('a run draws three different waves of each kind, the same for the same seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = procurementWaves(new Rng(seed));
      expect(new Set(w.easy).size).toBe(3);
      expect(new Set(w.mixed).size).toBe(3);
      expect(new Set(w.swarms).size).toBe(3);
      for (const id of w.swarms) expect(FORMATION_IDS).toContain(id);
      expect(procurementWaves(new Rng(seed))).toEqual(w);
    }
  });

  it('varies from run to run', () => {
    const runs = new Set(
      Array.from({ length: 20 }, (_, s) => {
        const w = procurementWaves(new Rng(s + 1));
        return [w.easy.map((x) => EASY_WAVES.indexOf(x)), w.swarms, w.mixed.map((x) => MIXED_WAVES.indexOf(x))].join('|');
      }),
    );
    expect(runs.size).toBeGreaterThan(15);
  });
});

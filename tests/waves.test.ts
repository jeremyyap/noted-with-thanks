import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { BulletPool } from '../src/bullets/pool';
import { Rng } from '../src/core/rng';
import { SYNERGY_RANGE, type Enemy } from '../src/enemies/enemy';
import { FORMATION_IDS, formation, groupCount } from '../src/enemies/formations';
import { newRun, shieldsForWave } from '../src/run/run';
import type { ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { centreOnly, SPECIALS, type Formation } from '../src/stage/formation';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';
import { FORMATIONS, MAX_DIFFICULTY, makeWave, pickWave, pickWaves, type Wave } from '../src/stage/waves';

const LEVELS = Array.from({ length: MAX_DIFFICULTY }, (_, i) => i + 1);
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const isPlain = (set: readonly ShieldId[]) => set.every((s) => s === 'plain');
const alone = (id: string) => FORMATIONS.find((f) => f.lead === id)!;
const EVERY_FORMATION = FORMATIONS.map((f) => [f.name, f] as const);

/** Spawns a wave into just enough of an arena, and lets it move for `ticks`. */
function spawned(wave: Pick<Wave, 'spawn'>, seed = 1, ticks = 0) {
  const enemies: Enemy[] = [];
  const a = {
    pool: new BulletPool(4000),
    rng: new Rng(seed),
    wind: { x: 0, y: 0 },
    player: { x: W / 2, y: H - 80 },
    spawn: (e: Enemy) => (enemies.push(e), e),
  } as unknown as Arena;
  wave.spawn(a);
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

describe('picking a wave', () => {
  it.each(LEVELS)('difficulty %i: draws a formation of that difficulty, showing an allowed shield and nothing else', (difficulty) => {
    for (const seed of seeds(200)) {
      const r = new Rng(seed);
      const shields = SPECIALS.filter(() => r.next() < 0.4);
      const w = pickWave(r, { difficulty, shields });
      expect(w.formation.difficulty).toBe(difficulty);
      expect(w.formation.shields).toContain(w.shields);
      for (const s of w.shields) expect(['plain', ...shields]).toContain(s);
      // A difficulty 1 swarm is always Plain, so only a squad can show a shield there; Synergy and Alignment need a group.
      if (shields.length && !(difficulty === 1 && isPlain(w.shields))) expect(isPlain(w.shields)).toBe(false);
    }
  });

  it('there is always something for a shield on its own, from difficulty 2 up', () => {
    for (const s of SPECIALS) {
      for (const difficulty of LEVELS.slice(1)) {
        for (const seed of seeds(20)) {
          const w = pickWave(new Rng(seed), { difficulty, shields: [s] });
          expect(w.shields).toContain(s);
          expect(w.formation.difficulty).toBe(difficulty);
        }
      }
    }
  });

  it('clamps the difficulty to 1-7', () => {
    expect(pickWave(new Rng(1), { difficulty: 0, shields: [] }).formation.difficulty).toBe(1);
    expect(pickWave(new Rng(1), { difficulty: 9, shields: [] }).formation.difficulty).toBe(7);
  });

  it('is mostly swarms, but not only', () => {
    const swarms = seeds(200).filter((s) => pickWave(new Rng(s), { difficulty: 4, shields: ['blitz'] }).formation.kind === 'swarm');
    expect(swarms.length).toBeGreaterThan(110);
    expect(swarms.length).toBeLessThan(180);
  });

  it('leads each wave of a section differently, the same for the same seed', () => {
    for (const seed of seeds(40)) {
      for (const difficulty of LEVELS) {
        for (const kind of ['squad', undefined] as const) {
          const reqs = [1, 2, 3].map(() => ({ difficulty, kind, shields: ['leverage', 'blitz'] as const }));
          const leads = pickWaves(new Rng(seed), reqs).map((w) => w.formation.lead);
          expect(new Set(leads).size).toBe(3);
          expect(pickWaves(new Rng(seed), reqs).map((w) => w.formation.lead)).toEqual(leads);
        }
      }
    }
  });

  it('gives Procurement V, pincer and conga for its swarms', () => {
    const waves = pickWaves(new Rng(1), [1, 2, 3].map(() => ({ difficulty: 1, kind: 'swarm' as const, shields: [] })));
    expect(waves.map((w) => w.formation.lead).sort()).toEqual(['conga', 'pincer', 'v']);
  });
});

describe('formations', () => {
  it('have distinct names and difficulties from 1 to 7, with at least three squads of each', () => {
    expect(new Set(FORMATIONS.map((f) => f.name)).size).toBe(FORMATIONS.length);
    for (const f of FORMATIONS) expect(LEVELS).toContain(f.difficulty);
    for (const d of LEVELS) expect(FORMATIONS.filter((f) => f.kind === 'squad' && f.difficulty === d).length).toBeGreaterThanOrEqual(3);
  });

  it.each(EVERY_FORMATION)('%s: wears exactly the shields it lists', (_, f) => {
    for (const set of f.shields) {
      const worn = new Set(spawned(makeWave(f, set)).enemies.map((e) => e.shield.type));
      for (const s of set) if (s !== 'plain') expect(worn, set.join()).toContain(s);
      for (const s of worn) expect(['plain', ...set]).toContain(s);
    }
  });

  it('Synergy and Alignment enemies are always in the centre, with others in reach on opposite sides', () => {
    for (const f of FORMATIONS) {
      for (const set of f.shields.filter((x) => x.some(centreOnly))) {
        const { enemies } = spawned(makeWave(f, set), 1, 200);
        for (const s of enemies.filter((e) => centreOnly(e.shield.type))) {
          const near = enemies
            .filter((e) => e.shield.type !== s.shield.type && Math.hypot(e.x - s.x, e.y - s.y) <= SYNERGY_RANGE)
            .map((e) => [e.x - s.x, e.y - s.y]);
          const between = near.some(([x, y]) => near.some(([u, v]) => x * u + y * v < 0));
          expect(between, `${f.name} (${set.join()})`).toBe(true);
        }
      }
    }
  });

  it('Disruption, which comes back from the bottom, is never used where the bottom is dangerous already', () => {
    const low = FORMATIONS.filter((f) => ['minelayers', 'undertow', 'patrol'].includes(f.lead));
    expect(low.length).toBeGreaterThan(3);
    for (const f of low) expect(f.shields.flat()).not.toContain('disruption');
  });

  it('a Blitz shield is always big enough to burst', () => {
    for (const f of FORMATIONS) {
      const set = f.shields.find((x) => x.includes('blitz'));
      if (!set) continue;
      for (const e of spawned(makeWave(f, set)).enemies) {
        if (e.shield.type === 'blitz') expect(e.shield.max).toBeGreaterThan(e.shield.burstThreshold);
      }
    }
  });

  it.each(EVERY_FORMATION)('%s: every enemy comes on screen, and those that fly through leave', (_, f) => {
    const { enemies } = spawned(makeWave(f, f.shields[0]));
    const seen = new Set<Enemy>();
    for (let t = 0; t < 60 * 60; t++) {
      for (const e of enemies) {
        e.t++;
        e.move(e);
        if (e.x > 0 && e.x < W && e.y > 0 && e.y < H) seen.add(e);
      }
    }
    expect(seen.size).toBe(enemies.length);
    for (const e of enemies) if (e.leaves) expect(e.y > H || e.x < 0 || e.x > W).toBe(true);
  });

  it('get busier with the difficulty', () => {
    const busy = (f: Formation) => spawned(makeWave(f, f.shields[0]), 1, 600).fired;
    const rate = LEVELS.map((d) => {
      const all = FORMATIONS.filter((f) => f.difficulty === d).map(busy);
      return all.reduce((x, y) => x + y) / all.length;
    });
    expect(rate[6]).toBeGreaterThan(rate[3]);
    expect(rate[3]).toBeGreaterThan(rate[0]);
  });
});

describe('swarms', () => {
  it('V, pincer and conga are difficulty 1 and always Plain themselves; the rest never all Plain', () => {
    for (const id of FORMATION_IDS) {
      const f = alone(id);
      const simple = ['v', 'pincer', 'conga'].includes(id);
      expect(f.difficulty === 1).toBe(simple);
      for (const set of f.shields) expect(isPlain(set)).toBe(simple);
      if (simple) {
        for (const e of FORMATIONS.filter((x) => x.lead === id)) for (const set of e.shields) expect(isPlain(set.slice(0, 2))).toBe(true);
      }
    }
  });

  it('have a shield for each group, and Synergy and Alignment only in the centre', () => {
    for (const id of FORMATION_IDS) {
      for (const set of alone(id).shields) {
        expect(set).toHaveLength(groupCount(id));
        expect(set.slice(1).some(centreOnly)).toBe(false);
      }
    }
  });

  it('cloud wears a different shield on every ring', () => {
    for (const set of alone('cloud').shields) expect(new Set(set).size).toBe(3);
  });

  it('the block has 12 members, 4 of them inside', () => {
    const groups = formation('block').map((m) => m.group);
    expect(groups).toHaveLength(12);
    expect(groups.filter((g) => g === 0)).toHaveLength(4);
  });
});

describe('which shields a wave may use', () => {
  it('follows the introduction rules', () => {
    for (const seed of seeds(30)) {
      const run = newRun(new Rng(seed));
      expect(shieldsForWave(run, 1, 1)).toEqual([]);
      const met: ShieldId[] = [];
      for (run.at = 1; run.at <= 3; run.at++) {
        const [featured] = shieldsForWave(run, 1, 1);
        const [secondary] = shieldsForWave(run, 2, 1);
        expect(shieldsForWave(run, 1, 1)).toHaveLength(1);
        expect(shieldsForWave(run, 2, 1)).toHaveLength(1);
        // Both are new to the run.
        expect(met).not.toContain(featured);
        expect(met).not.toContain(secondary);
        expect(shieldsForWave(run, 1, 2)).toEqual([...met, featured]);
        met.push(featured, secondary);
        expect(shieldsForWave(run, 2, 3)).toEqual(met);
        expect(shieldsForWave(run, 3, 1)).toEqual(met);
        expect(shieldsForWave(run, 4, 1)).toEqual(met);
      }
      expect(new Set(met).size).toBe(6);
    }
  });
});

describe('the preview URL', () => {
  it('reads the difficulty, shields, swarm and escort', () => {
    expect(waveGalleryFromUrl('?waves=3&shields=leverage,nope,blitz')).toEqual({ difficulty: 3, shields: ['leverage', 'blitz'] });
    expect(waveGalleryFromUrl('?waves')).toEqual({ difficulty: 1, shields: [] });
    expect(waveGalleryFromUrl('?waves=random&shields=random')).toEqual({ difficulty: 'random', shields: 'random' });
    expect(waveGalleryFromUrl('?swarm=block&escort=managers')).toMatchObject({ shields: 'random', swarm: 'block', escort: 'managers' });
    expect(waveGalleryFromUrl('?swarm=nope')).toBeNull();
    expect(waveGalleryFromUrl('?sandbox')).toBeNull();
  });

  it('random draws every difficulty and every special shield', () => {
    const r = new Rng(1);
    const waves = seeds(200).map(() => galleryWave(r, { difficulty: 'random', shields: 'random' }));
    expect(new Set(waves.map((w) => w.formation.difficulty)).size).toBe(MAX_DIFFICULTY);
    for (const s of SPECIALS) expect(waves.flatMap((w) => w.shields)).toContain(s);
  });

  it.each(FORMATION_IDS)('can show only the %s, alone or escorted', (swarm) => {
    const r = new Rng(3);
    const g = { difficulty: 1, shields: 'random', swarm } as const;
    expect(galleryWave(r, g).formation).toBe(alone(swarm));
    expect(galleryWave(r, { ...g, escort: 'nobody' }).formation).toBe(alone(swarm));
    expect(galleryWave(r, { ...g, escort: 'couriers' }).formation.name).toBe(swarm === 'conga' ? 'conga line' : `${alone(swarm).name} + couriers`);
  });
});

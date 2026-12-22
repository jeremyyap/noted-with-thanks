import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { BulletPool } from '../src/bullets/pool';
import { Rng } from '../src/core/rng';
import { SYNERGY_RANGE, type Enemy } from '../src/enemies/enemy';
import { newRun, shieldsForWave } from '../src/run/run';
import { SHIELDS, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { FORMATION_IDS, formation, groupCount } from '../src/enemies/formations';
import { SWARMS } from '../src/stage/swarms';
import { ESCORTS } from '../src/stage/escorts';
import { Kit, SQUADS } from '../src/stage/squads';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';
import { leadOf, MAX_DIFFICULTY, pickWave, pickWaves, type Wave } from '../src/stage/waves';

const LEVELS = Array.from({ length: MAX_DIFFICULTY }, (_, i) => i + 1);
const SPECIAL = (Object.keys(SHIELDS) as ShieldId[]).filter((s) => s !== 'plain');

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
function play(wave: Pick<Wave, 'spawn'>, seed: number, ticks: number) {
  const { a, enemies } = arena(seed);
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

const shieldsOf = (es: Enemy[]) => new Set(es.flatMap((e) => e.phases.map((p) => p.shield)));
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('picking a wave', () => {
  it.each(LEVELS)("difficulty %i: the formations' ratings add up to it", (difficulty) => {
    for (const seed of seeds(100)) {
      const w = pickWave(new Rng(seed), { difficulty, shields: SPECIAL });
      expect(w.difficulty).toBe(difficulty);
      expect(w.parts.reduce((t, p) => t + p.rating, 0)).toBe(difficulty);
    }
  });

  it('clamps the difficulty to 1-7', () => {
    expect(pickWave(new Rng(1), { difficulty: 0, shields: [] }).difficulty).toBe(1);
    expect(pickWave(new Rng(1), { difficulty: 9, shields: [] }).difficulty).toBe(7);
  });

  it('has squads of every rating, escorts up to 4, and room for Synergy from 3 up', () => {
    for (const d of LEVELS) expect(SQUADS.filter((f) => f.rating === d).length).toBeGreaterThanOrEqual(3);
    for (const d of [1, 2, 3, 4]) expect(ESCORTS.filter((f) => f.rating === d).length).toBeGreaterThanOrEqual(2);
    for (const d of [3, 4, 5, 6, 7]) expect(SQUADS.some((f) => f.rating === d && f.core)).toBe(true);
    const names = [...SQUADS, ...ESCORTS].map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is mostly swarms, but not only', () => {
    const swarms = seeds(200).filter((s) => pickWave(new Rng(s), { difficulty: 4, shields: ['blitz'] }).parts[0].shape);
    expect(swarms.length).toBeGreaterThan(110);
    expect(swarms.length).toBeLessThan(180);
  });

  it('a section leads each wave with a different formation, the same for the same seed', () => {
    for (const seed of seeds(40)) {
      for (const difficulty of LEVELS) {
        for (const lead of ['swarm', 'squad', undefined] as const) {
          const reqs = [1, 2, 3].map(() => ({ difficulty, lead, shields: [] }));
          const names = pickWaves(new Rng(seed), reqs).map(leadOf);
          expect(new Set(names).size).toBe(3);
          expect(pickWaves(new Rng(seed), reqs).map(leadOf)).toEqual(names);
        }
      }
    }
  });
});

describe('shields in a wave', () => {
  it('uses only the shields given, and Plain; always the main one', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(60)) {
        const r = new Rng(seed);
        const shields = SPECIAL.filter(() => r.next() < 0.4);
        const wave = pickWave(r, { difficulty, shields });
        const { a, enemies } = arena(seed);
        wave.spawn(a);
        const worn = shieldsOf(enemies);
        for (const s of worn) expect(['plain', ...shields]).toContain(s);
        expect(worn).toContain(wave.main);
        // Only a Plain swarm on its own (difficulty 1) leaves the special shields out.
        if (shields.length && !(difficulty === 1 && wave.parts[0].shape)) expect(shields).toContain(wave.main);
      }
    }
  });

  it('a Synergy enemy always has someone to protect', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(40)) {
        const { enemies } = play(pickWave(new Rng(seed), { difficulty, shields: ['synergy'] }), seed, 200);
        for (const s of enemies.filter((e) => e.shield.type === 'synergy')) {
          const near = enemies.some((e) => e.shield.type !== 'synergy' && Math.hypot(e.x - s.x, e.y - s.y) <= SYNERGY_RANGE);
          expect(near, `difficulty ${difficulty}, seed ${seed}`).toBe(true);
        }
      }
    }
  });

  it('a Blitz shield is always big enough to burst', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(20)) {
        const { a, enemies } = arena(seed);
        pickWave(new Rng(seed), { difficulty, shields: ['blitz'] }).spawn(a);
        for (const e of enemies) if (e.shield.type === 'blitz') expect(e.shield.max).toBeGreaterThan(e.shield.burstThreshold);
      }
    }
  });
});

describe('designed swarms', () => {
  it('have distinct names, a shield for each group, and one rating per formation', () => {
    expect(new Set(SWARMS.map((s) => s.name)).size).toBe(SWARMS.length);
    for (const s of SWARMS) expect(s.shields, s.name).toHaveLength(groupCount(s.shape));
    for (const id of FORMATION_IDS) expect(new Set(SWARMS.filter((s) => s.shape === id).map((s) => s.rating)).size).toBe(1);
  });

  it('V, pincer and conga are level 1 and always Plain; nothing else is', () => {
    const plain = SWARMS.filter((s) => s.shields.every((x) => x === 'plain'));
    expect(plain.map((s) => s.shape).sort()).toEqual(['conga', 'pincer', 'v']);
    expect(SWARMS.filter((s) => s.rating === 1)).toEqual(plain);
    for (const s of SWARMS) if (['v', 'pincer', 'conga'].includes(s.shape)) expect(plain).toContain(s);
  });

  it('cloud wears a different shield on every ring; Synergy is only ever on the inside', () => {
    for (const s of SWARMS) {
      if (s.shape === 'cloud') expect(new Set(s.shields).size).toBe(3);
      expect(s.shields.slice(1)).not.toContain('synergy');
    }
  });

  it('there is always one for a newly introduced shield, alone or with any other', () => {
    for (const a of SPECIAL) {
      const alone = pickWave(new Rng(1), { difficulty: 2, shields: [a], lead: 'swarm' });
      expect(alone.main).toBe(a);
      expect(alone.parts[0].shape).toBeDefined();
      for (const b of SPECIAL) {
        if (a === b || [a, b].sort().join() === 'alignment,granularity') continue;
        expect(SWARMS.some((s) => s.shape === 'block' && s.shields.includes(a) && s.shields.includes(b)), `${a}, ${b}`).toBe(true);
      }
    }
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

describe('waves in play', () => {
  const squads = SQUADS.map((f) => [f.rating, f.name] as const);
  /** A squad as the picker builds it, all Plain. */
  const squad = (name: string, difficulty: number) =>
    pickWave(new Rng(1), { difficulty, shields: [], lead: 'squad', avoid: SQUADS.map((f) => f.name).filter((n) => n !== name) });

  // The busiest of the old fixed Procurement waves fired about 12 bullets a second.
  it.each(squads)('rating %i, %s: shoots, but no more than its rating allows', (rating, name) => {
    const wave = squad(name, rating);
    expect(wave.parts[0].name).toBe(name);
    for (const seed of seeds(5)) {
      const rate = play(wave, seed, 60 * 20).fired / 20;
      expect(rate).toBeGreaterThan(0.5);
      expect(rate).toBeLessThan(rating <= 2 ? 12.5 : 12.5 + 5 * (rating - 2));
    }
  });

  it('get busier with the difficulty', () => {
    const rate = LEVELS.map((difficulty) => {
      const all = seeds(80).map((s) => play(pickWave(new Rng(s), { difficulty, shields: SPECIAL }), s, 600).fired / 10);
      return all.reduce((x, y) => x + y) / all.length;
    });
    for (let i = 1; i < rate.length; i++) expect(rate[i]).toBeGreaterThan(rate[i - 1]);
  });

  it('enemies that fly through stay in sight for at least 12 seconds, and none is removed before that', () => {
    for (const f of [...SQUADS, ...ESCORTS]) {
      const { a, enemies } = arena(1);
      f.build(new Kit(a, f.rating, 'leverage', ['leverage']));
      for (const e of enemies.filter((x) => x.leaves)) {
        let seen = 0;
        for (e.t = 1; e.t < 60 * 60; e.t++) {
          e.move(e);
          // The game's rule for removing them.
          if (e.t > 60 && (e.x < -60 || e.x > W + 60)) break;
          if (e.x > 0 && e.x < W && e.y > 0) seen++;
        }
        expect(seen, f.name).toBeGreaterThan(60 * 12);
        expect(e.t, f.name).toBeLessThan(60 * 30);
      }
    }
  });

  it('every enemy comes on screen, and those that fly through leave on their own', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(20)) {
        const wave = pickWave(new Rng(seed), { difficulty, shields: SPECIAL });
        const { a, enemies } = arena(seed);
        wave.spawn(a);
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
      }
    }
  });
});

describe('the preview URL', () => {
  it('reads the difficulty and shields', () => {
    expect(waveGalleryFromUrl('?waves=3&shields=leverage,nope,blitz')).toEqual({ difficulty: 3, shields: ['leverage', 'blitz'] });
    expect(waveGalleryFromUrl('?waves')).toEqual({ difficulty: 1, shields: [] });
    expect(waveGalleryFromUrl('?waves=random&shields=random')).toEqual({ difficulty: 'random', shields: 'random' });
    expect(waveGalleryFromUrl('?swarm=patrol')).toEqual({ difficulty: 1, shields: 'random', swarm: 'patrol' });
    expect(waveGalleryFromUrl('?swarm=nope')).toBeNull();
    expect(waveGalleryFromUrl('?sandbox')).toBeNull();
  });

  it.each(FORMATION_IDS)('can show only the %s', (swarm) => {
    const r = new Rng(3);
    for (let i = 0; i < 20; i++) {
      const w = galleryWave(r, { difficulty: 1, shields: 'random', swarm });
      expect(w.parts).toHaveLength(1);
      expect(w.parts[0].shape).toBe(swarm);
    }
  });

  it('random draws every difficulty and every special shield', () => {
    const r = new Rng(1);
    const waves = seeds(200).map(() => galleryWave(r, { difficulty: 'random', shields: 'random' }));
    expect(new Set(waves.map((w) => w.difficulty)).size).toBe(MAX_DIFFICULTY);
    for (const s of SPECIAL) expect(waves.map((w) => w.main)).toContain(s);
  });
});

import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { BulletPool } from '../src/bullets/pool';
import { Rng } from '../src/core/rng';
import type { Enemy } from '../src/enemies/enemy';
import { newRun, shieldsForWave, waveDifficulties } from '../src/run/run';
import { SHIELDS, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { FORMATION_IDS, formation, groupCount } from '../src/enemies/formations';
import { dressSwarm, SWARMS } from '../src/stage/swarms';
import { SQUADS } from '../src/stage/squads';
import { Kit } from '../src/stage/kit';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';
import { MAX_DIFFICULTY, namesOf, NEEDS_SWARM, pickWave, pickWaves, type Wave } from '../src/stage/waves';

const LEVELS = Array.from({ length: MAX_DIFFICULTY }, (_, i) => i + 1);
const SPECIAL = (Object.keys(SHIELDS) as ShieldId[]).filter((s) => s !== 'plain');

/** Just enough of an arena to spawn a wave and let it fire. */
function arena(seed: number) {
  const enemies: Enemy[] = [];
  const a = {
    pool: new BulletPool(4000),
    rng: new Rng(seed),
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

  it('has squads of every rating up to 5, each with its own name', () => {
    for (const d of [1, 2, 3, 4, 5]) expect(SQUADS.filter((f) => f.rating === d).length).toBeGreaterThanOrEqual(2);
    const names = SQUADS.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is a swarm, with a squad for any difficulty it leaves over, or now and then one or two different squads', () => {
    for (const difficulty of LEVELS) {
      const sizes = new Set<number>();
      let alone = 0;
      for (const seed of seeds(400)) {
        const parts = pickWave(new Rng(seed), { difficulty, shields: ['blitz'] }).parts;
        const squads = parts.filter((p) => !p.shape);
        if (parts[0].shape) expect(squads).toHaveLength(parts[0].rating < difficulty ? 1 : 0);
        else {
          alone++;
          sizes.add(squads.length);
          expect(new Set(squads.map((e) => e.name)).size).toBe(squads.length);
        }
      }
      expect(alone).toBeGreaterThan(50);
      expect(alone).toBeLessThan(110);
      expect([...sizes].sort()).toEqual(difficulty === 1 ? [1] : difficulty <= 5 ? [1, 2] : [2]);
    }
  });

  it('always has a swarm if it is built around Synergy or Alignment, and no squad wears either without one', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(150)) {
        for (const squadsOnly of [undefined, true]) {
          const wave = pickWave(new Rng(seed), { difficulty, shields: SPECIAL, squadsOnly });
          if (wave.parts[0].shape) continue;
          const { a, enemies } = arena(seed);
          wave.spawn(a);
          for (const s of NEEDS_SWARM) expect(shieldsOf(enemies)).not.toContain(s);
        }
        for (const main of NEEDS_SWARM) expect(pickWave(new Rng(seed), { difficulty, shields: [main], squadsOnly: true }).parts[0].shape).toBeDefined();
      }
    }
  });

  it("a section's waves are made of different formations, the same for the same seed", () => {
    for (const seed of seeds(40)) {
      for (const difficulty of LEVELS) {
        const reqs = [1, 2, 3].map(() => ({ difficulty, shields: [] }));
        const waves = pickWaves(new Rng(seed), reqs).map((w) => namesOf(w).join());
        // Only two swarms and two squads are rated 1, so a third wave may repeat one.
        expect(new Set(waves).size).toBeGreaterThanOrEqual(difficulty === 1 ? 2 : 3);
        expect(pickWaves(new Rng(seed), reqs).map((w) => namesOf(w).join())).toEqual(waves);
      }
    }
  });

  it('Office Hours opens with two different waves of the easiest swarms and squads', () => {
    const run = newRun(new Rng(1));
    const seen = new Set<string>();
    for (const seed of seeds(200)) {
      const [first, second] = pickWaves(new Rng(seed), waveDifficulties(run, 1).map((difficulty) => ({ difficulty, shields: [] }))).map(namesOf);
      expect(first).toHaveLength(1);
      expect(second).toHaveLength(1);
      expect(first).not.toEqual(second);
      seen.add(first[0]);
    }
    expect([...seen].sort()).toEqual(['conga', 'messengers', 'supervisor', 'v']);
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
        if (shields.length) expect(shields).toContain(wave.main);
      }
    }
  });

  it('Synergy always has other shields with it to protect', () => {
    for (const difficulty of LEVELS) {
      for (const seed of seeds(60)) {
        const { a, enemies } = arena(seed);
        const wave = pickWave(new Rng(seed), { difficulty, shields: ['synergy'] });
        wave.spawn(a);
        expect([...shieldsOf(enemies)].sort(), wave.parts[0].name).toEqual(['plain', 'synergy']);
      }
    }
  });

  it('every squad can wear every shield', () => {
    for (const f of SQUADS) {
      for (const shield of SPECIAL) {
        const { a, enemies } = arena(1);
        f.build(new Kit(a, f.rating, shield));
        expect(shieldsOf(enemies), f.name).toContain(shield);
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

describe('swarms', () => {
  const dressed = (sw: (typeof SWARMS)[number], shields: ShieldId[]) => seeds(200).map((s) => dressSwarm(new Rng(s), sw, shields[0], shields));

  it('there is one of each shape, easiest first: 2 rated 1, 4 rated 2, and 5 each of 3 to 5', () => {
    expect(SWARMS.map((s) => s.shape).sort()).toEqual([...FORMATION_IDS].sort());
    expect(SWARMS.map((s) => s.rating)).toEqual([1, 1, 2, 2, 2, 2, ...Array(5).fill(3), ...Array(5).fill(4), ...Array(5).fill(5)]);
    expect(SWARMS.filter((s) => s.rating === 1).map((s) => s.shape)).toEqual(['v', 'conga']);
  });

  it('each has 2 or 3 symmetric parts', () => {
    for (const id of FORMATION_IDS) {
      expect(groupCount(id)).toBeGreaterThanOrEqual(2);
      expect(groupCount(id)).toBeLessThanOrEqual(3);
    }
    // Mirrored in the middle of the screen, once in place: every member has a twin in the same part.
    for (const id of ['v', 'pincer', 'block', 'divers', 'tide'] as const) {
      const ms = formation(id).map((m) => ({ e: { t: 0, x: 0, y: 0 } as Enemy, m }));
      for (const { e, m } of ms) {
        e.t = 0;
        m.move(e);
        // The dive bombers set off by turns, so look before the first of them goes.
        const settled = id === 'divers' ? 120 : 500;
        for (e.t = 1; e.t <= settled; e.t++) m.move(e);
      }
      const mid = ms.reduce((t, { e }) => t + e.x, 0) / ms.length;
      for (const { e, m } of ms) {
        // The pincer's columns bob in turn, so allow for that.
        const twin = ms.some((o) => o.m.group === m.group && Math.abs(o.e.x - (2 * mid - e.x)) < 1 && Math.abs(o.e.y - e.y) < 25);
        expect(twin, id).toBe(true);
      }
    }
  });

  it('is split into 1 to 3 groups, each in a shield of its own, the main one among them', () => {
    for (const sw of SWARMS) {
      const counts = new Set<number>();
      const seen = new Set<ShieldId>();
      for (const main of SPECIAL) {
        for (const d of dressed(sw, [main, ...SPECIAL.filter((s) => s !== main)])) {
          expect(d.shields).toHaveLength(groupCount(sw.shape));
          expect(d.shields).toContain(main);
          // A shield's parts are next to each other: it never comes back further out.
          const runs = d.shields.filter((s, i) => s !== d.shields[i - 1]);
          expect(new Set(runs).size).toBe(runs.length);
          counts.add(runs.length);
          d.shields.forEach((s) => seen.add(s));
        }
      }
      expect(counts.size).toBe(groupCount(sw.shape));
      expect(seen.size).toBe(SPECIAL.length + 1);
    }
  });

  it('Synergy and Alignment go to the inner groups before any other shield', () => {
    const inner = (s: ShieldId) => s === 'synergy' || s === 'alignment';
    for (const sw of SWARMS) {
      for (const d of dressed(sw, SPECIAL)) {
        const first = d.shields.findIndex((s) => !inner(s));
        if (first >= 0) expect(d.shields.slice(first).some(inner)).toBe(false);
      }
    }
  });

  it('Synergy is never the only shield: on its own it is on the inside, with Plain round it', () => {
    for (const sw of SWARMS) {
      for (const d of [...dressed(sw, ['synergy']), ...dressed(sw, ['synergy', 'blitz', 'leverage'])]) {
        expect(new Set(d.shields).size).toBeGreaterThanOrEqual(2);
        expect(d.shields[0]).toBe('synergy');
      }
      // The others still can be.
      expect(dressed(sw, ['blitz']).some((d) => new Set(d.shields).size === 1)).toBe(true);
    }
  });

  it('is all Plain when no special shield is allowed', () => {
    for (const sw of SWARMS) expect(new Set(dressSwarm(new Rng(1), sw, 'plain', []).shields)).toEqual(new Set(['plain']));
  });

  it('a newly introduced shield can lead a swarm on its own, with Plain', () => {
    for (const s of SPECIAL) {
      const wave = pickWave(new Rng(1), { difficulty: 2, shields: [s], squadsOnly: false });
      expect(wave.main).toBe(s);
      expect(wave.parts[0].shape).toBeDefined();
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
  // Only waves with a swarm, as squads alone fire fewer, bigger bullets.
  // Two levels apart: neighbours can come out even, since a laser or a homing shot is one bullet like any other.
  it('get busier with the difficulty', () => {
    const rate = LEVELS.map((difficulty) => {
      const all = seeds(80).map((s) => play(pickWave(new Rng(s), { difficulty, shields: SPECIAL, squadsOnly: false }), s, 600).fired / 10);
      return all.reduce((x, y) => x + y) / all.length;
    });
    for (let i = 2; i < rate.length; i++) expect(rate[i]).toBeGreaterThan(rate[i - 2]);
  });

  it('enemies that fly through stay in sight for at least 12 seconds, and none is removed before that', () => {
    for (const f of SQUADS) {
      const { a, enemies } = arena(1);
      f.build(new Kit(a, f.rating, 'leverage'));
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

  it('?swarm=all shows every swarm in turn, easiest first', () => {
    const g = waveGalleryFromUrl('?swarm=all')!;
    const r = new Rng(3);
    const shapes = [...SWARMS, SWARMS[0]].map((_, n) => galleryWave(r, g, [], n).parts[0].shape);
    expect(shapes).toEqual([...SWARMS, SWARMS[0]].map((s) => s.shape));
  });

  it('?swarm=none shows only waves without a swarm', () => {
    const g = waveGalleryFromUrl('?waves=4&swarm=none')!;
    const r = new Rng(1);
    for (let i = 0; i < 30; i++) expect(galleryWave(r, g).parts.some((p) => p.shape)).toBe(false);
  });

  it('random draws every difficulty and every special shield', () => {
    const r = new Rng(1);
    const waves = seeds(200).map(() => galleryWave(r, { difficulty: 'random', shields: 'random' }));
    expect(new Set(waves.map((w) => w.difficulty)).size).toBe(MAX_DIFFICULTY);
    for (const s of SPECIAL) expect(waves.map((w) => w.main)).toContain(s);
  });
});

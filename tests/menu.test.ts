import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanSeed, MAX_SEED, randomSeed, rngFor, seedText } from '../src/core/seed';
import { dailyDate, dailyMode, dailyRecord, dailySeed, dateLabel, recordDaily } from '../src/run/daily';
import { MODE_IDS, MODES } from '../src/run/modes';
import { DEPARTMENTS_PER_RUN, FEATURED, newRun, offerCards, startingOffer, waveDifficulties, type Department } from '../src/run/run';
import { BulletPool } from '../src/bullets/pool';
import { Rng } from '../src/core/rng';
import { Script } from '../src/core/script';
import type { Enemy } from '../src/enemies/enemy';
import type { Arena } from '../src/stage/arena';
import { drillGroups, drillName, drillScript, SHIELD_IDS, type DrillKind } from '../src/stage/drills';
import { levelScript, SHIELD_INTRO } from '../src/stage/levels';
import { ESCORTS } from '../src/stage/escorts';
import { SWARMS } from '../src/stage/swarms';
import { MAX_DIFFICULTY } from '../src/stage/waves';
import { nearest } from '../src/ui/spatial';

describe('seeds', () => {
  it('are capitals and digits', () => {
    expect(cleanSeed(' prq-04 821! ')).toBe('PRQ04821');
    expect(cleanSeed('x'.repeat(50))).toHaveLength(MAX_SEED);
    for (let i = 0; i < 50; i++) expect(cleanSeed(randomSeed())).toHaveLength(6);
  });

  it('can be typed with spaces, which are ignored', () => {
    expect(seedText('  senior   man-ager ')).toBe('SENIOR MANAGER ');
    expect(cleanSeed(seedText('senior manager'))).toBe(cleanSeed('seniormanager'));
    // Spaces don't use up the length.
    expect(cleanSeed(seedText('a b '.repeat(20)))).toHaveLength(MAX_SEED);
    expect(seedText('   ')).toBe('');
  });

  it('give the same run every time, and different ones for different seeds', () => {
    const plan = (seed: string) => {
      const run = newRun(rngFor(seed, 'run'));
      return JSON.stringify([run, startingOffer(rngFor(seed, 'start')), offerCards(run, rngFor(seed, 'cards', 0))]);
    };
    expect(plan('TONER')).toBe(plan('TONER'));
    expect(new Set(Array.from({ length: 40 }, (_, i) => plan(`SEED${i}`))).size).toBe(40);
  });

  it('give each part of a run its own stream', () => {
    const first = (...part: (string | number)[]) => rngFor('A', ...part).next();
    expect(new Set([first('section', 1, 2), first('section', 2, 1), first('section', 12), first('cards', 1)]).size).toBe(4);
  });
});

describe('difficulties', () => {
  const curve = (mode: (typeof MODE_IDS)[number]) => {
    const run = newRun(new Rng(1), mode);
    return Array.from({ length: DEPARTMENTS_PER_RUN + 1 }, (_, at) => [1, 2, 3].map((s) => waveDifficulties({ ...run, at }, s))).flat(2);
  };

  it('never drop from one wave to the next, and rise by one at a time', () => {
    const waves = curve('office');
    expect(waves).toHaveLength(36);
    waves.slice(1).forEach((d, i) => expect([0, 1]).toContain(d - waves[i]));
    expect(waves.slice(0, 9)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 2]);
  });

  it('raise every wave by one each, up to the top of the scale', () => {
    for (const mode of MODE_IDS) expect(curve(mode)).toEqual(curve('office').map((d) => d + MODES[mode].harder));
    expect(MODE_IDS.map((mode) => Math.max(...curve(mode)))).toEqual([5, 6, MAX_DIFFICULTY]);
  });
});

describe('daily challenge', () => {
  const kept = new Map<string, string>();
  beforeEach(() => vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) }));
  afterEach(() => {
    vi.unstubAllGlobals();
    kept.clear();
  });

  it('changes at midnight in Singapore', () => {
    expect(dailyDate(new Date('2026-12-23T15:59:59Z'))).toBe('2026-12-23');
    expect(dailyDate(new Date('2026-12-23T16:00:00Z'))).toBe('2026-12-24');
    expect(dateLabel('2026-12-23')).toMatch(/Wed.*23 Dec/);
  });

  it('gets harder through the week', () => {
    // 21 December 2026 is a Monday.
    const week = [21, 22, 23, 24, 25, 26, 27].map((d) => dailyMode(`2026-12-${d}`));
    expect(week).toEqual(['office', 'office', 'office', 'overtime', 'overtime', 'burnout', 'burnout']);
  });

  it('has a seed nobody can type', () => {
    expect(cleanSeed(dailySeed('2026-12-23'))).not.toBe(dailySeed('2026-12-23'));
  });

  it("keeps the day's best score", () => {
    recordDaily('2026-12-23', 500, true);
    recordDaily('2026-12-23', 300, false);
    expect(dailyRecord('2026-12-23')).toEqual({ date: '2026-12-23', best: 500, cleared: true, tries: 2 });
    expect(dailyRecord('2026-12-24')).toBeNull();
    kept.set('noted-with-thanks.daily', '{broken');
    expect(dailyRecord('2026-12-23')).toBeNull();
  });
});

/** An arena that only keeps what is spawned. */
function fakeArena(): Arena & { enemies: Enemy[] } {
  let building: Enemy[] | null = null;
  return {
    pool: new BulletPool(4096),
    rng: new Rng(5),
    player: { x: 240, y: 560 },
    enemies: [],
    enemyCount() {
      return this.enemies.length;
    },
    finalBursting: () => false,
    spawn(e) {
      (building ?? this.enemies).push(e);
      return e;
    },
    retreatAll() {
      this.enemies = [];
    },
    caption() {},
    build(spawn) {
      building = [];
      spawn();
      const built = building;
      building = null;
      return built;
    },
    beginSection() {},
    beginWave() {},
    waveClear() {},
    sectionClear() {},
    stageClear() {},
  };
}

describe('practice', () => {
  const drills = (kind: DrillKind) => drillGroups(kind).flatMap((g) => g.drills.map((d) => d.drill));

  it('lists every swarm and escort, and every boss with its moves', () => {
    expect(drills('swarm')).toHaveLength(SWARMS.length);
    expect(drills('escort')).toHaveLength(ESCORTS.length);
    expect(drillGroups('boss')).toHaveLength(9);
    for (const g of drillGroups('boss')) expect(g.drills.length).toBeGreaterThanOrEqual(4);
  });

  it('spawns each one, again once it is beaten', () => {
    for (const d of (['swarm', 'escort', 'boss'] as const).flatMap(drills)) {
      const a = fakeArena();
      const s = new Script(drillScript(a, d, 'random'));
      for (let t = 0; t < 40; t++) s.step();
      expect(a.enemies.length, drillName(d)).toBeGreaterThan(0);
      if (d.kind === 'boss') expect(a.enemies[0].phases).toHaveLength(d.move ? 1 : 3);
      a.enemies = [];
      for (let t = 0; t < 100; t++) s.step();
      expect(a.enemies.length, drillName(d)).toBeGreaterThan(0);
    }
  });

  it('puts the chosen shield on them', () => {
    for (const shield of SHIELD_IDS) {
      const a = fakeArena();
      const s = new Script(drillScript(a, { kind: 'swarm', shape: 'block' }, shield));
      for (let t = 0; t < 40; t++) s.step();
      expect(a.enemies.some((e) => e.shield.type === shield)).toBe(true);
      expect(a.enemies.every((e) => e.shield.type === shield || e.shield.type === 'plain')).toBe(true);
    }
  });
});

describe('arrow keys in the menu', () => {
  const box = (left: number, top: number) => ({ left, top, right: left + 100, bottom: top + 20 });
  const grid = [box(110, 0), box(0, 30), box(110, 30), box(0, 60)];

  it('go to the next button that way, and stay in the row sideways', () => {
    expect(nearest(box(0, 0), grid, 1, 0)).toBe(0);
    expect(nearest(box(0, 0), grid, 0, 1)).toBe(1);
    expect(nearest(box(110, 30), grid, 0, -1)).toBe(0);
    expect(nearest(box(0, 60), grid, 1, 0)).toBe(-1);
  });
});

describe('shield introductions', () => {
  it('say each shield is new just before its first wave, and fit on a phone', () => {
    for (const text of Object.values(SHIELD_INTRO)) for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(46);
    const run = newRun(new Rng(3));
    const [, dept] = run.route;
    run.at = 1;
    const a = fakeArena();
    const said: string[] = [];
    a.caption = (text) => void said.push(text);
    let sections = 0;
    a.sectionClear = () => void sections++;
    const s = new Script(levelScript(a, run));
    const worn: string[][] = [];
    for (let t = 0; t < 5000 && sections < 2; t++) {
      s.step();
      if (a.enemies.length) worn.push([...new Set(a.enemies.map((e) => e.shield.type))]);
      a.enemies = [];
    }
    const shields = [FEATURED[dept as Department], run.secondary[dept]!];
    const intros = said.filter((t) => t.startsWith('NEW SHIELD'));
    expect(intros).toEqual(shields.map((id) => `NEW SHIELD: ${id.toUpperCase()}\n${SHIELD_INTRO[id as keyof typeof SHIELD_INTRO]}`));
    // Three waves a section: the first of each has the new shield.
    expect(worn[0]).toContain(shields[0]);
    expect(worn[3]).toContain(shields[1]);
  });
});

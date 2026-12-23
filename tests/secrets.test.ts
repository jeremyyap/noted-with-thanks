import { describe, expect, it } from 'vitest';
import { canHit } from '../src/bullets/laser';
import { BulletPool } from '../src/bullets/pool';
import { H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import { Script } from '../src/core/script';
import { cleanSeed } from '../src/core/seed';
import { BOSS_MOVES } from '../src/enemies/bossMoves';
import { advancePhase, createEnemy, enterHover, type Enemy } from '../src/enemies/enemy';
import { applyCard, filteredChance, newRun, offerCards, type Run } from '../src/run/run';
import { runSeed, SECRETS, secretOf } from '../src/run/secrets';
import { pickTip } from '../src/run/tips';
import { hitShield, makeShield, SHIELDS, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { levelScript } from '../src/stage/levels';
import { SQUADS } from '../src/stage/squads';
import { dressSwarm, SWARMS } from '../src/stage/swarms';
import { makeWave } from '../src/stage/waves';
import { boldParts, plainText } from '../src/ui/bold';
import { fillerPool } from '../src/ui/inbox';

const secretRun = (seed: string, rng = new Rng(1)) => newRun(rng, 'office', secretOf(cleanSeed(seed)));

/** Plays a level with every enemy destroyed at once, and returns all that appeared. */
function enemiesOf(run: Run): Enemy[] {
  const seen: Enemy[] = [];
  let building: Enemy[] | null = null;
  const a = {
    pool: new BulletPool(10),
    rng: new Rng(3),
    player: { x: W / 2, y: H - 80 },
    enemyCount: () => 0,
    finalBursting: () => false,
    spawn: (e: Enemy) => ((building ?? seen).push(e), e),
    build(spawnWave: () => void) {
      const built: Enemy[] = (building = []);
      spawnWave();
      building = null;
      return built;
    },
    retreatAll() {},
    caption() {},
    beginSection() {},
    beginWave() {},
    waveClear() {},
    sectionClear() {},
    stageClear() {},
  } as unknown as Arena;
  for (const _ of levelScript(a, run));
  return seen;
}

describe('secret seeds', () => {
  it('give a new random run each time, while other seeds always give the same one', () => {
    for (const s of SECRETS) {
      const drawn = Array.from({ length: 5 }, () => runSeed(s.seed));
      expect(drawn).not.toContain(s.seed);
      expect(new Set(drawn).size).toBe(5);
    }
    expect(runSeed('K7Q2MX')).toBe('K7Q2MX');
    expect(runSeed('')).not.toBe(runSeed(''));
  });

  it('can be typed any way, and only whole', () => {
    expect(secretOf(cleanSeed('Noted with thanks.'))?.invincible).toBe(true);
    expect(secretOf(cleanSeed('email storm'))?.nonstop).toBe(true);
    expect(secretOf(cleanSeed('run'))).toMatchObject({ oneLife: true, speed: 1.2 });
    for (const seed of ['', 'RUNS', 'PLAIN', 'K7Q2MX']) expect(secretOf(seed)).toBeNull();
    // Each fits in the seed box.
    for (const s of SECRETS) expect(cleanSeed(s.seed)).toBe(s.seed);
  });

  it("a shield's name puts it in place of every Plain one, in level 1 and its boss too", () => {
    for (const { id, name } of Object.values(SHIELDS)) {
      if (id === 'plain') continue;
      const run = secretRun(name);
      const worn = (at: number): Set<ShieldId> => ((run.at = at), new Set(enemiesOf(run).flatMap((e) => [e.shield.type, ...e.phases.map((p) => p.shield)])));
      expect([...worn(0)], name).toEqual([id]);
      for (const at of [1, 2, 3]) expect(worn(at), name).not.toContain('plain');
    }
    expect(new Set(enemiesOf(secretRun('')).map((e) => e.shield.type))).toEqual(new Set(['plain']));
  });

  it('waiting enemies out: every wave and each boss bar is gone after 20 seconds, with nothing to shoot', () => {
    const secret = SECRETS.find((s) => s.waitOut)!;
    const run = secretRun(secret.seed);
    const limit = secret.waitOut! * 60;
    /** How long each wave lasted, and how many bars its enemies had. */
    const waves: { ticks: number; bars: number }[] = [];
    const captions: string[] = [];
    const clocks: number[] = [];
    let enemies: Enemy[] = [];
    let building: Enemy[] | null = null;
    const a = {
      pool: new BulletPool(10),
      rng: new Rng(3),
      player: { x: W / 2, y: H - 80 },
      enemyCount: () => enemies.length,
      finalBursting: () => false,
      spawn: (e: Enemy) => ((building ?? enemies).push(e), e),
      build(spawnWave: () => void) {
        const built: Enemy[] = (building = []);
        spawnWave();
        building = null;
        return built;
      },
      retreatAll: () => expect.unreachable('they should not fly off'),
      runDown(left: number) {
        expect(left).toBeLessThan(1);
        expect(left).toBeGreaterThanOrEqual(0);
        waves[waves.length - 1].ticks++;
        if (left === 0) enemies = enemies.filter((e) => advancePhase(e));
      },
      caption: (text: string) => captions.push(text),
      beginSection() {},
      beginWave: (clock: number) => (clocks.push(clock), waves.push({ ticks: 0, bars: Math.max(...enemies.map((e) => e.phases.length)) })),
      waveClear() {},
      sectionClear() {},
      stageClear() {},
    } as unknown as Arena;
    for (run.at = 0; run.at < run.route.length; run.at++) for (const _ of levelScript(a, run));
    expect(waves.length).toBeGreaterThan(30);
    for (const w of waves) expect(w.ticks).toBe(limit * w.bars);
    // Waiting earns no speed bonus, and nothing explains what happens when you shoot.
    expect(new Set(clocks)).toEqual(new Set([0]));
    expect(captions.filter((c) => /shoot|NEW SHIELD/i.test(c))).toEqual([]);
    for (let i = 0; i < 200; i++) expect(pickTip(new Rng(i), null, false).firing).toBeFalsy();
  });

  it('UNSUBSCRIBE: no shield sends anything back', () => {
    const run = secretRun('unsubscribe');
    for (const type of Object.keys(SHIELDS) as ShieldId[]) {
      const pool = new BulletPool(100);
      const ctx = { pool, rng: new Rng(1), target: { x: 240, y: 560 }, filtered: filteredChance(run) };
      const s = makeShield(type, 24, 22);
      for (let i = 0; i < 24; i++) {
        const b = pool.alloc()!;
        b.vy = -8;
        b.shot = 'ping';
        b.faction = 'player';
        hitShield(s, b, 240, 100, ctx);
      }
      expect(s.value, type).toBe(0);
      expect(pool.count, type).toBe(0);
    }
    // Nor is there any point in cards that soften it.
    for (let seed = 1; seed < 60; seed++) {
      const r = secretRun('unsubscribe', new Rng(seed));
      applyCard(r, { kind: 'weapon', weapon: 'ping' });
      for (const c of offerCards(r, new Rng(seed))) if (c.kind === 'upgrade') expect(['outOfOffice', 'slowReply', 'spamFilter', 'workLife']).not.toContain(c.upgrade);
    }
  });
});

describe('faster enemies', () => {
  /** Plays a wave for `ticks` at this pace; returns the shots fired, and where its enemies were every 66 ticks of their own time. */
  function play(spawnWave: (a: Arena) => void, pace: number, seed: number, ticks: number) {
    const enemies: Enemy[] = [];
    const a = { pool: new BulletPool(6000), rng: new Rng(seed), player: { x: W / 2, y: H - 80 }, spawn: (e: Enemy) => (enemies.push(Object.assign(e, { pace })), e) } as unknown as Arena;
    spawnWave(a);
    let shots = 0;
    const places: number[][] = [];
    for (let t = 1; t <= ticks; t++) {
      for (const e of enemies) {
        e.t += e.pace;
        e.move(e);
        e.script?.step(e.pace);
      }
      if (t % Math.round(66 / pace) === 0) places.push(enemies.flatMap((e) => [e.x, e.y]));
      shots += a.pool.count;
      a.pool.clear();
    }
    return { shots, places };
  }

  const waves: [name: string, spawnWave: (a: Arena) => void][] = [
    ...SQUADS.map((s): [string, (a: Arena) => void] => [s.name, (a) => makeWave(s.rating, 'plain', undefined, s).spawn(a)]),
    ...SWARMS.map((s): [string, (a: Arena) => void] => [s.shape, (a) => makeWave(s.rating, 'plain', dressSwarm(new Rng(1), s, 'plain', [])).spawn(a)]),
    ...Object.values(BOSS_MOVES)
      .flat()
      .map((m): [string, (a: Arena) => void] => [
        m.name,
        (a) => void a.spawn(createEnemy({ kind: 'boss', phases: [{ shield: 'plain', max: 100, pattern: m.pattern(a) }], move: enterHover(W / 2, 130, 110, 420, 120) })),
      ]),
  ];

  it.each(waves)('%s: moves and fires the same, in five sixths of the time', (_, spawnWave) => {
    let [usual, fast] = [0, 0];
    for (let seed = 1; seed <= 4; seed++) {
      const one = play(spawnWave, 1, seed, 1152);
      const two = play(spawnWave, 1.2, seed, 960);
      usual += one.shots;
      fast += two.shots;
      // The first few seconds, to within a tick or so.
      for (let i = 0; i < 8; i++) two.places[i].forEach((v, k) => expect(Math.abs(v - one.places[i][k])).toBeLessThan(2));
    }
    expect(fast / usual).toBeGreaterThan(0.9);
    expect(fast / usual).toBeLessThan(1.1);
  });

  it.each(waves)('%s: is still there when its 20 seconds are up', (_, spawnWave) => {
    const { places } = play(spawnWave, 1.2, 1, 1200);
    const there = places[places.length - 1];
    expect(there.some((v, i) => i % 2 === 0 && v > -60 && v < W + 60)).toBe(true);
  });

  /** Plays an attack at this pace; returns the most lasers that can hit you at once, and the share of the time that any can. */
  function lasersOf(spawnWave: (a: Arena) => void, pace: number) {
    const enemies: Enemy[] = [];
    const pool = new BulletPool(6000);
    pool.laserPace = pace;
    const a = { pool, rng: new Rng(1), player: { x: W / 2, y: H - 80 }, spawn: (e: Enemy) => (enemies.push(Object.assign(e, { pace })), e) } as unknown as Arena;
    spawnWave(a);
    let [most, on] = [0, 0];
    const ticks = Math.round(3000 / pace);
    for (let t = 0; t < ticks; t++) {
      for (const e of enemies) {
        e.t += pace;
        e.move(e);
        e.script?.step(pace);
      }
      let hot = 0;
      for (let i = pool.count - 1; i >= 0; i--) {
        const b = pool.active[i];
        if (b.arming > 0) b.arming--;
        if (b.length === 0 || (b.life > 0 && --b.life === 0)) pool.release(b);
        else if (canHit(b)) hot++;
      }
      most = Math.max(most, hot);
      if (hot) on++;
    }
    return { most, on: on / ticks };
  }

  it.each(waves.filter(([, spawnWave]) => lasersOf(spawnWave, 1).most > 0))('%s: no more lasers at once, nor for more of the time', (_, spawnWave) => {
    const usual = lasersOf(spawnWave, 1);
    const fast = lasersOf(spawnWave, 1.2);
    expect(fast.most).toBe(usual.most);
    expect(Math.abs(fast.on - usual.on)).toBeLessThan(0.02);
  });

  it('keeps a tempo exactly, though waits are whole ticks', () => {
    const ticks = (tempo: number, wait: () => Generator<number, void, void>) => {
      let n = 0;
      const s = new Script(
        (function* () {
          for (let i = 0; i < 100; i++) yield* wait();
        })(),
      );
      for (; !s.done; n++) s.step(tempo);
      return n - 1;
    };
    const seven = function* () {
      yield 7;
    };
    expect(ticks(1, seven)).toBe(700);
    expect(Math.abs(ticks(1.2, seven) - 700 / 1.2)).toBeLessThan(1);
  });
});

describe('bold in emails', () => {
  it('is between double asterisks', () => {
    expect(boldParts('reply **now**, please')).toEqual([
      { text: 'reply ', bold: false },
      { text: 'now', bold: true },
      { text: ', please', bold: false },
    ]);
    expect(plainText('**UNSUBSCRIBE**')).toBe('UNSUBSCRIBE');
  });

  it('marks only secret seeds in the inbox, and never gives away the one that is the name of the game', () => {
    const bold = fillerPool('Sam').flatMap((t) => t.emails.flatMap((e) => boldParts(e.body).filter((p) => p.bold)));
    const seeds = bold.map((p) => cleanSeed(p.text));
    for (const s of seeds) expect(secretOf(s), s).not.toBeNull();
    expect(seeds).toEqual(expect.arrayContaining(['UNSUBSCRIBE', 'RUN', 'EMAILSTORM', 'PAPERTRAIL', 'BUBBLETEA', 'PIVOTTABLES']));
    expect(seeds).not.toContain('NOTEDWITHTHANKS');
  });
});

describe('a secret shield that works through its neighbours', () => {
  it('leaves no wave without a swarm', () => {
    for (const seed of ['SYNERGY', 'ALIGNMENT']) {
      for (let n = 1; n <= 30; n++) {
        const waves: Enemy[][] = [];
        let building = false;
        const a = {
          pool: new BulletPool(100),
          rng: new Rng(n),
          player: { x: W / 2, y: H - 80 },
          spawn: (e: Enemy) => {
            if (building) waves[waves.length - 1].push(e);
            return e;
          },
          build: (f: () => void) => {
            waves.push([]);
            building = true;
            f();
            building = false;
            return waves[waves.length - 1];
          },
          enemyCount: () => 0,
          finalBursting: () => false,
          caption() {},
          beginSection() {},
          beginWave() {},
          waveClear() {},
          sectionClear() {},
          stageClear() {},
        } as unknown as Arena;
        for (const _ of levelScript(a, secretRun(seed, new Rng(n)))) if (waves.length >= 9) break;
        // Every swarm has at least 6 enemies, and most waves of squads have fewer.
        for (const wave of waves.slice(0, 9)) expect(wave.length).toBeGreaterThanOrEqual(6);
      }
    }
  });
});

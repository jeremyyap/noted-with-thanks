import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import { cleanSeed } from '../src/core/seed';
import { advancePhase, type Enemy } from '../src/enemies/enemy';
import { applyCard, filteredChance, newRun, offerCards, type Run } from '../src/run/run';
import { runSeed, SECRETS, secretOf } from '../src/run/secrets';
import { pickTip } from '../src/run/tips';
import { hitShield, makeShield, SHIELDS, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { levelScript } from '../src/stage/levels';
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

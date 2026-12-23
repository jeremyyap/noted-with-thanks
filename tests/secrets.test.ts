import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { H, W } from '../src/config';
import { Rng } from '../src/core/rng';
import { exactly, Script } from '../src/core/script';
import { cleanSeed } from '../src/core/seed';
import type { Enemy } from '../src/enemies/enemy';
import { applyCard, filteredChance, newRun, offerCards, type Run } from '../src/run/run';
import { runSeed, SECRETS, secretOf } from '../src/run/secrets';
import { hitShield, makeShield, SHIELDS, type ShieldId } from '../src/shields/shields';
import type { Arena } from '../src/stage/arena';
import { ESCORTS } from '../src/stage/escorts';
import { levelScript } from '../src/stage/levels';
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

  it('UNSUBSCRIBE: every escort fires about twice as often', () => {
    const fired = (escort: (typeof ESCORTS)[number], fireRate: number) => {
      let shots = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const enemies: Enemy[] = [];
        const a = { pool: new BulletPool(4000), rng: new Rng(seed), player: { x: W / 2, y: H - 80 }, spawn: (e: Enemy) => (enemies.push(Object.assign(e, { fireRate })), e) } as unknown as Arena;
        makeWave(escort.rating, 'plain', [], undefined, escort).spawn(a);
        for (let t = 0; t < 2400; t++) {
          for (const e of enemies) {
            e.t++;
            e.move(e);
            e.script?.step(e.fireRate);
          }
          shots += a.pool.count;
          a.pool.clear();
        }
      }
      return shots;
    };
    for (const escort of ESCORTS) {
      const ratio = fired(escort, 2) / fired(escort, 1);
      expect(ratio, escort.name).toBeGreaterThan(1.6);
      expect(ratio, escort.name).toBeLessThan(2.4);
    }
  });
});

describe("a script's tempo", () => {
  it('shortens its waits, odd ones too, but not exact ones', () => {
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
    expect(ticks(2, seven)).toBe(350);
    expect(ticks(2, () => exactly(7))).toBe(700);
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

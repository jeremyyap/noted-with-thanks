import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { WEAPONS } from '../src/weapons/weapons';
import {
  applyCard,
  damageScale,
  DEPARTMENTS,
  DEPARTMENTS_PER_RUN,
  echoFreeChance,
  echoSpeedScale,
  filteredChance,
  hitBonus,
  shotSize,
  cardsFromUrl,
  MULTITASKING,
  LEVEL_DAMAGE,
  MAX_LEVEL,
  MAX_WEAPONS,
  newRun,
  offerCards,
  startingOffer,
  UPGRADES,
  type Card,
  type Run,
  cardView,
  FEATURED,
  ITEMS,
  recipientOf,
  DEMO,
  BEGINNER_WEAPONS,
  levelFromUrl,
  skipTo,
} from '../src/run/run';
import { exchangeAt, givingUpEmails, ITEM, writeStory, type Story } from '../src/run/story';
import { Juggle } from '../src/run/juggle';
import { SHIELDS } from '../src/shields/shields';
import type { LevelId } from '../src/run/run';

const key = (c: Card) => (c.kind === 'weapon' ? c.weapon : c.upgrade);

describe('run route', () => {
  it('is the intro, three different departments, then the boss', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = newRun(new Rng(seed));
      expect(r.route[0]).toBe('intro');
      expect(r.route.at(-1)).toBe('boss');
      const depts = r.route.slice(1, -1);
      expect(depts).toHaveLength(DEPARTMENTS_PER_RUN);
      expect(new Set(depts).size).toBe(DEPARTMENTS_PER_RUN);
      for (const d of depts) expect(DEPARTMENTS).toContain(d);
    }
  });

  it('varies between runs', () => {
    const routes = new Set(Array.from({ length: 10 }, (_, s) => newRun(new Rng(s + 1)).route.join()));
    expect(routes.size).toBeGreaterThan(3);
  });
});

describe('cards', () => {
  it('a run starts with a choice of three different weapons', () => {
    const offer = startingOffer(new Rng(4));
    expect(offer).toHaveLength(3);
    expect(offer.every((c) => c.kind === 'weapon')).toBe(true);
    expect(new Set(offer.map(key)).size).toBe(3);
  });

  it('offers three different cards, with a weapon and an upgrade among them', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun(new Rng(seed));
      applyCard(run, { kind: 'weapon', weapon: 'ping' });
      const cards = offerCards(run, new Rng(seed * 7));
      expect(cards).toHaveLength(3);
      expect(new Set(cards.map(key)).size).toBe(3);
      expect(cards.some((c) => c.kind === 'weapon')).toBe(true);
      expect(cards.some((c) => c.kind === 'upgrade')).toBe(true);
    }
  });

  it('there is always something to choose, for a whole run', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = new Rng(seed);
      const run = newRun(rng);
      applyCard(run, startingOffer(rng)[rng.int(0, 2)]);
      // Four levels with a choice after each of their four sections.
      for (let i = 0; i < 16; i++) {
        const cards = offerCards(run, rng);
        expect(cards.length).toBeGreaterThan(0);
        expect(new Set(cards.map(key)).size).toBe(cards.length);
        applyCard(run, cards[rng.int(0, cards.length - 1)]);
      }
    }
  });

  it('a weapon card adds a new weapon, or levels up one you carry', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    applyCard(run, { kind: 'weapon', weapon: 'spam' });
    expect(run.weapons).toEqual(['ping', 'spam']);
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    expect(run.weapons).toEqual(['ping', 'spam']);
    expect(run.levels.ping).toBe(2);
    expect(damageScale(run, 'ping')).toBeCloseTo(1 + LEVEL_DAMAGE);
    expect(damageScale(run, 'spam')).toBe(1);
  });

  it('with three weapons, only your own are offered, and never past max level', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun(new Rng(seed));
      for (const w of ['ping', 'draft', 'stream'] as const) applyCard(run, { kind: 'weapon', weapon: w });
      run.levels.stream = MAX_LEVEL;
      expect(run.weapons).toHaveLength(MAX_WEAPONS);
      for (const c of offerCards(run, new Rng(seed))) {
        if (c.kind === 'weapon') expect(['ping', 'draft']).toContain(c.weapon);
      }
    }
  });

  it('upgrades stack to their max and are then no longer offered', () => {
    const run: Run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    for (let i = 0; i < 10; i++) applyCard(run, { kind: 'upgrade', upgrade: 'outOfOffice' });
    expect(run.upgrades.outOfOffice).toBe(UPGRADES.outOfOffice.max);
    for (let seed = 1; seed <= 30; seed++) {
      expect(offerCards(run, new Rng(seed)).some((c) => c.kind === 'upgrade' && c.upgrade === 'outOfOffice')).toBe(false);
    }
  });
});

describe('Reorg and Multitasking', () => {
  const offered = (run: Run, upgrade: string) => {
    const found: Card[] = [];
    for (let seed = 1; seed <= 200; seed++) found.push(...offerCards(run, new Rng(seed)).filter((c) => key(c) === upgrade));
    return found;
  };

  it('Reorg swaps a level 1 weapon, in its place, for a new one at the top level', () => {
    const run = newRun(new Rng(1));
    for (const w of ['ping', 'draft', 'stream'] as const) applyCard(run, { kind: 'weapon', weapon: w });
    run.levels.ping = run.levels.stream = 2;
    const cards = offered(run, 'reorg');
    expect(cards.length).toBeGreaterThan(0);
    const gives = new Set<string>();
    for (const c of cards) {
      if (c.kind !== 'upgrade' || !c.swap) throw new Error('no swap');
      expect(c.swap.from).toBe('draft');
      expect(run.weapons).not.toContain(c.swap.to);
      gives.add(c.swap.to);
      const after = structuredClone(run);
      applyCard(after, c);
      expect(after.weapons).toEqual(['ping', c.swap.to, 'stream']);
      expect(after.levels).toEqual({ ping: 2, [c.swap.to]: MAX_LEVEL, stream: 2 });
    }
    expect(gives.size).toBe(4);
  });

  it('Reorg is not offered without a level 1 weapon', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    expect(offered(run, 'reorg')).toHaveLength(0);
  });

  it('Multitasking needs two weapons', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    expect(offered(run, 'multitasking')).toHaveLength(0);
    applyCard(run, { kind: 'weapon', weapon: 'draft' });
    expect(offered(run, 'multitasking').length).toBeGreaterThan(0);
  });
});

describe('upgrade effects', () => {
  it('scale with stacks, and do nothing outside a run', () => {
    const run = newRun(new Rng(1));
    expect([echoFreeChance(run), echoSpeedScale(run), filteredChance(run), shotSize(run)]).toEqual([0, 1, 0, 1]);
    run.upgrades = { outOfOffice: 2, slowReply: 1, spamFilter: 3 };
    expect(echoFreeChance(run)).toBeCloseTo(0.2);
    expect(echoSpeedScale(run)).toBeCloseTo(0.92);
    expect(filteredChance(run)).toBeCloseTo(0.3);
    expect([echoFreeChance(null), echoSpeedScale(null), filteredChance(null), shotSize(null), damageScale(null, 'ping'), hitBonus(null, 0, true)]).toEqual([0, 1, 0, 1, 1, 0]);
  });

  it('damage bonuses add up: weapon level, staying still or moving, and the trade-offs', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    run.levels.ping = 3;
    expect(damageScale(run, 'ping')).toBeCloseTo(1.4);
    run.upgrades = { focusTime: 3, hotDesking: 2 };
    expect(damageScale(run, 'ping', true)).toBeCloseTo(1.85);
    expect(damageScale(run, 'ping', false)).toBeCloseTo(1.6);
    run.upgrades = { stronglyWorded: 1, workLife: 1, multitasking: 1 };
    expect(damageScale(run, 'ping')).toBeCloseTo(1.5);
    expect(damageScale(run, 'ping', false, true)).toBeCloseTo(1.7);
    expect(shotSize(run)).toBe(1.25);
    expect(echoSpeedScale(run)).toBeCloseTo(0.75);
  });

  it('Face to face grows as you get closer; Behind their back needs the enemy below you', () => {
    const run = newRun(new Rng(1));
    run.upgrades = { faceToFace: 1 };
    expect([30, 60, 180, 300, 500].map((d) => hitBonus(run, d, true))).toEqual([0.4, 0.4, 0.2, 0, 0]);
    run.upgrades = { behindTheirBack: 1 };
    expect([hitBonus(run, 30, true), hitBonus(run, 30, false)]).toEqual([0.4, 0]);
  });
});

describe('the run as an email chain', () => {
  const ROUTE = ['intro', 'legal', 'sustainability', 'audit', 'boss'] as const;
  /** Every email of a run's story, in thread order. */
  const thread = (st: Story, route: readonly LevelId[] = ROUTE) => [st.manager, ...route.flatMap((id) => (st.levels[id] ?? []).flatMap((x) => [x.you, x.reply]))];

  it('each run requests one of the items, and every email replies to its subject', () => {
    const items = new Set(Array.from({ length: 40 }, (_, s) => newRun(new Rng(s + 1)).item));
    expect(items).toEqual(new Set(ITEMS));
    const st = writeStory({ item: 'poster', route: ROUTE, name: 'Intern' });
    expect(st.manager.subject).toBe(ITEM.poster.subject);
    for (const m of thread(st).slice(1)) expect(m.subject).toBe(`RE: ${ITEM.poster.subject}`);
  });

  it('the stickers add "(NOT URGENT)" to the subject from the exception request on', () => {
    const st = writeStory({ item: 'stickers', route: ROUTE, name: 'Intern' });
    const [first, second] = st.levels.intro!;
    expect(first.you.subject).toBe('RE: Request for "URGENT" stickers');
    expect(first.reply.subject).toBe('RE: Request for "URGENT" stickers');
    expect(second.you.subject).toBe('RE: Request for "URGENT" stickers (NOT URGENT)');
    expect(exchangeAt(st, 'boss', 0).reply.subject).toBe('RE: Request for "URGENT" stickers (NOT URGENT)');
    // The toner moves to the Level 4 printer the same way.
    expect(writeStory({ item: 'toner', route: ROUTE, name: 'Intern' }).levels.intro![1].you.subject).toBe('RE: Request for printer toner (Level 4)');
  });

  it('each level has a recipient, and each department features a different shield', () => {
    expect(recipientOf('intro')).toBe('Procurement');
    expect(recipientOf('boss')).toBe('Office of the Director');
    expect(recipientOf('comms')).toBe('Corporate Communications');
    const shields = Object.values(FEATURED);
    expect(new Set(shields).size).toBe(shields.length);
    for (const s of shields) expect(SHIELDS[s]).toBeDefined();
  });

  it('your manager asks for the item; Procurement refuses, then ends by naming the route', () => {
    const st = writeStory({ item: 'stamp', route: ROUTE, name: 'Intern' });
    const intro = st.levels.intro!;
    expect(intro).toHaveLength(4);
    expect(st.manager.body).toContain('"APPROVED" stamp');
    expect(intro[0].you.body).toContain('procure the stamp');
    expect(intro[0].reply.body).toContain('the office cat\'s promotion to Senior Manager');
    expect(intro[1].you.body).toContain('injured his writing hand');
    expect(intro[1].reply.body).toContain('QuestionnaireSG');
    expect(intro[2].reply.body).toContain('3 (three) quotations');
    expect(intro[3].reply.body).toContain('the stamp requires approval from the following stakeholder departments, in this order: Legal, Sustainability and Internal Audit.');
  });

  it('each department has four exchanges, and the Director hears who approved', () => {
    for (const item of ITEMS) {
      const st = writeStory({ item, route: ROUTE, name: 'Intern' });
      for (const id of ['legal', 'sustainability', 'audit'] as const) {
        const xs = st.levels[id]!;
        expect(xs).toHaveLength(4);
        expect(xs[0].you.body).toContain(`approval for ${ITEM[item].short}`);
      }
      const ask = st.levels.boss![0].you.body;
      expect(ask).toContain('approved by Legal, Sustainability and Internal Audit.');
    }
  });

  it('a level with more sections than exchanges repeats its last', () => {
    const st = writeStory({ item: 'stamp', route: ROUTE, name: 'Intern' });
    expect(exchangeAt(st, 'intro', 9)).toBe(st.levels.intro![3]);
  });

  it('an email has attachments exactly when its body says something is attached', () => {
    // Every department, in runs of three.
    const routes = [ROUTE, ['intro', 'finance', 'hr', 'comms', 'boss'], ['intro', 'facilities', 'audit', 'legal', 'boss']] as const;
    for (const item of ITEMS) {
      for (const route of routes) for (const m of [...thread(writeStory({ item, route, name: 'Intern' }), route)]) {
        expect(Boolean(m.attachments?.length), m.body).toBe(/attached/i.test(m.body));
      }
    }
    expect(writeStory({ item: 'toner', route: ROUTE, name: 'Intern' }).levels.intro![3].you.attachments).toHaveLength(3);
  });

  it('on game over the intern resigns and the manager replies "Noted with thanks."', () => {
    const [resign, reply] = givingUpEmails('legal', { item: 'stamp', route: ['intro', 'legal', 'boss'], name: 'Intern' }, 'RE: x');
    expect(resign.from).toBe('You');
    expect(resign.role).toBe('To: Alvin Ng');
    expect(resign.subject).toBe('RE: x');
    expect(resign.body).toContain('Legal has sent it back again.');
    expect(resign.body).toContain('resignation');
    expect(resign.body.endsWith('\nIntern')).toBe(true);
    expect(reply.from).toBe('Alvin Ng');
    expect(reply.body).toBe('Hi Intern,\n\nNoted with thanks.\n\nAlvin');
  });

  it("the player's name signs their emails and greets them in replies", () => {
    const st = writeStory({ item: 'stamp', route: ROUTE, name: 'Mei Ling' });
    expect(st.levels.intro![0].you.body.endsWith('\nMei Ling')).toBe(true);
    expect(st.levels.intro![0].reply.body.startsWith('Hi Mei Ling,')).toBe(true);
    expect(st.manager.body.startsWith('Hi Mei Ling,')).toBe(true);
  });

  it('card views name their icon and, for a weapon you carry, the next level', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    expect(cardView(run, { kind: 'weapon', weapon: 'ping' })).toMatchObject({ icon: 'ping', level: 2 });
    expect(cardView(run, { kind: 'weapon', weapon: 'spam' })).toMatchObject({ icon: 'spam', level: undefined });
    expect(cardView(run, { kind: 'upgrade', upgrade: 'slowReply' }).icon).toBe('slowReply');
  });

  it('new weapons show pros and cons; level-ups do not', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    for (const w of WEAPONS) {
      const v = cardView(run, { kind: 'weapon', weapon: w.id });
      if (w.id === 'ping') expect(v.pros).toBeUndefined();
      else {
        expect(v.pros!.length).toBeGreaterThan(0);
        expect(v.cons!.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('starting offer', () => {
  it('a first run offers the beginner weapons', () => {
    const offer = startingOffer(new Rng(5), true);
    expect(offer.map((c) => (c.kind === 'weapon' ? c.weapon : null))).toEqual(['ping', 'broadcast', 'chaser']);
  });

  it('later runs offer random weapons that vary with the seed', () => {
    const sets = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      sets.add(
        startingOffer(new Rng(seed))
          .map((c) => (c.kind === 'weapon' ? c.weapon : ''))
          .join(','),
      );
    }
    expect(sets.size).toBeGreaterThan(5);
  });
});

describe('the demo', () => {
  it('only ever offers the three beginner weapons', () => {
    if (!DEMO) return;
    for (let seed = 1; seed <= 30; seed++) {
      const rng = new Rng(seed);
      const run = newRun(rng);
      for (const c of startingOffer(rng)) if (c.kind === 'weapon') expect(BEGINNER_WEAPONS).toContain(c.weapon);
      applyCard(run, { kind: 'weapon', weapon: 'ping' });
      for (let i = 0; i < 4; i++)
        for (const c of offerCards(run, rng)) if (c.kind === 'weapon') expect(BEGINNER_WEAPONS).toContain(c.weapon);
    }
  });
});


describe('starting at a later level', () => {
  it('only when the page address asks for one there is', () => {
    expect(levelFromUrl('?level=4&bullets=80')).toBe(4);
    for (const q of ['', '?level=1', '?level=6', '?level=x', '?level=2.5']) expect(levelFromUrl(q), q).toBe(1);
  });

  it('has taken every card before it but the last', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = new Rng(seed);
      const run = newRun(rng);
      skipTo(run, 4, rng);
      expect(run.at).toBe(3);
      expect(run.weapons.length).toBeGreaterThan(0);
      const stacks = (o: Partial<Record<string, number>>) => Object.values(o).reduce<number>((t, n) => t + n!, 0);
      // Reorg gives two levels for its card.
      expect(stacks(run.levels) + stacks(run.upgrades)).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('Multitasking', () => {
  const wait = (j: Juggle, ticks: number) => {
    for (let t = 0; t < ticks; t++) j.step();
  };

  it('starts when you switch, runs out, and staying put earns nothing', () => {
    const j = new Juggle();
    wait(j, 1000);
    expect(j.active).toBe(false);
    j.switched('ping', 'spam');
    wait(j, MULTITASKING.ticks - 1);
    expect(j.active).toBe(true);
    wait(j, 1);
    expect(j.active).toBe(false);
  });

  it('needs the weapon to have rested, so flicking to and fro earns nothing', () => {
    const j = new Juggle();
    j.switched('ping', 'spam');
    wait(j, 10);
    j.switched('spam', 'ping');
    expect(j.active).toBe(false);
    wait(j, 10);
    j.switched('ping', 'spam');
    expect(j.active).toBe(false);
    wait(j, MULTITASKING.rest);
    expect(j.rested('ping')).toBe(1);
    j.switched('spam', 'ping');
    expect(j.active).toBe(true);
  });

  it('can be asked for in the page address, with a weapon to switch to', () => {
    expect(cardsFromUrl('?level=4&cards=multitasking,reorg,nope')).toEqual(['multitasking']);
    for (let seed = 1; seed <= 20; seed++) {
      const run = newRun(new Rng(seed));
      skipTo(run, 2, new Rng(seed), ['multitasking']);
      expect(run.upgrades.multitasking).toBe(1);
      expect(run.weapons.length).toBeGreaterThanOrEqual(2);
    }
  });
});

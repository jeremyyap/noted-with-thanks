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
  hitboxScale,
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
} from '../src/run/run';
import { givingUpEmail, ITEM, managerEmail, replyEmail, replySubject, yourEmail } from '../src/run/story';
import { SHIELDS } from '../src/shields/shields';

const key = (c: Card) => (c.kind === 'life' ? 'life' : c.kind === 'weapon' ? c.weapon : c.upgrade);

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

  it('extra lives are rare', () => {
    let lives = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const run = newRun(new Rng(seed));
      applyCard(run, { kind: 'weapon', weapon: 'ping' });
      if (offerCards(run, new Rng(seed)).some((c) => c.kind === 'life')) lives++;
    }
    expect(lives).toBeGreaterThan(10);
    expect(lives).toBeLessThan(100);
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
      for (const w of ['ping', 'bounce', 'stream'] as const) applyCard(run, { kind: 'weapon', weapon: w });
      run.levels.stream = MAX_LEVEL;
      expect(run.weapons).toHaveLength(MAX_WEAPONS);
      for (const c of offerCards(run, new Rng(seed))) {
        if (c.kind === 'weapon') expect(['ping', 'bounce']).toContain(c.weapon);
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

  it('an extra life card gives a life', () => {
    expect(applyCard(newRun(new Rng(1)), { kind: 'life' })).toBe(1);
  });
});

describe('upgrade effects', () => {
  it('scale with stacks, and do nothing outside a run', () => {
    const run = newRun(new Rng(1));
    expect([echoFreeChance(run), echoSpeedScale(run), hitboxScale(run)]).toEqual([0, 1, 1]);
    run.upgrades = { outOfOffice: 2, slowReply: 1, lowProfile: 1 };
    expect(echoFreeChance(run)).toBeCloseTo(0.2);
    expect(echoSpeedScale(run)).toBeCloseTo(0.92);
    expect(hitboxScale(run)).toBeCloseTo(0.8);
    expect([echoFreeChance(null), echoSpeedScale(null), hitboxScale(null), damageScale(null, 'ping')]).toEqual([0, 1, 1, 1]);
  });
});

describe('the run as an email chain', () => {
  it('each run requests one of the items, and your emails reply to its subject', () => {
    const items = new Set(Array.from({ length: 40 }, (_, s) => newRun(new Rng(s + 1)).item));
    expect(items).toEqual(new Set(ITEMS));
    expect(replySubject('toner')).toBe(`RE: ${ITEM.toner.subject}`);
  });

  it('each level has a recipient, and each department features a different shield', () => {
    expect(recipientOf('intro')).toBe('Procurement');
    expect(recipientOf('boss')).toBe('Office of the Director');
    expect(recipientOf('comms')).toBe('Corporate Communications');
    const shields = Object.values(FEATURED);
    expect(new Set(shields).size).toBe(shields.length);
    for (const s of shields) expect(SHIELDS[s]).toBeDefined();
  });

  it('your manager asks for the item; Procurement ends by naming the route', () => {
    const run = { item: 'stamp' as const, route: ['intro', 'legal', 'it', 'audit', 'boss'] as const, name: 'Intern' };
    expect(managerEmail(run).body).toContain('"APPROVED" stamp');
    expect(yourEmail('intro', 0, run).body).toContain('procure the stamp');
    expect(replyEmail('intro', 0, run).body).toContain('PR-01');
    expect(replyEmail('intro', 2, run).body).toContain('the stamp requires approval from the following stakeholder departments, in this order: Legal, IT and Internal Audit.');
  });

  it('an email has attachments exactly when its body says something is attached', () => {
    const run = { item: 'toner' as const, route: ['intro', 'hr', 'it', 'audit', 'boss'] as const, name: 'Intern' };
    const mails = [managerEmail(run), ...[0, 1, 2].flatMap((i) => [yourEmail('intro', i, run), replyEmail('intro', i, run)])];
    for (const m of mails) expect(Boolean(m.attachments?.length), m.body).toBe(/attached/i.test(m.body));
    expect(yourEmail('intro', 2, run).attachments).toHaveLength(4);
  });

  it('on game over the intern sends "Noted with thanks."', () => {
    const mail = givingUpEmail('intro', { item: 'stamp', route: ['intro', 'boss'], name: 'Intern' });
    expect(mail.from).toBe('You');
    expect(mail.body).toBe('Hi Bryan,\n\nNoted with thanks.\n\nIntern');
  });

  it("the player's name signs their emails and greets them in replies", () => {
    const run = { item: 'stamp' as const, route: ['intro', 'legal', 'it', 'audit', 'boss'] as const, name: 'Mei Ling' };
    expect(yourEmail('intro', 0, run).body.endsWith('\nMei Ling')).toBe(true);
    expect(replyEmail('intro', 0, run).body.startsWith('Hi Mei Ling,')).toBe(true);
    expect(managerEmail(run).body.startsWith('Hi Mei Ling,')).toBe(true);
  });

  it('card views name their icon and, for a weapon you carry, the next level', () => {
    const run = newRun(new Rng(1));
    applyCard(run, { kind: 'weapon', weapon: 'ping' });
    expect(cardView(run, { kind: 'weapon', weapon: 'ping' })).toMatchObject({ icon: 'ping', level: 2 });
    expect(cardView(run, { kind: 'weapon', weapon: 'spam' })).toMatchObject({ icon: 'spam', level: undefined });
    expect(cardView(run, { kind: 'upgrade', upgrade: 'slowReply' }).icon).toBe('slowReply');
    expect(cardView(run, { kind: 'life' }).icon).toBe('life');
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


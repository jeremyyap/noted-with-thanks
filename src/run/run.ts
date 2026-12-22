import type { Rng } from '../core/rng';
import type { ShieldId } from '../shields/shields';
import { PROS_CONS, WEAPONS, type WeaponId } from '../weapons/weapons';

/**
 * A run: a fixed intro level, three of the seven department levels in random order,
 * then the final boss. You start with one weapon (chosen from three) and between
 * levels choose one of three cards: an extra life (rare), a weapon (new, or a level
 * up if you have it), or a game upgrade.
 */

/** The department levels; three are drawn for each run, each featuring one shield. */
export const DEPARTMENTS = ['finance', 'sustainability', 'legal', 'hr', 'comms', 'facilities', 'audit'] as const;
export type Department = (typeof DEPARTMENTS)[number];
/** The intro (tutorial) level is Procurement; the boss is the Office of the Director. */
export type LevelId = 'intro' | Department | 'boss';
export const DEPARTMENTS_PER_RUN = 3;

/** The shield each department's level features. */
export const FEATURED: Record<Department, ShieldId> = {
  finance: 'leverage',
  sustainability: 'resilience',
  legal: 'granularity',
  hr: 'synergy',
  comms: 'alignment',
  facilities: 'blitz',
  audit: 'disruption',
};

/** The item the run's emails request; one is drawn for each run. */
export const ITEMS = ['ribbon', 'stamp', 'stickers', 'poster', 'toner'] as const;
export type ItemId = (typeof ITEMS)[number];

export const MAX_WEAPONS = 3;
export const MAX_LEVEL = 5;
/** Extra damage per weapon level above 1. */
export const LEVEL_DAMAGE = 0.2;
/** Chance that a choice includes an extra life. */
export const EXTRA_LIFE_CHANCE = 1 / 6;

export type UpgradeId = 'outOfOffice' | 'slowReply' | 'lowProfile';

export interface UpgradeDef {
  name: string;
  /** What one stack does. */
  blurb: string;
  /** Most stacks you can hold. */
  max: number;
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  outOfOffice: { name: 'Out of office', blurb: '10% of hits drain the shield with no pushback', max: 3 },
  slowReply: { name: 'Slow reply', blurb: 'pushback flies 8% slower', max: 3 },
  lowProfile: { name: 'Low profile', blurb: 'your hitbox is 20% smaller', max: 2 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export type Card = { kind: 'life' } | { kind: 'weapon'; weapon: WeaponId } | { kind: 'upgrade'; upgrade: UpgradeId };

export interface Run {
  /** Weapons you carry, in key order (1, 2, 3). */
  weapons: WeaponId[];
  /** Level of each weapon you carry (1 = as found). */
  levels: Partial<Record<WeaponId, number>>;
  /** Stacks of each game upgrade. */
  upgrades: Partial<Record<UpgradeId, number>>;
  /** The levels of this run, in order. */
  route: LevelId[];
  /** Index into route of the level being played (or about to be). */
  at: number;
  /** What the run's emails request. */
  item: ItemId;
  /** The second shield each department's level introduces: one no department of the run features, all different. */
  secondary: Partial<Record<LevelId, ShieldId>>;
}

const ALL_WEAPONS = WEAPONS.map((w) => w.id);

function shuffled<T>(xs: readonly T[], rng: Rng): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The public demo: a run is Procurement only, ending with its boss. The departments are
 * still drawn (Procurement's last reply names them), but not played. Set to false for
 * the full run.
 */
export const DEMO = true;

/** How many levels of the route a run plays: just the intro in the demo. */
export function levelsToPlay(run: Run): number {
  return DEMO ? 1 : run.route.length;
}

export function newRun(rng: Rng): Run {
  const depts = shuffled(DEPARTMENTS, rng).slice(0, DEPARTMENTS_PER_RUN);
  const item = ITEMS[rng.int(0, ITEMS.length - 1)];
  const featured = depts.map((d) => FEATURED[d]);
  const spare = shuffled(Object.values(FEATURED).filter((s) => !featured.includes(s)), rng);
  const secondary = Object.fromEntries(depts.map((d, i) => [d, spare[i]]));
  return { weapons: [], levels: {}, upgrades: {}, route: ['intro', ...depts, 'boss'], at: 0, item, secondary };
}

/** The difficulty of the level being played: its place in the run (Procurement is 1). */
export function difficultyOf(run: Run): number {
  return run.at + 1;
}

/**
 * The special shields a wave of the current department level may use, besides Plain.
 * Section 1 introduces the department's featured shield and section 2 the level's
 * secondary one: the first wave has only the new shield, the others any shield
 * introduced so far in the run. Later sections introduce nothing new. `section` and
 * `wave` count from 1.
 */
export function shieldsForWave(run: Run, section: number, wave: number): ShieldId[] {
  const introducedBy = (id: LevelId): ShieldId[] => (id in FEATURED ? [FEATURED[id as Department], run.secondary[id]!] : []);
  const [featured, secondary] = introducedBy(run.route[run.at]);
  if (!featured) return [];
  if (wave === 1 && section === 1) return [featured];
  if (wave === 1 && section === 2) return [secondary];
  const earlier = run.route.slice(0, run.at).flatMap(introducedBy);
  return section === 1 ? [...earlier, featured] : [...earlier, featured, secondary];
}

/** The weapons a run can offer: in the demo only the beginner three, else all of them. */
function runWeapons(): readonly WeaponId[] {
  return DEMO ? BEGINNER_WEAPONS : ALL_WEAPONS;
}

/** Offered on a player's very first run: the easiest weapons to pick up. */
export const BEGINNER_WEAPONS: readonly WeaponId[] = ['ping', 'broadcast', 'chaser'];

/** The three weapons offered at the start of a run: the beginner set on a first run, else random. */
export function startingOffer(rng: Rng, firstRun = false): Card[] {
  const weapons = firstRun ? BEGINNER_WEAPONS : shuffled(runWeapons(), rng).slice(0, 3);
  return weapons.map((weapon) => ({ kind: 'weapon', weapon }));
}

/** Weapon cards you could be offered: any weapon while you carry fewer than 3, else your own below max level. */
function weaponChoices(run: Run): WeaponId[] {
  const own = run.weapons.filter((w) => (run.levels[w] ?? 1) < MAX_LEVEL);
  if (run.weapons.length >= MAX_WEAPONS) return own;
  return [...own, ...runWeapons().filter((w) => !run.weapons.includes(w))];
}

function upgradeChoices(run: Run): UpgradeId[] {
  return UPGRADE_IDS.filter((u) => (run.upgrades[u] ?? 0) < UPGRADES[u].max);
}

/**
 * The three cards offered between levels. Usually a mix of weapons and upgrades (at
 * least one of each when both are available); now and then one is an extra life.
 */
export function offerCards(run: Run, rng: Rng): Card[] {
  const cards: Card[] = [];
  if (rng.next() < EXTRA_LIFE_CHANCE) cards.push({ kind: 'life' });
  const weapons = shuffled(weaponChoices(run), rng).map((weapon): Card => ({ kind: 'weapon', weapon }));
  const upgrades = shuffled(upgradeChoices(run), rng).map((upgrade): Card => ({ kind: 'upgrade', upgrade }));
  // One of each first, then fill from both at random.
  if (weapons.length) cards.push(weapons.shift()!);
  if (upgrades.length && cards.length < 3) cards.push(upgrades.shift()!);
  const rest = shuffled([...weapons, ...upgrades], rng);
  while (cards.length < 3 && rest.length) cards.push(rest.shift()!);
  // Nothing left to offer: lives fill the gap.
  while (cards.length < 3) cards.push({ kind: 'life' });
  return shuffled(cards, rng);
}

/** Takes a card. Returns lives to add (an extra life card gives one). */
export function applyCard(run: Run, card: Card): number {
  if (card.kind === 'life') return 1;
  if (card.kind === 'upgrade') {
    run.upgrades[card.upgrade] = Math.min(UPGRADES[card.upgrade].max, (run.upgrades[card.upgrade] ?? 0) + 1);
    return 0;
  }
  const w = card.weapon;
  if (run.weapons.includes(w)) run.levels[w] = Math.min(MAX_LEVEL, (run.levels[w] ?? 1) + 1);
  else if (run.weapons.length < MAX_WEAPONS) {
    run.weapons.push(w);
    run.levels[w] = 1;
  }
  return 0;
}

/** A card's title and a short line saying what it does. */
export function cardText(run: Run, card: Card): [string, string] {
  if (card.kind === 'life') return ['Extra life', 'one more heart'];
  if (card.kind === 'upgrade') {
    const u = UPGRADES[card.upgrade];
    const n = run.upgrades[card.upgrade] ?? 0;
    return [`${u.name} (${n + 1}/${u.max})`, u.blurb];
  }
  const def = WEAPONS.find((w) => w.id === card.weapon)!;
  if (run.weapons.includes(card.weapon)) {
    const lv = run.levels[card.weapon] ?? 1;
    return [`${def.name} Lv ${lv + 1}`, `+${Math.round(LEVEL_DAMAGE * 100)}% damage`];
  }
  return [run.weapons.length ? `New weapon: ${def.name}` : def.name, def.blurb];
}

/** Damage multiplier for a weapon at its current level. */
export function damageScale(run: Run | null, w: WeaponId): number {
  if (!run) return 1;
  return 1 + LEVEL_DAMAGE * ((run.levels[w] ?? 1) - 1);
}

/** Chance that a hit drains without an echo (Out of office). */
export function echoFreeChance(run: Run | null): number {
  return run ? 0.1 * (run.upgrades.outOfOffice ?? 0) : 0;
}

/** Multiplies every echo's speed (Slow reply). */
export function echoSpeedScale(run: Run | null): number {
  return run ? 0.92 ** (run.upgrades.slowReply ?? 0) : 1;
}

/** Multiplies the player's hitbox (Low profile). */
export function hitboxScale(run: Run | null): number {
  return run ? 0.8 ** (run.upgrades.lowProfile ?? 0) : 1;
}

const DEPARTMENT_NAMES: Record<Department, string> = {
  finance: 'Finance',
  sustainability: 'Sustainability',
  legal: 'Legal',
  hr: 'HR',
  comms: 'Corporate Communications',
  facilities: 'Facilities',
  audit: 'Internal Audit',
};

export function levelName(id: LevelId): string {
  if (id === 'intro') return 'Procurement';
  if (id === 'boss') return 'Final approval';
  return DEPARTMENT_NAMES[id];
}

/** Who each level's emails are addressed to (who replies once one is sent). */
export function recipientOf(id: LevelId): string {
  if (id === 'boss') return 'Office of the Director';
  return levelName(id);
}

/** What a card shows: its icon (a weapon id, upgrade id or 'life'), title and detail. */
export interface CardView {
  kind: Card['kind'];
  icon: WeaponId | UpgradeId | 'life';
  title: string;
  detail: string;
  /** For a weapon you carry: the level it would go up to. */
  level?: number;
  /** For a weapon you don't carry yet: what it is good and bad at. */
  pros?: string[];
  cons?: string[];
}

export function cardView(run: Run, card: Card): CardView {
  const [title, detail] = cardText(run, card);
  if (card.kind === 'life') return { kind: 'life', icon: 'life', title, detail };
  if (card.kind === 'upgrade') return { kind: 'upgrade', icon: card.upgrade, title, detail };
  const owned = run.weapons.includes(card.weapon);
  return {
    kind: 'weapon',
    icon: card.weapon,
    title,
    detail,
    level: owned ? (run.levels[card.weapon] ?? 1) + 1 : undefined,
    ...(owned ? {} : PROS_CONS[card.weapon]),
  };
}

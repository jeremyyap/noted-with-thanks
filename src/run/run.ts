import type { Rng } from '../core/rng';
import type { ShieldId } from '../shields/shields';
import { MODES, type ModeId } from './modes';
import type { Secret } from './secrets';
import { PROS_CONS, WEAPONS, type WeaponId } from '../weapons/weapons';

/**
 * A run: a fixed intro level, three of the seven department levels in random order,
 * then the final boss. You start with one weapon (chosen from three) and between
 * levels choose one of three cards: a weapon (new, or a level up if you have it)
 * or a game upgrade.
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
export const MAX_LEVEL = 3;
/** Extra damage per weapon level above 1. Every damage bonus is a share of the weapon's base damage, and they add up. */
export const LEVEL_DAMAGE = 0.2;

export type UpgradeId =
  | 'outOfOffice'
  | 'slowReply'
  | 'focusTime'
  | 'hotDesking'
  | 'spamFilter'
  | 'faceToFace'
  | 'behindTheirBack'
  | 'stronglyWorded'
  | 'workLife'
  | 'multitasking'
  | 'reorg';

/** Focus time: extra damage per stack while you stay still. */
export const STILL_DAMAGE = 0.15;
/** Hot-desking: extra damage per stack while you keep moving. */
export const MOVING_DAMAGE = 0.1;
/** Ticks without moving before you count as staying still, so a small dodge or a slow finger doesn't flicker between the two. */
export const STILL_AFTER = 10;
/** Spam filter: share of pushback bullets that never appear, per stack. */
export const FILTERED = 0.1;
/** Face to face: extra damage this close to an enemy's shield (px) or closer, falling to none at `far`. */
export const FACE_TO_FACE = { damage: 0.4, near: 60, far: 300 };
/** Behind their back: extra damage to enemies below you. */
export const BEHIND_DAMAGE = 0.4;
/** Strongly worded email: extra damage, and how much bigger your shots and their pushback get. */
export const STRONGLY_WORDED = { damage: 0.2, size: 1.25 };
/** Work-life balance: slower pushback for less damage. */
export const WORK_LIFE = { damage: -0.1, echoSpeed: 0.75 };
/** Multitasking: extra damage after you switch weapons, for how long, and how long a weapon must have been put away to earn it (ticks). See juggle.ts. */
export const MULTITASKING = { damage: 0.2, ticks: 240, rest: 240 };

export interface UpgradeDef {
  name: string;
  /** What one stack does. */
  blurb: string;
  /** Most stacks you can hold. */
  max: number;
  /** For one with a price: shown instead of the blurb. */
  pros?: string[];
  cons?: string[];
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  outOfOffice: { name: 'Out of office', blurb: '10% of hits drain the shield with no pushback', max: 3 },
  slowReply: { name: 'Slow reply', blurb: 'pushback flies 8% slower', max: 3 },
  focusTime: { name: 'Focus time', blurb: '+15% damage while you stay still', max: 3 },
  hotDesking: { name: 'Hot-desking', blurb: '+10% damage while you keep moving', max: 3 },
  spamFilter: { name: 'Spam filter', blurb: '10% of pushback bullets never appear', max: 3 },
  faceToFace: { name: 'Face to face', blurb: 'up to +40% damage the closer you are to the enemy you hit', max: 1 },
  behindTheirBack: { name: 'Behind their back', blurb: '+40% damage to enemies below you', max: 1 },
  stronglyWorded: {
    name: 'Strongly worded email',
    blurb: '+20% damage and 25% bigger shots, but 25% bigger pushback',
    max: 1,
    pros: ['20% more damage', 'your shots are 25% bigger'],
    cons: ['their pushback is 25% bigger too'],
  },
  workLife: {
    name: 'Work-life balance',
    blurb: 'pushback flies 25% slower, but -10% damage',
    max: 1,
    pros: ['pushback flies 25% slower'],
    cons: ['10% less damage'],
  },
  multitasking: {
    name: 'Multitasking',
    blurb: `+20% damage for ${MULTITASKING.ticks / 60} seconds after you switch weapons`,
    max: 1,
    pros: [`20% more damage for ${MULTITASKING.ticks / 60} seconds after you switch weapons`],
    cons: [`only for a weapon you have put away for ${MULTITASKING.rest / 60} seconds`],
  },
  reorg: { name: 'Reorg', blurb: 'swaps a level 1 weapon for a random one at the top level', max: 1 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export type Card =
  | { kind: 'weapon'; weapon: WeaponId }
  /** `swap` is Reorg's: the level 1 weapon it takes, and the one it gives (a surprise until you take the card). */
  | { kind: 'upgrade'; upgrade: UpgradeId; swap?: { from: WeaponId; to: WeaponId } };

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
  /** The game difficulty chosen in the menu. */
  mode: ModeId;
  /** What the run's emails request. */
  item: ItemId;
  /** The second shield each department's level introduces: one no department of the run features, all different. */
  secondary: Partial<Record<LevelId, ShieldId>>;
  /** What its seed secretly changes, if anything. */
  secret: Secret | null;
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
 * Set to true for a demo build: a run is Procurement only, ending with its boss. The
 * departments are still drawn (Procurement's last reply names them), but not played.
 */
export const DEMO = false;

/** How many levels of the route a run plays: just the intro in the demo. */
export function levelsToPlay(run: Run): number {
  return DEMO ? 1 : run.route.length;
}

export function newRun(rng: Rng, mode: ModeId = 'office', secret: Secret | null = null): Run {
  const depts = shuffled(DEPARTMENTS, rng).slice(0, DEPARTMENTS_PER_RUN);
  const item = ITEMS[rng.int(0, ITEMS.length - 1)];
  const featured = depts.map((d) => FEATURED[d]);
  const spare = shuffled(Object.values(FEATURED).filter((s) => !featured.includes(s)), rng);
  const secondary = Object.fromEntries(depts.map((d, i) => [d, spare[i]]));
  return { weapons: [], levels: {}, upgrades: {}, route: ['intro', ...depts, 'boss'], at: 0, mode, item, secondary, secret };
}

/** The difficulty of the level being played: its place in the run (Procurement is 1), and more in the harder modes. */
export function difficultyOf(run: Run): number {
  return run.at + 1 + MODES[run.mode].harder;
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

/** Upgrades that only soften pushback: never offered when a secret seed has taken it away. */
const PUSHBACK_ONLY: readonly UpgradeId[] = ['outOfOffice', 'slowReply', 'spamFilter', 'workLife'];

function upgradeChoices(run: Run, rng: Rng): Card[] {
  const cards: Card[] = [];
  for (const upgrade of UPGRADE_IDS) {
    if (run.secret?.noPushback && PUSHBACK_ONLY.includes(upgrade)) continue;
    if (upgrade === 'reorg') {
      const from = shuffled(run.weapons.filter((w) => (run.levels[w] ?? 1) === 1), rng)[0];
      const to = shuffled(runWeapons().filter((w) => !run.weapons.includes(w)), rng)[0];
      if (from && to) cards.push({ kind: 'upgrade', upgrade, swap: { from, to } });
      continue;
    }
    // With a single weapon there is nothing to switch to.
    if (upgrade === 'multitasking' && run.weapons.length < 2) continue;
    if ((run.upgrades[upgrade] ?? 0) < UPGRADES[upgrade].max) cards.push({ kind: 'upgrade', upgrade });
  }
  return cards;
}

/**
 * The three cards offered between levels: a mix of weapons and upgrades, with at least one
 * of each when both are available. Fewer only when you have maxed out nearly everything.
 */
export function offerCards(run: Run, rng: Rng): Card[] {
  const cards: Card[] = [];
  const weapons = shuffled(weaponChoices(run), rng).map((weapon): Card => ({ kind: 'weapon', weapon }));
  const upgrades = shuffled(upgradeChoices(run, rng), rng);
  // One of each first, then fill from both at random.
  if (weapons.length) cards.push(weapons.shift()!);
  if (upgrades.length) cards.push(upgrades.shift()!);
  const rest = shuffled([...weapons, ...upgrades], rng);
  while (cards.length < 3 && rest.length) cards.push(rest.shift()!);
  return shuffled(cards, rng);
}

/** Takes a card. */
export function applyCard(run: Run, card: Card): void {
  if (card.kind === 'upgrade' && card.swap) {
    // Reorg: the new weapon takes the old one's place, so the others keep their keys.
    const { from, to } = card.swap;
    run.weapons[run.weapons.indexOf(from)] = to;
    delete run.levels[from];
    run.levels[to] = MAX_LEVEL;
    return;
  }
  if (card.kind === 'upgrade') {
    run.upgrades[card.upgrade] = Math.min(UPGRADES[card.upgrade].max, (run.upgrades[card.upgrade] ?? 0) + 1);
    return;
  }
  const w = card.weapon;
  if (run.weapons.includes(w)) run.levels[w] = Math.min(MAX_LEVEL, (run.levels[w] ?? 1) + 1);
  else if (run.weapons.length < MAX_WEAPONS) {
    run.weapons.push(w);
    run.levels[w] = 1;
  }
}

/** Cards you take in a level: one after each section but the last, and one after its boss. */
const CARDS_PER_LEVEL = 4;

/** The level to start at, from `?level=4` in the page URL (2 to 5, the Director); 1 without it. */
export function levelFromUrl(search: string): number {
  const n = Number(new URLSearchParams(search).get('level'));
  return Number.isInteger(n) && n >= 2 && n <= DEPARTMENTS_PER_RUN + 2 ? n : 1;
}

/** The upgrades to have when starting at a later level, from `&cards=multitasking,stronglyWorded` in the page URL. */
export function cardsFromUrl(search: string): UpgradeId[] {
  const asked = (new URLSearchParams(search).get('cards') ?? '').split(',');
  return UPGRADE_IDS.filter((u) => u !== 'reorg' && asked.includes(u));
}

/**
 * Starts a new run at a later level (from 1), with cards taken at random for the ones before it: a
 * weapon, and all that follow but the last, which is still to choose. The upgrades in `wanted` are
 * among them (with a second weapon, which some need).
 */
export function skipTo(run: Run, level: number, rng: Rng, wanted: readonly UpgradeId[] = []): void {
  run.at = level - 1;
  const first = startingOffer(rng).slice(0, wanted.length ? 2 : 1);
  const sure = [...first, ...wanted.map((upgrade): Card => ({ kind: 'upgrade', upgrade }))];
  for (const card of sure) applyCard(run, card);
  for (let i = sure.length; i < run.at * CARDS_PER_LEVEL; i++) applyCard(run, offerCards(run, rng)[0]);
}

export function weaponName(id: WeaponId): string {
  return WEAPONS.find((w) => w.id === id)!.name;
}

/** A card's title and a short line saying what it does. */
export function cardText(run: Run, card: Card): [string, string] {
  if (card.kind === 'upgrade') {
    const u = UPGRADES[card.upgrade];
    if (card.swap) return [u.name, `swap ${weaponName(card.swap.from)} (Lv 1) for a random new weapon at Lv ${MAX_LEVEL}`];
    if (u.max === 1) return [u.name, u.blurb];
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

/** Damage multiplier for a shot as it is fired: the weapon's level, and upgrades that don't depend on what it hits. `switched`: Multitasking's bonus is running. */
export function damageScale(run: Run | null, w: WeaponId, still = false, switched = false): number {
  if (!run) return 1;
  const u = run.upgrades;
  return (
    1 +
    LEVEL_DAMAGE * ((run.levels[w] ?? 1) - 1) +
    (still ? STILL_DAMAGE * (u.focusTime ?? 0) : MOVING_DAMAGE * (u.hotDesking ?? 0)) +
    (u.stronglyWorded ? STRONGLY_WORDED.damage : 0) +
    (u.workLife ? WORK_LIFE.damage : 0) +
    (u.multitasking && switched ? MULTITASKING.damage : 0)
  );
}

/**
 * Added to damageScale when a shot lands: for how close you are to the shield it hit (px
 * from its edge), and whether that enemy is below you.
 */
export function hitBonus(run: Run | null, distance: number, below: boolean): number {
  if (!run) return 0;
  const { damage, near, far } = FACE_TO_FACE;
  const closeness = Math.min(1, Math.max(0, (far - distance) / (far - near)));
  return (run.upgrades.faceToFace ? damage * closeness : 0) + (run.upgrades.behindTheirBack && below ? BEHIND_DAMAGE : 0);
}

/** Chance that a hit drains without an echo (Out of office). */
export function echoFreeChance(run: Run | null): number {
  return run ? 0.1 * (run.upgrades.outOfOffice ?? 0) : 0;
}

/** Multiplies every echo's speed (Slow reply, Work-life balance). */
export function echoSpeedScale(run: Run | null): number {
  return run ? 0.92 ** (run.upgrades.slowReply ?? 0) * (run.upgrades.workLife ? WORK_LIFE.echoSpeed : 1) : 1;
}

/** Chance that a pushback bullet never appears (Spam filter, or a secret seed that stops them all). */
export function filteredChance(run: Run | null): number {
  if (run?.secret?.noPushback) return 1;
  return run ? FILTERED * (run.upgrades.spamFilter ?? 0) : 0;
}

/** Multiplies the size of your shots, and so of their echoes (Strongly worded email). */
export function shotSize(run: Run | null): number {
  return run?.upgrades.stronglyWorded ? STRONGLY_WORDED.size : 1;
}

/** Whether switching weapons earns extra damage (Multitasking). */
export function multitasks(run: Run | null): boolean {
  return !!run?.upgrades.multitasking;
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

/** What a card shows: its icon (a weapon id or upgrade id), title and detail. */
export interface CardView {
  kind: Card['kind'];
  icon: WeaponId | UpgradeId;
  title: string;
  detail: string;
  /** For a weapon you carry: the level it would go up to. */
  level?: number;
  /** For a weapon you don't carry yet, or an upgrade with a price: what is good and bad about it. */
  pros?: string[];
  cons?: string[];
}

export function cardView(run: Run, card: Card): CardView {
  const [title, detail] = cardText(run, card);
  if (card.kind === 'upgrade') {
    const { pros, cons } = UPGRADES[card.upgrade];
    return { kind: 'upgrade', icon: card.upgrade, title, detail, pros, cons };
  }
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

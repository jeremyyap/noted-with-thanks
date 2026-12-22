import { W } from '../config';
import {
  aimedVolley,
  burst,
  doubleRing,
  dropper,
  rain,
  ringPulse,
  scatter,
  stack,
  surgeRing,
  sweep,
} from '../enemies/patterns';
import type { ShieldId } from '../shields/shields';
import { centreOnly, INSIDE_OUT, Kit, SPECIALS, split, type Attack, type Formation } from './formation';

/**
 * Groups of single enemies: squads, which make a whole wave, and escorts, which join a
 * swarm (swarms.ts says which escorts each swarm may have).
 */
export interface Group {
  name: string;
  rating: number;
  /** Has a 'core' enemy, so it can be built around Synergy or Alignment. */
  core?: boolean;
  /** Every enemy wears the main shield. */
  uniform?: boolean;
  build(k: Kit): void;
}

/** x, or its mirror image when s is -1. */
const mx = (s: number, x: number) => (s > 0 ? x : W - x);
const flip = (s: -1 | 1): -1 | 1 => (s > 0 ? -1 : 1);

// ------------------------------------------------------------------ attacks

const aim: Attack = (k) => aimedVolley(k.a, { every: k.every(100), n: 1, spread: 0, speed: 2.6 });
const ring: Attack = (k) => ringPulse(k.a, { every: k.every(110), n: 10, speed: 1.8 });
const bursts: Attack = (k) => burst(k.a, { every: k.every(120), n: 3, gap: 8, speed: 2.8 });
const drizzle: Attack = (k) => rain(k.a, { every: k.every(24), cone: 1.3, speed: 1.6 });
const stacks: Attack = (k) => stack(k.a, { every: k.every(130), n: 4, lanes: 1, spread: 0, speed: [1.7, 3.2] });
const stack3: Attack = (k) => stack(k.a, { every: k.every(180), n: 3, lanes: 3, spread: 0.8, speed: [1.7, 2.9] });
const wiper: Attack = (k) => sweep(k.a, { width: 1.9, steps: 9, gap: 6, speed: 2.0, rest: k.every(70) });
const pellets: Attack = (k) => scatter(k.a, { every: k.every(140), n: 6, spread: 0.75, speed: [1.6, 2.8] });
const surge: Attack = (k) => surgeRing(k.a, { every: k.every(140), n: 11, speed: 0.6, maxSpeed: 2.8 });
const twoRings: Attack = (k) => doubleRing(k.a, { every: k.every(180), n: 9, speed: 1.6, gap: 16 });
const drop: Attack = (k) => dropper(k.a, { every: k.every(55), speed: 2.4 });

const anyOf =
  (attacks: readonly Attack[]): Attack =>
  (k) =>
    attacks[k.a.rng.int(0, attacks.length - 1)](k);

/** A few shots at a time. */
const light = anyOf([aim, bursts, stacks]);
/** Fills more of the screen. */
const heavy = anyOf([ring, wiper, pellets, surge, twoRings, stack3]);

// ------------------------------------------------------------------ squads and escorts

const PAIR = [[-75, 10], [75, 10]] as const;
const DIAMOND = [[-62, -44], [62, -44], [-62, 44], [62, 44]] as const;

/** Squads. Ratings 1 and 2 are Procurement's. */
const GROUPS: Group[] = [
  // 1: two or three enemies, one kind of attack each.
  {
    name: 'aiming pair',
    rating: 1,
    uniform: true,
    build(k) {
      k.hover('main', 24, 140, 140, aim);
      k.hover('main', 24, 340, 140, aim);
    },
  },
  {
    name: 'aiming trio',
    rating: 1,
    uniform: true,
    build(k) {
      k.hover('main', 24, 100, 150, aim);
      k.hover('main', 24, 240, 110, aim);
      k.hover('main', 24, 380, 150, aim);
    },
  },
  {
    name: 'burst pair',
    rating: 1,
    uniform: true,
    build(k) {
      k.hover('main', 24, 150, 130, bursts);
      k.hover('main', 24, 330, 130, bursts);
    },
  },
  {
    name: 'rain and aimers',
    rating: 1,
    build(k) {
      k.hover('main', 28, 240, 110, drizzle);
      k.hover('other', 22, 100, 160, aim);
      k.hover('other', 22, 380, 160, aim);
    },
  },
  {
    name: 'stack pair',
    rating: 1,
    uniform: true,
    build(k) {
      k.hover('main', 26, 130, 120, stacks);
      k.hover('main', 26, 350, 120, stacks);
    },
  },
  {
    name: 'ring and aimer',
    rating: 1,
    build(k) {
      const s = k.side();
      k.hover('main', 30, mx(s, 340), 120, ring);
      k.hover('other', 26, mx(s, 130), 150, aim);
    },
  },
  {
    name: 'passers and aimer',
    rating: 1,
    build(k) {
      k.passers('other', 4, 90, k.side(), drop);
      k.hover('main', 26, 240, 170, aim);
    },
  },
  // 2: a mix.
  {
    name: 'aim, ring, aim',
    rating: 2,
    build(k) {
      k.hover('other', 26, 100, 160, aim);
      k.hover('main', 32, 240, 110, ring);
      k.hover('other', 26, 380, 160, aim);
    },
  },
  {
    name: 'wiper and bursts',
    rating: 2,
    build(k) {
      k.hover('main', 32, 240, 100, wiper);
      k.hover('other', 26, 100, 160, bursts);
      k.hover('other', 26, 380, 160, bursts);
    },
  },
  {
    name: 'scatters and rain',
    rating: 2,
    build(k) {
      k.hover('main', 28, 120, 130, pellets);
      k.hover('main', 28, 360, 130, pellets);
      k.hover('other', 30, 240, 90, drizzle);
    },
  },
  {
    name: 'surge and stacks',
    rating: 2,
    build(k) {
      k.hover('main', 34, 240, 110, surge);
      k.hover('other', 26, 110, 160, stacks);
      k.hover('other', 26, 370, 160, stacks);
    },
  },
  {
    name: 'double rings',
    rating: 2,
    build(k) {
      const s = k.side();
      k.hover('main', 30, mx(s, 140), 110, twoRings);
      k.hover('main', 30, mx(s, 330), 140, twoRings);
      k.hover('other', 24, mx(s, 420), 190, aim);
    },
  },
  {
    name: 'swoopers and ring',
    rating: 2,
    build(k) {
      k.swoopers('other', 4, k.side(), 230, bursts);
      k.hover('main', 30, 240, 100, ring);
    },
  },
  {
    name: 'crossing passers',
    rating: 2,
    build(k) {
      const s = k.side();
      k.passers('other', 3, 150, s, drop);
      k.passers('other', 3, 200, flip(s), aim);
      k.hover('main', 32, 240, 90, wiper);
    },
  },
  {
    name: 'stacks and scatters',
    rating: 2,
    build(k) {
      k.hover('other', 24, 80, 170, pellets);
      k.hover('main', 28, 190, 110, stack3);
      k.hover('main', 28, 290, 110, stack3);
      k.hover('other', 24, 400, 170, pellets);
    },
  },
  // 3
  {
    name: 'huddle',
    rating: 3,
    core: true,
    build(k) {
      k.huddle(240, 130, heavy, PAIR, light);
    },
  },
  {
    name: 'trident and passers',
    rating: 3,
    build(k) {
      k.passers('other', 3, 60, k.side(), drop);
      k.hover('main', 32, 240, 130, heavy);
      k.hover('main', 26, 100, 170, light);
      k.hover('main', 26, 380, 170, light);
    },
  },
  {
    name: 'swoopers and pair',
    rating: 3,
    build(k) {
      k.swoopers('other', 4, k.side(), 230, light);
      k.hover('main', 28, 150, 110, heavy);
      k.hover('main', 28, 330, 110, light);
    },
  },
  // 4
  {
    name: 'diamond',
    rating: 4,
    core: true,
    build(k) {
      k.huddle(240, 140, heavy, DIAMOND, light);
    },
  },
  {
    name: 'four across',
    rating: 4,
    build(k) {
      k.hover('main', 30, 80, 110, heavy);
      k.hover('other', 28, 190, 160, light);
      k.hover('other', 28, 290, 160, light);
      k.hover('main', 30, 400, 110, heavy);
    },
  },
  {
    name: 'passers and heavies',
    rating: 4,
    build(k) {
      const s = k.side();
      k.passers('other', 4, 170, s, drop);
      k.passers('other', 4, 215, flip(s), aim);
      k.hover('main', 32, 150, 95, heavy);
      k.hover('main', 32, 330, 95, heavy);
    },
  },
  // 5
  {
    name: 'two huddles',
    rating: 5,
    core: true,
    build(k) {
      k.huddle(125, 130, light, [[-62, 25], [62, 25]], light);
      k.huddle(355, 130, heavy, [[-62, 25], [62, 25]], light);
    },
  },
  {
    name: 'arc of five',
    rating: 5,
    build(k) {
      k.hover('other', 26, 60, 180, light);
      k.hover('main', 30, 150, 130, heavy);
      k.hover('main', 30, 240, 95, light);
      k.hover('main', 30, 330, 130, heavy);
      k.hover('other', 26, 420, 180, light);
    },
  },
  {
    name: 'huddle and swoopers',
    rating: 5,
    core: true,
    build(k) {
      const s = k.side();
      k.huddle(240, 110, heavy, PAIR, light);
      k.swoopers('other', 3, s, 240, light);
      k.swoopers('other', 3, flip(s), 200, light);
    },
  },
  // 6
  {
    name: 'flanked diamond',
    rating: 6,
    core: true,
    build(k) {
      k.huddle(240, 150, heavy, DIAMOND, light);
      k.hover('main', 30, 70, 110, heavy);
      k.hover('main', 30, 410, 110, heavy);
    },
  },
  {
    name: 'two huddles and passers',
    rating: 6,
    core: true,
    build(k) {
      k.passers('other', 3, 60, k.side(), drop);
      k.huddle(125, 140, heavy, [[-62, 25], [62, 25]], light);
      k.huddle(355, 140, light, [[-62, 25], [62, 25]], light);
    },
  },
  {
    name: 'two rows',
    rating: 6,
    build(k) {
      k.hover('main', 32, 120, 80, heavy);
      k.hover('main', 32, 360, 80, heavy);
      k.hover('other', 28, 70, 175, light);
      k.hover('main', 28, 240, 175, light);
      k.hover('other', 28, 410, 175, light);
      k.passers('other', 3, 125, k.side(), drop);
    },
  },
  // 7
  {
    name: 'diamond and swoopers',
    rating: 7,
    core: true,
    build(k) {
      const s = k.side();
      k.huddle(240, 140, heavy, DIAMOND, light);
      k.hover('main', 30, 70, 110, heavy);
      k.hover('main', 30, 410, 110, heavy);
      k.swoopers('other', 3, s, 260, light);
      k.swoopers('other', 3, flip(s), 220, light);
    },
  },
  {
    name: 'two huddles and a heavy',
    rating: 7,
    core: true,
    build(k) {
      k.hover('main', 34, 240, 75, heavy);
      k.huddle(125, 150, heavy, [[-62, 25], [62, 25]], light);
      k.huddle(355, 150, heavy, [[-62, 25], [62, 25]], light);
      k.passers('other', 4, 220, k.side(), aim);
    },
  },
  {
    name: 'the whole office',
    rating: 7,
    build(k) {
      for (const x of [90, 240, 390]) k.hover('main', 32, x, 80, heavy);
      for (const x of [70, 185, 295, 410]) k.hover('other', 28, x, 170, light);
    },
  },
];

/** Single enemies that join a swarm. They stay near the top, above the swarm, or fly through. */
export const ESCORTS: Group[] = [
  {
    name: 'supervisor',
    rating: 1,
    build(k) {
      k.hover('main', 28, mx(k.side(), 110), 60, light);
    },
  },
  {
    name: 'messengers',
    rating: 1,
    build(k) {
      k.passers('main', 3, 50, k.side(), drop);
    },
  },
  {
    name: 'supervisors',
    rating: 2,
    build(k) {
      k.hover('main', 28, 90, 60, light);
      k.hover('main', 28, 390, 60, light);
    },
  },
  {
    name: 'manager',
    rating: 2,
    build(k) {
      k.hover('main', 34, 240, 60, heavy);
    },
  },
  {
    name: 'couriers',
    rating: 2,
    build(k) {
      k.swoopers('main', 4, k.side(), 230, light);
    },
  },
  {
    name: 'managers',
    rating: 3,
    build(k) {
      k.hover('main', 32, 90, 60, heavy);
      k.hover('main', 32, 390, 60, heavy);
    },
  },
  {
    name: 'meeting',
    rating: 3,
    core: true,
    build(k) {
      k.huddle(240, 55, heavy, PAIR, light);
    },
  },
  {
    name: 'supervisors and messengers',
    rating: 3,
    build(k) {
      k.hover('main', 28, 90, 90, light);
      k.hover('main', 28, 390, 90, light);
      k.passers('other', 4, 45, k.side(), drop);
    },
  },
  {
    name: 'management',
    rating: 4,
    build(k) {
      k.hover('main', 30, 80, 70, heavy);
      k.hover('main', 32, 240, 50, heavy);
      k.hover('main', 30, 400, 70, heavy);
    },
  },
  {
    name: 'meeting and couriers',
    rating: 4,
    core: true,
    build(k) {
      k.huddle(240, 55, heavy, PAIR, light);
      k.swoopers('other', 4, k.side(), 240, light);
    },
  },
];

/** Every squad, all Plain, with one shield and Plain, or with a pair (the first is the main one). */
export const SQUADS: Formation[] = GROUPS.map((g) => ({
  name: g.name,
  kind: 'squad',
  lead: g.name,
  difficulty: g.rating,
  shields: [
    ...(['plain', ...SPECIALS] as const).map((s): ShieldId[] => [s, 'plain']),
    ...(g.uniform ? [] : INSIDE_OUT.map(split)),
  ].filter(([main]) => g.core || !centreOnly(main)),
  spawn: (a, [main, other]) => g.build(new Kit(a, g.rating, [main, other])),
}));

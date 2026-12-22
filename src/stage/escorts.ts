import { W } from '../config';
import {
  beachBall,
  BIG,
  braid,
  darters,
  lasers,
  returningRing,
  shadower,
  splitter,
  sprinkler,
  squareBlock,
  wall,
} from '../enemies/escortPatterns';
import { doubleRing, scatter, stack, surgeRing, sweep } from '../enemies/patterns';
import type { Arena } from './arena';
import { mx, PAIR, type Attack, type Formation } from './squads';

// Each kind of escort always has the same heavy attack, so you learn what each one does.
const supervisor: Attack = (k) => sweep(k.a, { width: 1.9, steps: 7, gap: 8, speed: 2.0, rest: k.every(70), radius: BIG });
const manager: Attack = (k) => doubleRing(k.a, { every: k.every(180), n: 8, speed: 1.6, gap: 20, radius: BIG });
const messenger: Attack = (k) => scatter(k.a, { every: k.every(140), n: 4, spread: 0.75, speed: [1.6, 2.8], radius: BIG });
const courier: Attack = (k) => stack(k.a, { every: k.every(180), n: 2, lanes: 3, spread: 0.8, speed: [1.7, 2.9], radius: BIG });
/** The one in the middle of a meeting; supervisors sit either side. */
const chair: Attack = (k) => surgeRing(k.a, { every: k.every(140), n: 9, speed: 0.6, maxSpeed: 2.8, radius: BIG });

/** An escort of one enemy, near the top in the middle or off to a side, with an attack of its own. */
const single = (name: string, rating: number, attack: (a: Arena, every: number) => ReturnType<Attack>, every: number, off = 0): Formation => ({
  name,
  rating,
  build(k) {
    k.hover('main', 26 + 4 * rating, mx(k.side(), W / 2 + off), 60, (kit) => attack(kit.a, kit.every(every)));
  },
});

/** Single enemies that join a swarm. They stay near the top, above the swarm, or fly through. */
export const ESCORTS: Formation[] = [
  {
    name: 'supervisor',
    rating: 1,
    build(k) {
      k.hover('main', 28, mx(k.side(), 110), 60, supervisor);
    },
  },
  {
    name: 'messengers',
    rating: 1,
    build(k) {
      k.passers('main', 2, 50, k.side(), messenger);
    },
  },
  {
    name: 'supervisors',
    rating: 2,
    build(k) {
      k.hover('main', 28, 90, 60, supervisor);
      k.hover('main', 28, 390, 60, supervisor);
    },
  },
  {
    name: 'manager',
    rating: 2,
    build(k) {
      k.hover('main', 34, 240, 60, manager);
    },
  },
  {
    name: 'couriers',
    rating: 2,
    build(k) {
      k.swoopers('main', 3, k.side(), 230, courier);
    },
  },
  {
    name: 'managers',
    rating: 3,
    build(k) {
      k.hover('main', 32, 90, 60, manager);
      k.hover('main', 32, 390, 60, manager);
    },
  },
  {
    name: 'meeting',
    rating: 3,
    core: true,
    build(k) {
      k.huddle(240, 55, chair, PAIR, supervisor);
    },
  },
  {
    name: 'supervisors and messengers',
    rating: 3,
    build(k) {
      k.hover('main', 28, 90, 90, supervisor);
      k.hover('main', 28, 390, 90, supervisor);
      k.passers('other', 2, 45, k.side(), messenger);
    },
  },
  {
    name: 'management',
    rating: 4,
    build(k) {
      k.hover('main', 30, 80, 70, manager);
      k.hover('main', 32, 240, 50, manager);
      k.hover('main', 30, 400, 70, manager);
    },
  },
  {
    name: 'meeting and couriers',
    rating: 4,
    core: true,
    build(k) {
      k.huddle(240, 55, chair, PAIR, supervisor);
      k.swoopers('other', 2, k.side(), 240, courier);
    },
  },
  // One enemy each, with a special bullet (escortPatterns.ts). The first seven follow the departments' themes.
  single('accountant', 2, squareBlock, 150, 90),
  single('recycler', 2, returningRing, 330),
  single('lawyer', 3, lasers, 110),
  single('mediator', 1, braid, 170, 90),
  single('spokesperson', 2, splitter, 170),
  single('technician', 3, sprinkler, 330),
  single('auditor', 2, shadower, 330, 90),
  single('micromanager', 2, darters, 180, 60),
  single('event organiser', 2, beachBall, 250, 90),
  single('security guard', 3, wall, 280),
];

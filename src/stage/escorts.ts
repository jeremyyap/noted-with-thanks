import { H, W } from '../config';
import { ride } from '../enemies/enemy';
import {
  arcWall,
  beachBall,
  BIG,
  braid,
  hose,
  lasers,
  levelShots,
  returningRing,
  shadower,
  splitter,
  sprinkler,
  spiral,
  squareBlocks,
  turrets,
} from '../enemies/escortPatterns';
import { ringPulse, scatter, stack, surgeRing, sweep } from '../enemies/patterns';
import type { Arena } from './arena';
import { mx, PAIR, type Attack, type Formation } from './squads';

// Each kind of escort always has the same heavy attack, so you learn what each one does.
const supervisor: Attack = (k) => sweep(k.a, { width: 1.9, steps: 7, gap: 8, speed: 2.0, rest: k.every(70), radius: BIG });
const manager: Attack = (k) => ringPulse(k.a, { every: k.every(110), n: 10, speed: 1.7, radius: BIG });
const messenger: Attack = (k) => scatter(k.a, { every: k.every(140), n: 4, spread: 0.75, speed: [1.6, 2.8], radius: BIG });
const courier: Attack = (k) => stack(k.a, { every: k.every(250), n: 2, lanes: 3, spread: 0.8, speed: [1.7, 2.9], radius: BIG, clearance: 150 });
/** The one in the middle of a meeting; supervisors sit either side. */
const chair: Attack = (k) => surgeRing(k.a, { every: k.every(140), n: 9, speed: 0.6, maxSpeed: 2.8, radius: BIG });

/** An escort of one enemy, near the top in the middle unless told otherwise, with an attack of its own. */
const single = (name: string, rating: number, attack: (a: Arena, every: number) => ReturnType<Attack>, every: number, off = 0, y = 60): Formation => ({
  name,
  rating,
  build(k) {
    k.hover('main', 26 + 4 * rating, mx(k.side(), W / 2 + off), y, (kit) => attack(kit.a, kit.every(every)));
  },
});

/**
 * Single enemies that join a swarm. Most stay near the top, above the swarm, or fly through; some reach the middle and
 * bottom of the screen, themselves or with their shots.
 */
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
    rating: 1,
    build(k) {
      k.hover('main', 30, 240, 60, manager);
    },
  },
  {
    name: 'couriers',
    rating: 2,
    build(k) {
      k.swoopers('main', 2, k.side(), 320, courier);
    },
  },
  // Talks in circles.
  single('consultant', 3, spiral, 9),
  {
    name: 'meeting',
    rating: 3,
    build(k) {
      k.huddle(240, 55, chair, PAIR, supervisor);
    },
  },
  // Rides up and down one side, firing across at every floor.
  {
    name: 'lift operator',
    rating: 3,
    build(k) {
      k.spawn('main', 38, ride(mx(k.side(), 60), 80, H - 100, 520), (kit) => levelShots(kit.a, kit.every(20)));
    },
  },
  {
    name: 'management',
    rating: 3,
    build(k) {
      k.hover('main', 30, 80, 70, manager);
      k.hover('main', 32, 240, 250, manager);
      k.hover('main', 30, 400, 70, manager);
    },
  },
  // Two, hosing down the floor from both sides.
  {
    name: 'fire wardens',
    rating: 4,
    build(k) {
      for (const s of [-1, 1]) k.hover('main', 34, mx(s, 45), 190, (kit) => hose(kit.a, kit.every(45)));
    },
  },
  // One enemy each, with a special bullet (escortPatterns.ts). The next seven follow the departments' themes.
  single('accountant', 2, squareBlocks, 160, 90),
  single('recycler', 2, returningRing, 300, 0, H * 0.45),
  single('lawyer', 3, lasers, 110),
  single('mediator', 1, braid, 170, 90),
  single('spokesperson', 2, splitter, 200),
  single('technician', 3, sprinkler, 400),
  single('auditor', 2, shadower, 360, 90),
  single('micromanager', 2, turrets, 200, 60),
  single('event organiser', 2, beachBall, 250, 90),
  single('security guard', 4, arcWall, 235),
];

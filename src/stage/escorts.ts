import { H, W } from '../config';
import { dash, ride } from '../enemies/enemy';
import {
  arrivalRings,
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
import { ringPulse, scatter, stack, sweep } from '../enemies/patterns';
import type { Arena } from './arena';
import { mx, type Attack, type Formation, type Kit } from './squads';

/** The highest an escort stays, clear of the lives and bombs. */
const TOP = 105;

// Each kind of escort always has the same heavy attack, so you learn what each one does.
const supervisor: Attack = (k) => sweep(k.a, { width: 1.9, steps: 7, gap: 8, speed: 2.0, rest: k.every(70), radius: BIG });
const manager: Attack = (k) => ringPulse(k.a, { every: k.every(110), n: 10, speed: 1.7, radius: BIG });
const messenger: Attack = (k) => scatter(k.a, { every: k.every(140), n: 4, spread: 0.75, speed: [1.6, 2.8], radius: BIG });
/** Three couriers take turns to fire. */
const courier = (k: Kit, i: number) => {
  const every = k.every(200);
  return stack(k.a, { every, delay: 70 + Math.round((i * every) / 3), n: 1, lanes: 3, spread: 0.8, speed: [2.2, 2.2], radius: BIG, clearance: 150 });
};
/** An escort of one enemy, near the top in the middle unless told otherwise, with an attack of its own. */
const single = (name: string, rating: number, attack: (a: Arena, every: number) => ReturnType<Attack>, every: number, off = 0, y = TOP): Formation => ({
  name,
  rating,
  build(k) {
    k.hover('main', 26 + 4 * rating, mx(k.side(), W / 2 + off), y, (kit) => attack(kit.a, kit.every(every)));
  },
});

/** Six places a hot desker goes, in turn: anywhere but the bottom, and each a good way from the last. */
function desks(k: Kit): [number, number][] {
  const spots: [number, number][] = [];
  while (spots.length < 6) {
    const spot: [number, number] = [k.a.rng.range(60, W - 60), k.a.rng.range(TOP, H * 0.52)];
    const last = spots[spots.length - 1];
    if (!last || Math.hypot(spot[0] - last[0], spot[1] - last[1]) > 140) spots.push(spot);
  }
  return spots;
}

/**
 * Single enemies that join a swarm. Most stay near the top, above the swarm, or fly through; some reach the middle and
 * bottom of the screen, themselves or with their shots.
 */
const KINDS: Formation[] = [
  {
    name: 'supervisor',
    rating: 1,
    build(k) {
      k.hover('main', 28, mx(k.side(), 110), TOP, supervisor);
    },
  },
  {
    name: 'messengers',
    rating: 1,
    build(k) {
      k.passers('main', 3, TOP - 5, k.side(), messenger);
    },
  },
  {
    name: 'supervisors',
    rating: 2,
    build(k) {
      k.hover('main', 28, 90, TOP, supervisor);
      k.hover('main', 28, 390, TOP, supervisor);
    },
  },
  {
    name: 'manager',
    rating: 1,
    build(k) {
      k.hover('main', 30, 240, TOP, manager);
    },
  },
  {
    name: 'couriers',
    rating: 2,
    build(k) {
      k.swoopers('main', 3, k.side(), 320, courier, 420);
    },
  },
  // Talks in circles.
  single('consultant', 3, spiral, 9),
  // Never at the same desk for long.
  {
    name: 'hot desker',
    rating: 3,
    build(k) {
      k.spawn('main', 38, dash(desks(k), k.every(80)), (kit) => arrivalRings(kit.a, 0));
    },
  },
  // One each side, riding up and down and firing across at every floor.
  {
    name: 'lift operators',
    rating: 3,
    build(k) {
      for (const s of [-1, 1]) k.spawn('main', 28, ride(mx(s, 28), TOP, H - 100, 520), (kit) => levelShots(kit.a, kit.every(38)));
    },
  },
  {
    name: 'management',
    rating: 3,
    build(k) {
      k.hover('main', 30, 80, TOP, manager);
      k.hover('main', 32, 240, 270, manager);
      k.hover('main', 30, 400, TOP, manager);
    },
  },
  // Two, taking turns to hose down the floor from either side.
  {
    name: 'fire wardens',
    rating: 4,
    build(k) {
      for (const s of [-1, 1]) k.hover('main', 34, mx(s, 45), 190, (kit) => hose(kit.a, kit.every(130)));
    },
  },
  // One enemy each, with a special bullet (escortPatterns.ts). The next seven follow the departments' themes.
  single('accountant', 2, squareBlocks, 160, 90),
  single('recycler', 2, returningRing, 300, 0, H * 0.45),
  single('lawyer', 3, lasers, 180),
  single('mediator', 1, braid, 170, 90),
  single('spokesperson', 2, splitter, 200),
  single('technician', 3, sprinkler, 400),
  single('auditor', 2, shadower, 360, 90),
  single('micromanager', 2, turrets, 200, 60),
  single('event organiser', 2, beachBall, 250, 90),
  single('security guard', 4, arcWall, 235),
];

/** Their bullets are the colour of their shields; a swarm's are white. */
export const ESCORTS: Formation[] = KINDS.map((f) => ({ ...f, build: (k) => f.build(k.inShieldColour()) }));

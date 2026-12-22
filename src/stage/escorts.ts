import { H, W } from '../config';
import { bob, dash, hop, oval, roam, shadow, sweepAcross, type Mover } from '../enemies/enemy';
import {
  arrivalRings,
  arcWall,
  beachBalls,
  BIG,
  braid,
  hose,
  lasers,
  levelShots,
  pointer,
  returningRing,
  shadower,
  spills,
  splitter,
  sprinkler,
  spiral,
  squareBlocks,
  suds,
  turrets,
  type EscortAttack,
} from '../enemies/escortPatterns';
import { doubleRing, scatter, stack, sweep } from '../enemies/patterns';
import { mx, type Attack, type Formation, type Kit } from './squads';

/** The highest an escort stays, clear of the lives and bombs. */
const TOP = 105;

// Each kind of escort always has the same heavy attack, so you learn what each one does.
const supervisor: Attack = (k) => sweep(k.a, { width: 1.9, steps: 7, gap: 8, speed: 2.0, rest: k.every(70), radius: BIG, look: 'eye' });
/** Two rings, the second in the gaps of the first. */
const manager: Attack = (k) => doubleRing(k.a, { every: k.every(130), n: 11, speed: 1.7, gap: 22, radius: BIG });
const messenger: Attack = (k) => scatter(k.a, { every: k.every(140), n: 4, spread: 0.75, speed: [1.6, 2.8], radius: BIG, look: 'letter' });
/** Three couriers take turns to fire. */
const courier = (k: Kit, i: number) => {
  const every = k.every(200);
  return stack(k.a, { every, delay: 70 + Math.round((i * every) / 3), n: 1, lanes: 3, spread: 0.8, speed: [2.2, 2.2], radius: BIG, look: 'parcel', clearance: 150 });
};

/** One enemy, moving its own way, with an attack fired every so many ticks. */
const single = (name: string, rating: number, attack: EscortAttack, every: number, move: (k: Kit, side: -1 | 1) => Mover): Formation => ({
  name,
  rating,
  build(k) {
    k.spawn('main', 26 + 4 * rating, move(k, k.side()), (kit) => attack(kit.a, kit.every(every)));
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

/** Where a lawyer goes, in turn: down one side of the screen, and back up the other. */
const courtrooms = (side: -1 | 1): [number, number][] => [
  [mx(-side, 60), TOP],
  [mx(-side, 50), H * 0.42],
  [mx(-side, 60), H * 0.7],
  [mx(side, 60), H * 0.7],
  [mx(side, 50), H * 0.42],
  [mx(side, 60), TOP],
];

/**
 * Single enemies that join a swarm, easiest first (the order ?escort=all shows them in). Each kind has an attack
 * of its own, and they move in several different ways. From rating 3 up most threaten the middle and bottom of the screen, themselves or with
 * their shots; some stay down there, where only some weapons reach.
 */
const KINDS: Formation[] = [
  // ---- 1
  {
    // Paces from side to side, stopping to look round.
    name: 'supervisor',
    rating: 1,
    build(k) {
      const s = k.side();
      k.spawn('main', 28, dash([[mx(s, 100), TOP], [W / 2, TOP + 25], [mx(s, W - 100), TOP], [W / 2, TOP + 25]], 100, 80), supervisor);
    },
  },
  {
    name: 'messengers',
    rating: 1,
    build(k) {
      k.passers('main', 3, TOP - 5, k.side(), messenger);
    },
  },
  // ---- 2
  {
    // Walks round in small circles.
    name: 'manager',
    rating: 2,
    build(k) {
      k.spawn('main', 32, roam(W / 2, TOP + 40, oval(55, 40, 260, -Math.PI / 2)), manager);
    },
  },
  // Talks in circles, and walks in a wide one.
  single('consultant', 2, spiral, 9, (_, s) => roam(W / 2, TOP + 60, oval(120, 60, s * 560, -Math.PI / 2))),
  {
    name: 'couriers',
    rating: 2,
    build(k) {
      k.swoopers('main', 3, k.side(), 320, courier, 420);
    },
  },
  // Goes round the corners of a square, as its shots would.
  single('accountant', 2, squareBlocks, 160, (_, s) => dash([[mx(s, 160), TOP], [mx(s, 320), TOP], [mx(s, 320), TOP + 90], [mx(s, 160), TOP + 90]], 70, 50)),
  // ---- 3
  // Goes back and forth between the two sides.
  single('mediator', 3, braid, 190, () => roam(W / 2, TOP + 30, oval(100, 25, 1100))),
  {
    // Three, for ever reorganising: they turn about the middle, and take turns to point at you.
    name: 'management',
    rating: 3,
    build(k) {
      const s = k.side();
      // Long enough that one laser is over before the next one shows.
      const every = k.every(450);
      const turn = Math.round(every / 3);
      for (let i = 0; i < 3; i++) k.spawn('main', 30, roam(W / 2, TOP + 120, oval(150, 120, s * 900, -Math.PI / 2 + (i / 3) * Math.PI * 2)), (kit) => pointer(kit.a, every, 70 + i * turn));
    },
  },
  {
    // Never at the same desk for long.
    name: 'hot desker',
    rating: 3,
    build(k) {
      k.spawn('main', 38, dash(desks(k), k.every(80)), (kit) => arrivalRings(kit.a, 0));
    },
  },
  {
    // Two, taking turns to hose down the floor from either side, one going up its ladder as the other comes down.
    name: 'fire wardens',
    rating: 3,
    build(k) {
      for (const s of [-1, 1]) k.spawn('main', 32, roam(mx(s, 45), 180, oval(0, 60, 400, (s * Math.PI) / 2)), (kit) => hose(kit.a, kit.every(160)));
    },
  },
  // Steps up to the microphone, and back.
  single('spokesperson', 3, splitter, 230, () => roam(W / 2, TOP, bob(90, 460))),
  // ---- 4
  // Stands guard: the only one that never moves.
  single('security guard', 4, arcWall, 235, () => roam(W / 2, TOP, () => [0, 0])),
  // Goes round a hexagon.
  single('technician', 4, sprinkler, 400, (_, s) =>
    dash([0, 1, 2, 3, 4, 5].map((i) => [W / 2 + s * 80 * Math.sin((i / 3) * Math.PI), TOP + 65 * (1 - Math.cos((i / 3) * Math.PI))]), 45, 45),
  ),
  {
    // One each side at mid-height, going round and round, opposite ways, and firing in turn.
    name: 'recyclers',
    rating: 4,
    build(k) {
      const every = k.every(330);
      for (const s of [-1, 1]) k.spawn('main', 32, roam(mx(s, 110), H * 0.45, oval(40, 40, s * 300, Math.PI / 2)), (kit) => returningRing(kit.a, every, s < 0 ? 70 : 70 + Math.round(every / 2)));
    },
  },
  {
    // One each side, riding up and down and firing across at every floor.
    name: 'lift operators',
    rating: 4,
    build(k) {
      for (const s of [-1, 1]) k.spawn('main', 30, roam(mx(s, 28), TOP, bob(H - 50 - TOP, 560)), (kit) => levelShots(kit.a, kit.every(46)));
    },
  },
  // Pushes the trolley across the middle of the screen and back, spilling as it goes.
  single('tea lady', 4, spills, 78, (_, s) => sweepAcross(s, H * 0.48, 640)),
  // ---- 5
  // Looks over your shoulder wherever you go.
  single('auditor', 5, shadower, 320, (k, s) => shadow(k.a.player, mx(s, 330), TOP, 1.3)),
  // Darts in for a closer look, and out again.
  single('micromanager', 5, turrets, 230, (_, s) => dash([[mx(s, 90), TOP], [W / 2, H * 0.42], [mx(s, W - 90), TOP], [W / 2, H * 0.3]], 75, 45)),
  // Bounces about like its beach balls.
  single('event organiser', 5, beachBalls, 220, () => roam(W / 2, TOP + 80, hop(150, 75, 620, 3))),
  {
    // Argues its case from one side of the screen, then the other.
    name: 'lawyer',
    rating: 5,
    build(k) {
      // It moves on once its lasers are out.
      k.spawn('main', 46, dash(courtrooms(k.side()), 160, 45), (kit) => lasers(kit.a, 0));
    },
  },
  // Sweeps the floor from side to side for good, suds flying.
  single('cleaner', 5, suds, 26, (_, s) => sweepAcross(s, H - 45, 520)),
];

/** Their bullets are the colour of their shields; a swarm's are white. */
export const ESCORTS: Formation[] = KINDS.map((f) => ({ ...f, build: (k) => f.build(k.inShieldColour()) }));

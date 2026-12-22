import { W } from '../config';
import { createEnemy, crossing, enterHover, swoop, type Mover, type Phase } from '../enemies/enemy';
import { spawnFormation, SWARM_SHIELD, swarmAttack } from '../enemies/formations';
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
import { BLITZ_THRESHOLD, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';
import type { Swarm } from './swarms';

/**
 * Groups of single enemies: squads, which make a whole wave, and escorts, which join a
 * swarm. They don't name shields, only roles (see Role); the wave fills them in from the
 * shields it was given. To add one, add it to SQUADS or ESCORTS with a rating.
 */

/**
 * What a formation asks an enemy to wear:
 * - core: the wave's main shield, in the middle of a tight group (the only place for
 *   Synergy, which is no use on its own);
 * - main: the wave's main shield (a stand-in if that is Synergy);
 * - other: Plain, or any shield the wave may use except Synergy.
 */
type Role = 'core' | 'main' | 'other';
type Pattern = NonNullable<Phase['pattern']>;
type Attack = (k: Kit) => Pattern;

/** Chance that an 'other' enemy is Plain. */
const PLAIN_CHANCE = 0.4;
/** Attacks get this much quicker, and shields this much bigger, per difficulty above 2. */
const TEMPO_STEP = 0.06;
const SHIELD_STEP = 0.1;

// ------------------------------------------------------------------ building blocks

/** What a wave is built with: the arena, and the wave's shields and scaling. */
export class Kit {
  constructor(
    readonly a: Arena,
    private readonly difficulty: number,
    private readonly main: ShieldId,
    private readonly shields: readonly ShieldId[],
  ) {}

  /** Ticks between attacks, shorter in harder waves. */
  every(ticks: number): number {
    return Math.round(ticks / (1 + TEMPO_STEP * Math.max(0, this.difficulty - 2)));
  }

  private max(shield: number): number {
    return Math.round(shield * (1 + SHIELD_STEP * Math.max(0, this.difficulty - 2)));
  }

  /** A random special shield other than Synergy (Plain if there is none). */
  private special(): ShieldId {
    const xs = this.shields.filter((s) => s !== 'synergy');
    return xs.length ? xs[this.a.rng.int(0, xs.length - 1)] : 'plain';
  }

  private wear(role: Role): ShieldId {
    if (role === 'core' || (role === 'main' && this.main !== 'synergy')) return this.main;
    return role === 'other' && this.a.rng.next() < PLAIN_CHANCE ? 'plain' : this.special();
  }

  spawn(role: Role, max: number, move: Mover, attack: Attack, leaves = false, radius?: number): void {
    const shield = this.wear(role);
    const m = this.max(max);
    this.a.spawn(
      createEnemy({
        phases: [{ shield, max: m, burstThreshold: blitzThreshold(m), pattern: attack(this) }],
        move,
        leaves,
        radius,
        score: leaves ? 250 : 500,
      }),
    );
  }

  /** A grunt gliding in to about (x, y), nudged a little at random, then swaying. */
  hover(role: Role, max: number, x: number, y: number, attack: Attack): void {
    const jx = x + this.a.rng.range(-18, 18);
    const jy = y + this.a.rng.range(-12, 12);
    this.spawn(role, max, enterHover(jx, jy, 24, 200 + this.a.rng.int(0, 120)), attack);
  }

  /**
   * A tight group round (x, y): a core with guards at the given offsets. They sway
   * together, so the guards stay in reach of a Synergy or Alignment core.
   */
  huddle(x: number, y: number, core: Attack, guards: readonly (readonly [number, number])[], guard: Attack): void {
    const period = 220 + this.a.rng.int(0, 100);
    this.spawn('core', 30, enterHover(x, y, 24, period), core);
    for (const [dx, dy] of guards) this.spawn('other', 24, enterHover(x + dx, y + dy, 24, period), guard);
  }

  /** Passers: `n` small grunts in single file across the screen at height y and back, starting from the left (dir 1) or right. */
  passers(role: Role, n: number, y: number, dir: 1 | -1, attack: Attack, speed = 1.5): void {
    // 50 px apart. The side they come from is opposite to where they head.
    for (let i = 0; i < n; i++) this.spawn(role, 10, crossing(dir > 0 ? -1 : 1, y, speed, (i * 50) / speed), attack, true, 16);
  }

  /** Swoopers: `n` small grunts diving in a curve from one top corner to the other and back, one after another. */
  swoopers(role: Role, n: number, side: -1 | 1, depth: number, attack: Attack): void {
    for (let i = 0; i < n; i++) this.spawn(role, 12, swoop(side, depth, 300, i * 40), attack, true, 16);
  }

  swarm(sw: Swarm): void {
    const max = this.max(SWARM_SHIELD);
    spawnFormation(this.a, sw.shape, {
      shieldFor: (m) => sw.shields[m.group],
      max,
      burstThreshold: blitzThreshold(max),
      pattern: swarmAttack(this.a, sw.shape),
    });
  }

  /** -1 or 1 at random: which way round a lopsided formation goes. */
  side(): -1 | 1 {
    return this.a.rng.next() < 0.5 ? -1 : 1;
  }
}

/** A Blitz shield too small for the usual threshold would die before its first burst, so it bursts at half. */
function blitzThreshold(max: number): number {
  return Math.min(BLITZ_THRESHOLD, Math.ceil(max / 2));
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

export interface Formation {
  name: string;
  rating: number;
  /** Has a 'core' enemy, so it can be built around Synergy. */
  core?: boolean;
  build(k: Kit): void;
}

const PAIR = [[-75, 10], [75, 10]] as const;
const DIAMOND = [[-62, -44], [62, -44], [-62, 44], [62, 44]] as const;

/** Single enemies that make a whole wave. Ratings 1 and 2 are Procurement's. */
export const SQUADS: Formation[] = [
  // 1: two or three enemies, one kind of attack each.
  {
    name: 'aiming pair',
    rating: 1,
    build(k) {
      k.hover('main', 24, 140, 140, aim);
      k.hover('main', 24, 340, 140, aim);
    },
  },
  {
    name: 'aiming trio',
    rating: 1,
    build(k) {
      k.hover('main', 24, 100, 150, aim);
      k.hover('main', 24, 240, 110, aim);
      k.hover('main', 24, 380, 150, aim);
    },
  },
  {
    name: 'burst pair',
    rating: 1,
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
      k.passers('other', 5, 60, k.side(), drop);
      k.huddle(125, 140, heavy, [[-62, 25], [62, 25]], light);
      k.huddle(355, 140, heavy, [[-62, 25], [62, 25]], light);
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

/** Escorts' bullets: over twice as big as a plain swarm bullet (4), and bigger than any other a swarm fires. */
const BIG = 10;

// Each kind of escort always has the same heavy attack, so you learn what each one does.
const supervisor: Attack = (k) => sweep(k.a, { width: 1.9, steps: 7, gap: 8, speed: 2.0, rest: k.every(70), radius: BIG });
const manager: Attack = (k) => doubleRing(k.a, { every: k.every(180), n: 8, speed: 1.6, gap: 20, radius: BIG });
const messenger: Attack = (k) => scatter(k.a, { every: k.every(140), n: 4, spread: 0.75, speed: [1.6, 2.8], radius: BIG });
const courier: Attack = (k) => stack(k.a, { every: k.every(180), n: 2, lanes: 3, spread: 0.8, speed: [1.7, 2.9], radius: BIG });
/** The one in the middle of a meeting; supervisors sit either side. */
const chair: Attack = (k) => surgeRing(k.a, { every: k.every(140), n: 9, speed: 0.6, maxSpeed: 2.8, radius: BIG });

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
];

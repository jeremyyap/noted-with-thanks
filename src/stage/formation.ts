import { W } from '../config';
import { createEnemy, crossing, enterHover, swoop, type Mover, type Phase } from '../enemies/enemy';
import { spawnFormation, SWARM_SHIELD, swarmAttack, type FormationId } from '../enemies/formations';
import { BLITZ_THRESHOLD, type ShieldId } from '../shields/shields';
import type { Arena } from './arena';

/**
 * What a wave can be: one entry of the list the waves are drawn from (see waves.ts). A
 * swarm, a swarm with a certain escort (swarms.ts), or a squad (squads.ts). Nothing is
 * combined at random, so each can be checked for safe space (tests/safeSpace.test.ts).
 */
export interface Formation {
  /** Such as "block + managers". */
  name: string;
  kind: 'swarm' | 'squad';
  /** What it is led by: the swarm's shape, or the squad's name. Waves in a section differ in this. */
  lead: string;
  /** 1-7. */
  difficulty: number;
  /** Every set of shields it may wear, each in the order `spawn` expects. */
  shields: readonly (readonly ShieldId[])[];
  spawn(a: Arena, shields: readonly ShieldId[]): void;
}

export type Special = Exclude<ShieldId, 'plain'>;
/** Inside / outside (or main / other). */
export type Pair = `${Special}/${Special}`;

export const SPECIALS: Special[] = ['leverage', 'resilience', 'granularity', 'synergy', 'alignment', 'blitz', 'disruption'];

/**
 * Synergy protects its neighbours and Alignment repeats what they send back, so both go
 * only in the centre of a group, with others round them.
 */
export const centreOnly = (s: ShieldId) => s === 'synergy' || s === 'alignment';

/** Pairs of shields that play well together, for a formation with an inside and an outside. */
export const INSIDE_OUT: Pair[] = [
  // Synergy guards everyone outside it: break in to the middle first.
  'synergy/leverage',
  'synergy/resilience',
  'synergy/granularity',
  'synergy/blitz',
  'synergy/disruption',
  // Alignment repeats what its neighbours send back. (Not with Granularity: 25 bullets a hit.)
  'alignment/leverage',
  'alignment/disruption',
  'alignment/resilience',
  'alignment/blitz',
  // The dangerous one in the middle, behind something you can shoot more freely.
  'leverage/resilience',
  'leverage/granularity',
  'leverage/disruption',
  'blitz/leverage',
  'blitz/resilience',
  'blitz/granularity',
  'blitz/disruption',
  'granularity/resilience',
  'granularity/disruption',
  'disruption/resilience',
];

export const split = (s: string) => s.split('/') as ShieldId[];

/**
 * What an enemy in a squad or escort wears:
 * - core: the main shield, in the middle of a tight group (the only place for Synergy
 *   and Alignment);
 * - main: the main shield, or the other one if that belongs in the centre;
 * - other: the other shield.
 */
type Role = 'core' | 'main' | 'other';
type Pattern = NonNullable<Phase['pattern']>;
export type Attack = (k: Kit) => Pattern;

/** Attacks get this much quicker, and shields this much bigger, per difficulty above 2. */
const TEMPO_STEP = 0.06;
const SHIELD_STEP = 0.1;

/** What a wave is built with: the arena, and the wave's shields and scaling. */
export class Kit {
  constructor(
    readonly a: Arena,
    private readonly difficulty: number,
    /** What the main enemies wear, and the others. */
    private readonly shields: readonly [ShieldId, ShieldId],
    /** Moves every enemy that hovers or passes this far down (px). */
    private readonly drop = 0,
  ) {}

  /** Ticks between attacks, shorter in harder waves. */
  every(ticks: number): number {
    return Math.round(ticks / (1 + TEMPO_STEP * Math.max(0, this.difficulty - 2)));
  }

  private max(shield: number): number {
    return Math.round(shield * (1 + SHIELD_STEP * Math.max(0, this.difficulty - 2)));
  }

  private wear(role: Role): ShieldId {
    const [main, other] = this.shields;
    return role === 'other' || (role === 'main' && centreOnly(main)) ? other : main;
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
    const jy = y + this.drop + this.a.rng.range(-12, 12);
    this.spawn(role, max, enterHover(jx, jy, 24, 200 + this.a.rng.int(0, 120)), attack);
  }

  /**
   * A tight group round (x, y): a core with guards at the given offsets. They sway
   * together, so the guards stay in reach of a Synergy or Alignment core.
   */
  huddle(x: number, y: number, core: Attack, guards: readonly (readonly [number, number])[], guard: Attack): void {
    const period = 220 + this.a.rng.int(0, 100);
    this.spawn('core', 30, enterHover(x, y + this.drop, 24, period), core);
    for (const [dx, dy] of guards) this.spawn('other', 24, enterHover(x + dx, y + this.drop + dy, 24, period), guard);
  }

  /** Passers: `n` small grunts in single file across the screen at height y, from the left (dir 1) or right. */
  passers(role: Role, n: number, y: number, dir: 1 | -1, attack: Attack, speed = 1.5): void {
    for (let i = 0; i < n; i++) {
      // Each starts further out, so they arrive one after another.
      const x0 = dir > 0 ? -40 - i * 50 : W + 40 + i * 50;
      this.spawn(role, 10, crossing(x0, y + this.drop, dir * speed, 0), attack, true, 16);
    }
  }

  /** Swoopers: `n` small grunts diving in a curve from one top corner to the other, one after another. */
  swoopers(role: Role, n: number, side: -1 | 1, depth: number, attack: Attack): void {
    for (let i = 0; i < n; i++) this.spawn(role, 12, swoop(side, depth, 300, i * 40), attack, true, 16);
  }

  /** A swarm, with a shield for each of its groups, inside first. */
  swarm(shape: FormationId, shields: readonly ShieldId[]): void {
    const max = this.max(SWARM_SHIELD);
    spawnFormation(this.a, shape, {
      shieldFor: (m) => shields[m.group],
      max,
      burstThreshold: blitzThreshold(max),
      pattern: swarmAttack(this.a, shape),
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

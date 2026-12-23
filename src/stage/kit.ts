import { W } from '../config';
import { createEnemy, crossing, swoop, type Enemy, type Mover, type Phase } from '../enemies/enemy';
import { WEAPON_PATTERNS } from '../enemies/weaponPatterns';
import { spawnFormation, SWARM_SHIELD, swarmAttack } from '../enemies/formations';
import { inShieldColour } from '../enemies/squadPatterns';
import { Script } from '../core/script';
import { blitzThreshold, type ShieldId } from '../shields/shields';
import type { WeaponId } from '../weapons/weapons';
import type { Arena } from './arena';
import type { Swarm } from './swarms';

type Pattern = NonNullable<Phase['pattern']>;
export type Attack = (k: Kit) => Pattern;

/** Attacks get this much quicker, and shields this much bigger, per difficulty above 2. */
const TEMPO_STEP = 0.06;
const SHIELD_STEP = 0.1;

/** What a wave is built with: the arena, the main shield (all a squad wears) and the wave's scaling. */
export class Kit {
  constructor(
    readonly a: Arena,
    private readonly difficulty: number,
    private readonly main: ShieldId,
    private readonly shieldColour = false,
    /** Every enemy it has spawned, except swarms. */
    readonly spawned: Enemy[] = [],
  ) {}

  /** The same, for enemies whose bullets are the colour of their shield. */
  inShieldColour(): Kit {
    return new Kit(this.a, this.difficulty, this.main, true, this.spawned);
  }

  /** Ticks between attacks, shorter in harder waves. */
  every(ticks: number): number {
    return Math.round(ticks / (1 + TEMPO_STEP * Math.max(0, this.difficulty - 2)));
  }

  private max(shield: number): number {
    return Math.round(shield * (1 + SHIELD_STEP * Math.max(0, this.difficulty - 2)));
  }

  spawn(max: number, move: Mover, attack: Attack, leaves = false, radius?: number): void {
    const m = this.max(max);
    const pattern = attack(this);
    const e = createEnemy({
      phases: [{ shield: this.main, max: m, burstThreshold: blitzThreshold(m), pattern: this.shieldColour ? inShieldColour(this.a, pattern) : pattern }],
      move,
      leaves,
      radius,
      score: leaves ? 250 : 500,
    });
    this.spawned.push(e);
    this.a.spawn(e);
  }

  /** Gives the enemies spawned so far a weapon's attack on top of their own. They take turns, so it comes as often however many they are. */
  arm(weapon: WeaponId): void {
    const { attack, every } = WEAPON_PATTERNS[weapon];
    const turn = this.every(every);
    this.spawned.forEach((e, i) => {
      if (e.script) e.script.beside = new Script(attack(this.a, turn * this.spawned.length, 60 + i * turn)(e));
    });
  }

  /** Passers: `n` small grunts in single file across the screen at height y and back, starting from the left (dir 1) or right. */
  passers(n: number, y: number, dir: 1 | -1, attack: Attack, speed = 1.5): void {
    // 50 px apart. The side they come from is opposite to where they head.
    for (let i = 0; i < n; i++) this.spawn(10, crossing(dir > 0 ? -1 : 1, y, speed, (i * 50) / speed), attack, true, 16);
  }

  /** Swoopers: `n` small grunts diving in a curve from one top corner to the other and back, one after another. `i` counts them. */
  swoopers(n: number, side: -1 | 1, depth: number, attack: (k: Kit, i: number) => Pattern, ticks = 300): void {
    for (let i = 0; i < n; i++) this.spawn(12, swoop(side, depth, ticks, (i * ticks) / 7.5), (k) => attack(k, i), true, 16);
  }

  swarm(sw: Swarm): void {
    const max = this.max(SWARM_SHIELD);
    spawnFormation(this.a, sw.shape, {
      shieldFor: (m) => sw.shields[m.group],
      max,
      burstThreshold: blitzThreshold(max),
      pattern: (m) => swarmAttack(this.a, sw.shape, m),
    });
  }

  /** -1 or 1 at random: which way round a lopsided formation goes. */
  side(): -1 | 1 {
    return this.a.rng.next() < 0.5 ? -1 : 1;
  }
}

/** x, or its mirror image when s is -1. */
export const mx = (s: number, x: number) => (s > 0 ? x : W - x);

/** A squad: a small group of enemies, or one on its own, that joins a swarm or makes a wave without one (see squads.ts). */
export interface Formation {
  name: string;
  rating: number;
  build(k: Kit): void;
}

import type { Bullet } from '../bullets/bullet';
import { W } from '../config';
import { Script, type ScriptGen } from '../core/script';
import { BLITZ_THRESHOLD, makeShield, type Shield, type ShieldId } from '../shields/shields';

export type Mover = (e: Enemy) => void;

/** One stage of an enemy. Grunts have one; the boss switches shield type per phase. */
export interface Phase {
  shield: ShieldId;
  max: number;
  /** Blitz shields: damage to set off a burst (default BLITZ_THRESHOLD). */
  burstThreshold?: number;
  pattern?: (e: Enemy) => ScriptGen;
}

export interface Enemy {
  id: number;
  kind: 'grunt' | 'boss';
  alive: boolean;
  x: number;
  y: number;
  /** Ticks since spawn. */
  t: number;
  shield: Shield;
  phases: Phase[];
  phase: number;
  move: Mover;
  script: Script | null;
  score: number;
  /** Ticks of hit flash left, for the view. */
  flash: number;
  /** Removed without score when it flies off screen. */
  leaves: boolean;
  /** Flying away after its wave timed out. */
  retreating: boolean;
  /** Ticks the player's laser has been on it without a break. */
  beamTicks: number;
  /** Echo lances still growing from this enemy's shield while the laser stays on it. */
  lances: Bullet[];
  /** Takes no damage (protected by a Synergy shield nearby); hits are still reflected. */
  immune: boolean;
}

export interface EnemyOptions {
  kind?: 'grunt' | 'boss';
  phases: Phase[];
  radius?: number;
  move: Mover;
  score?: number;
  leaves?: boolean;
}

let nextId = 1;

/** An enemy's whole shield: every phase's maximum. */
export function totalShield(e: Enemy): number {
  return e.phases.reduce((t, p) => t + p.max, 0);
}

export function createEnemy(o: EnemyOptions): Enemy {
  const first = o.phases[0];
  const e: Enemy = {
    id: nextId++,
    kind: o.kind ?? 'grunt',
    alive: true,
    x: -100,
    y: -100,
    t: 0,
    shield: makeShield(first.shield, first.max, o.radius ?? 22, first.burstThreshold),
    phases: o.phases,
    phase: 0,
    move: o.move,
    script: null,
    score: o.score ?? 500,
    flash: 0,
    leaves: o.leaves ?? false,
    retreating: false,
    beamTicks: 0,
    lances: [],
    immune: false,
  };
  e.move(e);
  if (first.pattern) e.script = new Script(first.pattern(e));
  return e;
}

/**
 * Called when the shield reaches 0. Moves to the next phase if there is one
 * (refilled, locked briefly so the change is readable) and returns true;
 * returns false when the enemy is destroyed.
 */
/** Enemies within this distance of a living Synergy enemy are immune to damage. */
export const SYNERGY_RANGE = 110;

/**
 * Marks which enemies a Synergy shield is protecting: any living non-Synergy enemy within
 * SYNERGY_RANGE of a living Synergy enemy. Synergy never protects Synergy, so a group of them can
 * always be broken one by one.
 */
export function updateImmunity(enemies: readonly Enemy[]): void {
  for (const e of enemies) {
    e.immune = false;
    if (!e.alive || e.shield.type === 'synergy') continue;
    for (const l of enemies) {
      if (l.alive && l.shield.type === 'synergy' && Math.hypot(l.x - e.x, l.y - e.y) <= SYNERGY_RANGE) {
        e.immune = true;
        break;
      }
    }
  }
}

export function advancePhase(e: Enemy, lockTicks = 75): boolean {
  if (e.phase + 1 >= e.phases.length) return false;
  e.phase++;
  const p = e.phases[e.phase];
  const s = e.shield;
  s.type = p.shield;
  s.max = p.max;
  s.value = p.max;
  s.charge = 0;
  s.burstThreshold = p.burstThreshold ?? BLITZ_THRESHOLD;
  s.bursts.length = 0;
  s.locked = lockTicks;
  e.script = p.pattern ? new Script(p.pattern(e)) : null;
  return true;
}

const ease = (t: number) => 1 - (1 - t) * (1 - t);

/** Glide in from above to (x, y), then sway side to side. */
export function enterHover(x: number, y: number, swayAmp = 0, swayPeriod = 240, enterTicks = 60): Mover {
  return (e) => {
    if (e.t < enterTicks) {
      const k = ease(e.t / enterTicks);
      e.x = x;
      e.y = -40 + (y + 40) * k;
      return;
    }
    const t = e.t - enterTicks;
    e.x = x + swayAmp * Math.sin((t / swayPeriod) * Math.PI * 2);
    e.y = y;
  };
}

/** Leave upward from wherever the enemy is now (used when a wave runs out of time). */
export function retreat(e: Enemy): void {
  const x0 = e.x;
  const y0 = e.y;
  const t0 = e.t;
  e.leaves = true;
  e.retreating = true;
  e.script = null;
  e.move = (en) => {
    const t = en.t - t0;
    en.x = x0;
    en.y = y0 - 0.04 * t * t;
  };
}

/** Fly a straight line at constant velocity (used for passing waves). */
export function crossing(x0: number, y0: number, vx: number, vy: number): Mover {
  return (e) => {
    e.x = x0 + vx * e.t;
    e.y = y0 + vy * e.t;
  };
}

/**
 * Swoop: wait `wait` ticks just off a top corner (side -1 = the left), then dive in a
 * curve `depth` px down and back up across the screen, and out past the other side,
 * taking `ticks`. Give it `leaves` so the game removes it once it's gone.
 */
export function swoop(side: -1 | 1, depth: number, ticks: number, wait = 0): Mover {
  const start = side < 0 ? -40 : W + 40;
  const end = side < 0 ? W + 80 : -80;
  return (e) => {
    const k = Math.max(0, e.t - wait) / ticks;
    e.x = start + (end - start) * k;
    e.y = -40 + (depth + 40) * Math.sin(Math.PI * Math.min(1, k));
  };
}

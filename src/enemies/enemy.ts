import type { Bullet } from '../bullets/bullet';
import { W } from '../config';
import { Script, type ScriptGen } from '../core/script';
import { WHITE } from '../bullets/shots';
import { BLITZ_THRESHOLD, blitzThreshold, heal, makeShield, RESILIENCE, shieldSize, type Regen, type Shield, type ShieldId } from '../shields/shields';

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
  /** Ticks since spawn, counted at its own pace. */
  t: number;
  /** How many times as fast as usual it moves and fires. */
  pace: number;
  shield: Shield;
  phases: Phase[];
  phase: number;
  move: Mover;
  /** Where it will be this many ticks from now, by its own pace, once it is on its path: only bosses know. Others say where they are. */
  ahead: (ticks: number) => readonly [number, number];
  /** Where its attack has sent it, for paths that go by that: from here to there (x), setting off when its `t` was `at`. */
  sent: { from: number; to: number; at: number } | null;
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
  /** Protected by a Synergy shield nearby: takes only SYNERGY_DAMAGE of each hit. */
  tethered: boolean;
  /** The Resilience enemy nearby that is healing it right now, if any. */
  healer: Enemy | null;
}

export interface EnemyOptions {
  kind?: 'grunt' | 'boss';
  phases: Phase[];
  radius?: number;
  /** How its Resilience shields regenerate, if not as usual. */
  regen?: Regen;
  move: Mover;
  score?: number;
  leaves?: boolean;
}

let nextId = 1;

/** An enemy's whole shield: every phase's maximum. */
export function totalShield(e: Enemy): number {
  return e.phases.reduce((t, p) => t + p.max, 0);
}

/**
 * How big a wave's shields are next to the others in it, by type: smaller where the shield
 * takes longer to drain than its size says. Resilience heals, itself and
 * the enemies around it, and Synergy keeps damage off those around it.
 */
export const WAVE_SHARE: Partial<Record<ShieldId, number>> = { resilience: 0.85, synergy: 0.85 };

/**
 * Resizes the shields of a wave that hasn't started yet, all by the same factor, so that
 * together they come to about `total` (rounding, and Blitz's whole bursts, move it a little).
 * WAVE_SHARE then comes off, so a wave with those shields has less than `total`.
 */
export function fitShields(enemies: readonly Enemy[], total: number): void {
  const scale = total / enemies.reduce((t, e) => t + totalShield(e), 0);
  for (const e of enemies) {
    for (const p of e.phases) {
      const max = Math.max(1, Math.round(p.max * scale * (WAVE_SHARE[p.shield] ?? 1)));
      p.burstThreshold = blitzThreshold(max);
      p.max = shieldSize(p.shield, max, p.burstThreshold);
    }
    const first = e.phases[0];
    e.shield.max = e.shield.value = first.max;
    e.shield.burstThreshold = first.burstThreshold!;
  }
}

/** Gives an enemy that hasn't appeared yet this shield wherever it has a Plain one. */
export function replacePlain(e: Enemy, shield: ShieldId): void {
  for (const p of e.phases) {
    if (p.shield !== 'plain') continue;
    p.shield = shield;
    p.max = shieldSize(shield, p.max, p.burstThreshold);
  }
  const first = e.phases[0];
  e.shield.type = first.shield;
  e.shield.max = e.shield.value = first.max;
}

export function createEnemy(o: EnemyOptions): Enemy {
  const phases = o.phases.map((p) => ({ ...p, max: shieldSize(p.shield, p.max, p.burstThreshold) }));
  const first = phases[0];
  const e: Enemy = {
    id: nextId++,
    kind: o.kind ?? 'grunt',
    alive: true,
    x: -100,
    y: -100,
    t: 0,
    pace: 1,
    shield: makeShield(first.shield, first.max, o.radius ?? 22, first.burstThreshold, o.regen),
    phases,
    phase: 0,
    move: o.move,
    ahead: () => [e.x, e.y],
    sent: null,
    script: null,
    score: o.score ?? 500,
    flash: 0,
    leaves: o.leaves ?? false,
    retreating: false,
    beamTicks: 0,
    lances: [],
    tethered: false,
    healer: null,
  };
  // A boss fires in so many colours that its shield's would be lost among them.
  if (e.kind === 'boss') e.shield.echoColor = WHITE;
  e.move(e);
  if (first.pattern) e.script = new Script(first.pattern(e));
  return e;
}

/** A living Synergy enemy protects enemies within this distance. */
export const SYNERGY_RANGE = 110;
/** The share of each hit's damage that a protected enemy takes. */
export const SYNERGY_DAMAGE = 0.25;

/**
 * Marks which enemies a Synergy shield is protecting: any living non-Synergy enemy within
 * SYNERGY_RANGE of a living Synergy enemy. Synergy never protects Synergy, so a group of them can
 * always be broken one by one, and being near two protects no better than one.
 */
export function updateTethers(enemies: readonly Enemy[]): void {
  for (const e of enemies) {
    e.tethered = false;
    if (!e.alive || e.shield.type === 'synergy') continue;
    for (const l of enemies) {
      if (l.alive && l.shield.type === 'synergy' && Math.hypot(l.x - e.x, l.y - e.y) <= SYNERGY_RANGE) {
        e.tethered = true;
        break;
      }
    }
  }
}

/** A living Resilience enemy heals enemies within this distance. */
export const HEALING_RANGE = 110;

/**
 * One tick of the healing that Resilience enemies give the enemies within HEALING_RANGE of them.
 * Being near two heals no faster than one. Resilience enemies are left to heal themselves, which
 * is faster, and bosses heal nobody else.
 */
export function healNearby(enemies: readonly Enemy[]): void {
  const { delay, nearby } = RESILIENCE.regen!;
  const healers = enemies.filter((e) => e.alive && e.kind !== 'boss' && e.shield.type === 'resilience');
  for (const e of enemies) {
    e.healer = null;
    if (!e.alive || e.shield.type === 'resilience') continue;
    const healer = healers.find((h) => Math.hypot(h.x - e.x, h.y - e.y) <= HEALING_RANGE);
    if (healer && heal(e.shield, delay, nearby)) e.healer = healer;
  }
}

/** How long a boss can't be hurt at the start of each shield bar (5 seconds): its attacks take a while to get going. */
export const INVULNERABLE_TICKS = 300;

/**
 * Called when the shield reaches 0. Moves to the next phase if there is one
 * (refilled, and locked for `lockTicks`) and returns true;
 * returns false when the enemy is destroyed.
 */
export function advancePhase(e: Enemy, lockTicks = INVULNERABLE_TICKS): boolean {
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

export const ease = (t: number) => 1 - (1 - t) * (1 - t);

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

/** How far from its place an enemy is, `t` ticks after it got there. Bosses' can go by the boss itself too, once it is there. */
export type Path = (t: number, e?: Enemy) => readonly [number, number];

/** Come in from above to the start of a path round (x, y), then follow it. */
export function roam(x: number, y: number, path: Path, enterTicks = 60): Mover {
  const [dx, dy] = path(0);
  const enter = enterHover(x + dx, y + dy, 0, 1, enterTicks);
  return (e) => {
    enter(e);
    if (e.t <= enterTicks) return;
    const [px, py] = path(e.t - enterTicks);
    e.x = x + px;
    e.y = y + py;
  };
}

const turn = (t: number, period: number) => (t / period) * Math.PI * 2;

/** Round an oval, rx by ry px. `at` is where it starts (radians); a negative period goes the other way. */
export const oval = (rx: number, ry: number, period: number, at = 0): Path => (t) => [rx * Math.cos(at + turn(t, period)), ry * Math.sin(at + turn(t, period))];

/** Down `depth` px and back up, over and over. */
export const bob = (depth: number, period: number): Path => (t) => [0, (depth * (1 - Math.cos(turn(t, period)))) / 2];

/** From side to side, `width` px either way, in `hops` hops each way. */
export const hop = (width: number, height: number, period: number, hops: number): Path => (t) => [
  width * Math.sin(turn(t, period)),
  -height * Math.abs(Math.sin(hops * turn(t, period))),
];

/** Slide in from the side it is on (-1 = the left) at height y, then sweep right across and back, taking `period` ticks. */
export function sweepAcross(side: -1 | 1, y: number, period: number): Mover {
  return (e) => {
    e.x = W / 2 + side * (W / 2 + 40) * Math.cos(turn(e.t, period));
    if (e.t > period / 4) e.x = W / 2 + side * (W / 2 - 30) * Math.cos(turn(e.t, period));
    e.y = y;
  };
}

/** Come in above (x, y), then keep level with whoever `target` is, `speed` px a tick at most. */
export function shadow(target: { x: number }, x: number, y: number, speed: number, enterTicks = 60): Mover {
  const enter = enterHover(x, y, 0, 1, enterTicks);
  return (e) => {
    if (e.t <= enterTicks) enter(e);
    else e.x += Math.max(-speed * e.pace, Math.min(speed * e.pace, target.x - e.x));
  };
}

/** Come in above the first spot, then dash from each to the next in `ticks`, waiting `rest` ticks at every one, over and over. */
export function dash(spots: readonly (readonly [number, number])[], rest: number, ticks = 35, enterTicks = 60): Mover {
  const enter = enterHover(spots[0][0], spots[0][1], 0, 1, enterTicks);
  return (e) => {
    enter(e);
    const t = e.t - enterTicks - rest;
    if (t < 0) return;
    const n = Math.floor(t / (ticks + rest));
    const [x, y] = spots[n % spots.length];
    const [tx, ty] = spots[(n + 1) % spots.length];
    const k = ease(Math.min(1, (t % (ticks + rest)) / ticks));
    e.x = x + (tx - x) * k;
    e.y = y + (ty - y) * k;
  };
}

/**
 * A boss's movement: it comes in from above to the start of its first shield bar's path, then
 * follows that. When a bar with another path comes up, it glides from wherever it is to the
 * start of it. Paths are places on the screen here. Bars that share one carry on along it.
 */
export function byPhase(paths: readonly Path[], enterTicks = 120, glideTicks = 75): Mover {
  let path = paths[0];
  let from = [path(0)[0], -40];
  let since = 0;
  let ticks = enterTicks;
  let now = 0;
  const ahead = (n: number) => path(Math.max(0, now + n - ticks));
  return (e) => {
    const next = paths[e.phase];
    if (next !== path) {
      path = next;
      from = [e.x, e.y];
      since = e.t;
      ticks = glideTicks;
      e.sent = null;
    }
    const t = (now = e.t - since);
    e.ahead = ahead;
    const k = ease(Math.min(1, t / ticks));
    const [x, y] = path(Math.max(0, t - ticks), e);
    e.x = from[0] + (x - from[0]) * k;
    e.y = from[1] + (y - from[1]) * k;
  };
}

/** Whether a ship at (x, y) with a hitbox of this radius is touching the enemy's shield. One that is flying away does no harm. */
export function touches(e: Enemy, x: number, y: number, radius: number): boolean {
  return e.alive && !e.retreating && Math.hypot(e.x - x, e.y - y) < e.shield.radius + radius;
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

/**
 * How many times an enemy that flies through crosses the screen before it leaves: one
 * pass gives little time to shoot it. It turns round just out of sight.
 */
const PASSES = 3;
/** How far outside the side edges it turns (the game removes it beyond 60). */
const TURN = 40;

/** Where it is along its passes: x, which pass (from 0), and how far through that pass (0-1). */
function passing(e: Enemy, side: -1 | 1, ticks: number, wait: number): { x: number; pass: number; k: number } {
  const t = Math.max(0, e.t - wait);
  // One that flies faster crosses more often, so that it isn't gone sooner.
  const pass = Math.min(Math.ceil(PASSES * e.pace) - 1, Math.floor(t / ticks));
  // On the last pass this runs past 1, and off the screen for good.
  const k = t / ticks - pass;
  const from = pass % 2 === 0 ? side : -side;
  return { x: W / 2 + from * (W / 2 + TURN) * (1 - 2 * k), pass, k };
}

/** Distance between the lanes an enemy crosses in, so a file doesn't fly through itself. */
const LANE = 40;

/**
 * Crossing: wait `wait` ticks out of sight, then fly across the screen and back, from
 * the side given (-1 = the left), at `speed` px a tick. It flies out at height y and
 * back a lane lower. Give it `leaves` so the game removes it once it's gone.
 */
export function crossing(side: -1 | 1, y: number, speed: number, wait = 0): Mover {
  return (e) => {
    const { x, pass } = passing(e, side, (W + 2 * TURN) / speed, wait);
    e.x = x;
    e.y = y + (pass % 2) * LANE;
  };
}

/**
 * Swoop: wait `wait` ticks just off a top corner (side -1 = the left), then dive in a
 * curve `depth` px down and back up across the screen, taking `ticks`, and the same
 * way back. Give it `leaves` so the game removes it once it's gone.
 */
export function swoop(side: -1 | 1, depth: number, ticks: number, wait = 0): Mover {
  return (e) => {
    const { x, k } = passing(e, side, ticks, wait);
    e.x = x;
    e.y = -40 + (depth + 40) * Math.sin(Math.PI * Math.min(1, k));
  };
}

import { W } from '../config';
import type { ScriptGen } from '../core/script';
import type { ShieldId } from '../shields/shields';
import type { Arena } from '../stage/arena';
import { createEnemy, type Enemy, type Mover } from './enemy';
import { SWARM_FIRE, swarmFire } from './patterns';

/**
 * Swarm formations: many small, low-shield enemies, packed so wide shots hit
 * several at once. Each formation is a list of members, each with its own mover
 * (a pure function of the enemy's age, so the shapes are easy to test).
 */
export type FormationId = 'v' | 'conga' | 'block' | 'cloud' | 'pincer';
export const FORMATION_IDS: FormationId[] = ['v', 'conga', 'block', 'cloud', 'pincer'];
export const FORMATION_NAMES: Record<FormationId, string> = {
  v: 'V',
  conga: 'conga line',
  block: 'block',
  cloud: 'cloud',
  pincer: 'pincer',
};

/** Shield of one swarm enemy: two close-range Broadcast volleys, or 9 Ping shots. */
export const SWARM_SHIELD = 8;

/**
 * How each formation shoots: V, cloud and pincer aim at you; the block and conga
 * drop shots straight down as they pass over.
 */
export const FORMATION_AIMED: Record<FormationId, boolean> = {
  v: true,
  conga: false,
  block: false,
  cloud: true,
  pincer: true,
};

/** A formation's own attack (see swarmFire): a steady trickle of small shots. */
export function swarmAttack(a: Arena, id: FormationId): (e: Enemy) => ScriptGen {
  return swarmFire(a, { aimed: FORMATION_AIMED[id], ...SWARM_FIRE });
}
/** Shield radius of a swarm enemy (the small envelope). */
export const SWARM_RADIUS = 14;

export interface Member {
  move: Mover;
  /** Leaves the screen on its own (the game removes it once it's gone). */
  leaves: boolean;
  /** In the middle of the formation: where a Synergy enemy goes. */
  core: boolean;
}

const ease = (t: number) => 1 - (1 - t) * (1 - t);
const TAU = Math.PI * 2;

/** The members of a formation, in a fixed order. */
export function formation(id: FormationId): Member[] {
  switch (id) {
    case 'v':
      return vee();
    case 'conga':
      return conga();
    case 'block':
      return block();
    case 'cloud':
      return cloud();
    case 'pincer':
      return pincer();
  }
}

/** V: a wedge of 9 that flies in from the top and hovers, swaying. Apex at the bottom. */
function vee(): Member[] {
  const apexY = 200;
  const members: Member[] = [];
  const offsets: [number, number][] = [[0, 0]];
  for (let k = 1; k <= 4; k++) offsets.push([-k * 30, -k * 26], [k * 30, -k * 26]);
  for (const [dx, dy] of offsets) {
    members.push({
      leaves: false,
      core: dx === 0,
      move: (e) => {
        const enter = ease(Math.min(1, e.t / 90));
        const sway = e.t > 90 ? 40 * Math.sin(((e.t - 90) / 360) * TAU) : 0;
        e.x = W / 2 + dx + sway;
        e.y = -160 + (apexY + 160) * enter + dy;
      },
    });
  }
  return members;
}

/** Ticks between conga members along the path. */
const CONGA_LAG = 15;
/** Radians of the figure-eight per tick (about 2 px a tick). */
const CONGA_SPEED = 0.012;

/**
 * Conga line: 12 in single file, looping a figure-eight across the top half. Each
 * member follows the same path, CONGA_LAG ticks behind the one in front. Before its
 * turn it comes straight down from above the screen into the loop.
 */
function conga(): Member[] {
  const members: Member[] = [];
  for (let i = 0; i < 12; i++) {
    members.push({
      leaves: false,
      core: i === 5 || i === 6,
      move: (e) => {
        // The leader starts 90 ticks out, above the screen.
        const u = CONGA_SPEED * (e.t - 90 - i * CONGA_LAG);
        if (u < 0) {
          e.x = W / 2;
          e.y = 160 + u * 180;
          return;
        }
        e.x = W / 2 + 170 * Math.sin(u);
        e.y = 160 + 70 * Math.sin(2 * u);
      },
    });
  }
  return members;
}

/** Block drift, px a tick. */
const BLOCK_DRIFT = 0.22;

/** Block: a tight 4 × 4 grid that drifts slowly down the screen and off the bottom. */
function block(): Member[] {
  const members: Member[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      members.push({
        leaves: true,
        core: (row === 1 || row === 2) && (col === 1 || col === 2),
        move: (e) => {
          e.x = W / 2 + (col - 1.5) * 32 + 30 * Math.sin((e.t / 400) * TAU);
          // A quick entry (the whole grid on screen within 1.5 s), then the slow drift.
          e.y = -40 - (3 - row) * 32 + BLOCK_DRIFT * e.t + Math.min(e.t, 90) * 2.2;
        },
      });
    }
  }
  return members;
}

/**
 * Cloud: three rings (3, 4 and 5 members) round a slowly wandering centre, each ring
 * turning at its own speed and direction. The rings are 36 px apart, so members of
 * different rings never touch.
 */
function cloud(): Member[] {
  const rings = [
    { n: 3, r: 36, spin: 0.012 },
    { n: 4, r: 72, spin: -0.008 },
    { n: 5, r: 108, spin: 0.006 },
  ];
  const members: Member[] = [];
  rings.forEach(({ n, r, spin }, ring) => {
    for (let k = 0; k < n; k++) {
      const phase = (k / n) * TAU + ring;
      members.push({
        leaves: false,
        core: ring === 0,
        move: (e) => {
          const enter = ease(Math.min(1, e.t / 120));
          const cx = W / 2 + (e.t > 120 ? 60 * Math.sin(((e.t - 120) / 500) * TAU) : 0);
          const cy = -160 + (190 + 160) * enter;
          const a = phase + spin * e.t;
          e.x = cx + Math.cos(a) * r;
          e.y = cy + Math.sin(a) * r;
        },
      });
    }
  });
  return members;
}

/**
 * Pincer: two columns of 5 slide in from the left and right edges, in the upper half
 * of the screen, and hold there, bobbing. Any weapon can reach them from below. (They
 * used to hold low beside the player, out of reach of shots that only go up: too hard
 * for a first level without Chaser, Broadcast or Spam.)
 */
/** Where the pincer's columns start (their top member); they run 136 px down from here. */
const PINCER_TOP = 150;

function pincer(): Member[] {
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const hold = side < 0 ? 60 : W - 60;
      const start = side < 0 ? -40 : W + 40;
      members.push({
        leaves: false,
        core: j === 2,
        move: (e) => {
          const t = Math.max(0, e.t - j * 8);
          const k = ease(Math.min(1, t / 100));
          e.x = start + (hold - start) * k;
          e.y = PINCER_TOP + j * 34 + 12 * Math.sin((e.t / 240) * TAU + side);
        },
      });
    }
  }
  return members;
}

export interface SwarmOptions {
  /** Which shield each member wears (by member, and its index in the formation). */
  shieldFor: (m: Member, i: number) => ShieldId;
  max?: number;
  radius?: number;
  burstThreshold?: number;
  score?: number;
  /** Each member's attack, if any (light: single drops or one small aimed shot). */
  pattern?: (e: Enemy) => ScriptGen;
}

/** Spawns a whole formation and returns its enemies. */
export function spawnFormation(a: Arena, id: FormationId, o: SwarmOptions): Enemy[] {
  return formation(id).map((m, i) =>
    a.spawn(
      createEnemy({
        phases: [
          { shield: o.shieldFor(m, i), max: o.max ?? SWARM_SHIELD, burstThreshold: o.burstThreshold, pattern: o.pattern },
        ],
        radius: o.radius ?? SWARM_RADIUS,
        move: m.move,
        score: o.score ?? 50,
        leaves: m.leaves,
      }),
    ),
  );
}

import { H, W } from '../config';
import type { ScriptGen } from '../core/script';
import type { ShieldId } from '../shields/shields';
import type { Arena } from '../stage/arena';
import { createEnemy, type Enemy, type Mover } from './enemy';
import { SWARM_FIRE, swarmFire, swarmMines, type ShotStyle } from './patterns';

/**
 * Swarm formations: many small, low-shield enemies, packed so wide shots hit
 * several at once. Each formation is a list of members, each with its own mover
 * (a pure function of the enemy's age, so the shapes are easy to test), split into
 * groups that can wear different shields (see swarms.ts).
 */
export const FORMATION_IDS = [
  'v', 'conga', 'pincer', 'cloud', 'block', 'ripple', 'wheel', 'minelayers', 'undertow', 'patrol',
] as const;
export type FormationId = (typeof FORMATION_IDS)[number];
export const FORMATION_NAMES: Record<FormationId, string> = {
  v: 'V',
  conga: 'conga line',
  pincer: 'pincer',
  cloud: 'cloud',
  block: 'block',
  ripple: 'ripple',
  wheel: 'wheel',
  minelayers: 'minelayers',
  undertow: 'undertow',
  patrol: 'patrol',
};

/** Shield of one swarm enemy: two close-range Broadcast volleys, or 9 Ping shots. */
export const SWARM_SHIELD = 8;

/** Undertow's bouncing ball ('boomerang' motion is gravity: it gains `accel` downward each tick). */
const BALL: ShotStyle = { radius: 7, windFactor: 0, motion: 'boomerang', accel: 0.025, bounciness: 0.7, bounces: 3 };

/**
 * How each formation shoots. The simple ones fire small plain shots; the harder ones
 * each have a bullet of their own.
 */
const FIRE: Record<FormationId, (a: Arena) => (e: Enemy) => ScriptGen> = {
  v: (a) => swarmFire(a, { aim: 'player', ...SWARM_FIRE }),
  conga: (a) => swarmFire(a, { aim: 'down', ...SWARM_FIRE }),
  pincer: (a) => swarmFire(a, { aim: 'player', ...SWARM_FIRE }),
  cloud: (a) => swarmFire(a, { aim: 'player', ...SWARM_FIRE }),
  block: (a) => swarmFire(a, { aim: 'down', ...SWARM_FIRE }),
  // Sine waves.
  ripple: (a) =>
    swarmFire(a, { aim: 'player', speed: 2, every: 130, shot: { radius: 9, motion: 'sine', amp: 2.4, freq: 0.07 } }),
  // Homing for good, but so gently that you can sidestep it, and spread out so they don't bunch up.
  wheel: (a) =>
    swarmFire(a, {
      aim: 'player',
      speed: 1.9,
      every: 210,
      shot: { radius: 6, turnRate: 0.006, homeTicks: Infinity },
      scatter: { angle: 0.6, speed: 0.15, beside: 50 },
    }),
  // Mines.
  minelayers: (a) => swarmMines(a, { every: 260, count: 8, speed: 1.6 }),
  // Balls that fall and bounce along the bottom three times, each bounce lower: the top is safer.
  undertow: (a) => swarmFire(a, { aim: 'inward', speed: 1.9, every: 220, shot: BALL }),
  // Sine waves from all round the screen.
  patrol: (a) =>
    swarmFire(a, { aim: 'player', speed: 1.8, every: 170, shot: { radius: 9, motion: 'sine', amp: 2, freq: 0.06 } }),
};

/** A formation's own attack: a steady trickle of its shots. */
export function swarmAttack(a: Arena, id: FormationId): (e: Enemy) => ScriptGen {
  return FIRE[id](a);
}
/** Shield radius of a swarm enemy (the small envelope). */
export const SWARM_RADIUS = 14;

export interface Member {
  move: Mover;
  /** Leaves the screen on its own (the game removes it once it's gone). */
  leaves: boolean;
  /** Which part of the formation it is in, two or three to each: 0 is the inside, then outward. Each part is symmetric. */
  group: number;
}

/** The group of member `i` in a line of `n`: the middle first, then outward in pairs, ending at the ends (or at `most`). */
const fromMiddle = (i: number, n: number, most = 2) => Math.min(most, Math.floor(Math.abs(i - (n - 1) / 2)));

const ease = (t: number) => 1 - (1 - t) * (1 - t);
const TAU = Math.PI * 2;

/** The members of a formation, in a fixed order. */
export function formation(id: FormationId): Member[] {
  return SHAPES[id]();
}

/** How many groups a formation has. */
export function groupCount(id: FormationId): number {
  return Math.max(...formation(id).map((m) => m.group)) + 1;
}

/** V: a wedge of 9 that flies in from the top and hovers, swaying. Apex at the bottom. */
function vee(): Member[] {
  const apexY = 230;
  const members: Member[] = [];
  const offsets: [number, number][] = [[0, 0]];
  for (let k = 1; k <= 4; k++) offsets.push([-k * 30, -k * 26], [k * 30, -k * 26]);
  for (const [dx, dy] of offsets) {
    // The tip and the two behind it, then the middle of the arms, then their ends.
    const back = Math.abs(dx) / 30;
    members.push({
      leaves: false,
      group: back < 2 ? 0 : back < 4 ? 1 : 2,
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
      // The middle 4, the 2 either side of them, and the 2 at each end.
      group: Math.floor(fromMiddle(i, 12, 5) / 2),
      move: (e) => {
        // The leader starts 90 ticks out, above the screen.
        const u = CONGA_SPEED * (e.t - 90 - i * CONGA_LAG);
        if (u < 0) {
          e.x = W / 2;
          e.y = 190 + u * 180;
          return;
        }
        e.x = W / 2 + 170 * Math.sin(u);
        e.y = 190 + 70 * Math.sin(2 * u);
      },
    });
  }
  return members;
}

/** Block drift, px a tick. */
const BLOCK_DRIFT = 0.22;

/**
 * Block: a tight 4 × 4 grid without its corners (4 inside, 8 round them) that drifts
 * slowly down the screen and off the bottom.
 */
function block(): Member[] {
  const members: Member[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const midRow = row === 1 || row === 2;
      const midCol = col === 1 || col === 2;
      if (!midRow && !midCol) continue;
      members.push({
        leaves: true,
        group: midRow && midCol ? 0 : 1,
        move: (e) => {
          e.x = W / 2 + (col - 1.5) * 32 + 30 * Math.sin((e.t / 400) * TAU);
          // A quick entry (the whole grid on screen within 1.5 s), then the slow drift.
          e.y = -10 - (3 - row) * 32 + BLOCK_DRIFT * e.t + Math.min(e.t, 90) * 2.2;
        },
      });
    }
  }
  return members;
}

/**
 * Cloud: three rings (3, 4 and 5 members, a group each) round a slowly wandering centre, each ring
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
        group: ring,
        move: (e) => {
          const enter = ease(Math.min(1, e.t / 120));
          const cx = W / 2 + (e.t > 120 ? 60 * Math.sin(((e.t - 120) / 500) * TAU) : 0);
          const cy = -160 + (220 + 160) * enter;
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
        group: fromMiddle(j, 5),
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

/** Ripple: two rows of 5 across the top, rising and falling in a wave that runs along them. Grouped by column, from the middle out. */
function ripple(): Member[] {
  const members: Member[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      members.push({
        leaves: false,
        group: fromMiddle(col, 5),
        move: (e) => {
          const enter = ease(Math.min(1, e.t / 90));
          e.x = W / 2 + (col - 2) * 72 + 24 * Math.sin((e.t / 300) * TAU);
          e.y = -80 + (130 + 80) * enter + row * 50 + 24 * Math.sin((e.t / 150) * TAU - col * 0.9);
        },
      });
    }
  }
  return members;
}

/** Wheel: a rim of 8 turning round a hub of 3, wandering from side to side. */
function wheel(): Member[] {
  const members: Member[] = [];
  const add = (n: number, r: number, spin: number, group: number) => {
    for (let k = 0; k < n; k++) {
      members.push({
        leaves: false,
        group,
        move: (e) => {
          const enter = ease(Math.min(1, e.t / 120));
          const cx = W / 2 + (e.t > 120 ? 90 * Math.sin(((e.t - 120) / 520) * TAU) : 0);
          const cy = -130 + (210 + 130) * enter;
          const a = (k / n) * TAU + spin * e.t;
          e.x = cx + Math.cos(a) * r;
          e.y = cy + Math.sin(a) * r;
        },
      });
    }
  };
  add(3, 20, -0.02, 0);
  add(8, 85, 0.012, 1);
  return members;
}

/** Minelayers: two files of 3 sweeping back and forth across the top, in opposite directions. */
function minelayers(): Member[] {
  const members: Member[] = [];
  for (const file of [0, 1]) {
    const dir = file === 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      members.push({
        leaves: false,
        group: fromMiddle(i, 3),
        move: (e) => {
          // In from the side for the first 90 ticks, then to and fro.
          const u = (e.t - 90 - i * 22) * 0.013;
          e.x = u < 0 ? W / 2 + dir * u * 260 : W / 2 + dir * 195 * Math.sin(u * 1.33);
          e.y = 105 + file * 50;
        },
      });
    }
  }
  return members;
}

/**
 * Undertow: two columns of 5 rise from below the screen along its side edges, up past
 * the player to the upper half, and hold there, bobbing. Grouped by height, from the middle of each column out.
 */
function undertow(): Member[] {
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      members.push({
        leaves: false,
        group: fromMiddle(j, 5),
        move: (e) => {
          const rise = Math.min(1, e.t / 260);
          const k = rise * rise * (3 - 2 * rise);
          const hold = 120 + j * 36;
          const from = H + 40 + j * 36;
          e.x = W / 2 + side * (W / 2 - 28);
          e.y = from + (hold - from) * k + (e.t > 260 ? 14 * Math.sin(((e.t - 260) / 240) * TAU) : 0);
        },
      });
    }
  }
  return members;
}

/** The patrol's circuit: this far in from the edges of the screen (below the lives and bombs at the top), at this speed. */
const PATROL_INSET = 30;
const PATROL_TOP = 95;
const PATROL_SPEED = 2.2;

/**
 * Patrol: two files of 6, on opposite sides, going round and round the edge of the
 * screen, along the bottom too. Grouped from the middle of each file out.
 */
function patrol(): Member[] {
  const w = W - 2 * PATROL_INSET;
  const h = H - PATROL_INSET - PATROL_TOP;
  const lap = 2 * (w + h);
  const members: Member[] = [];
  for (const file of [0, 1]) {
    for (let i = 0; i < 6; i++) {
      members.push({
        leaves: false,
        group: fromMiddle(i, 6),
        move: (e) => {
          // One file enters at the top left heading right, the other at the bottom right heading left.
          const d = PATROL_SPEED * e.t - 40 - i * 42;
          let x: number;
          let y: number;
          if (d < 0) [x, y] = [d, 0];
          else {
            const u = d % lap;
            if (u < w) [x, y] = [u, 0];
            else if (u < w + h) [x, y] = [w, u - w];
            else if (u < 2 * w + h) [x, y] = [w - (u - w - h), h];
            else [x, y] = [0, h - (u - 2 * w - h)];
          }
          e.x = PATROL_INSET + (file === 0 ? x : w - x);
          e.y = PATROL_TOP + (file === 0 ? y : h - y);
        },
      });
    }
  }
  return members;
}

const SHAPES: Record<FormationId, () => Member[]> = {
  v: vee,
  conga,
  pincer,
  cloud,
  block,
  ripple,
  wheel,
  minelayers,
  undertow,
  patrol,
};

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

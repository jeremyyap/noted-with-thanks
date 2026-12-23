import { ENEMY_PACE, H, PLAYER, W } from '../config';
import type { ScriptGen } from '../core/script';
import type { ShieldId } from '../shields/shields';
import type { Arena } from '../stage/arena';
import { createEnemy, type Enemy, type Mover } from './enemy';
import { SWARM_FIRE, swarmFire, type SwarmFireOptions } from './patterns';

/**
 * Swarm formations: many small, low-shield enemies, packed so wide shots hit
 * several at once. Each formation is a list of members, each with its own mover
 * (a pure function of the enemy's age, so the shapes are easy to test), split into
 * groups that can wear different shields (see swarms.ts).
 */
export const FORMATION_IDS = [
  'v', 'conga', 'pincer', 'cloud', 'block', 'escalator',
  'ripple', 'wheel', 'typewriter', 'invaders', 'carousel',
  'undertow', 'patrol', 'crossroads', 'tide', 'divers',
  'net', 'whirlpool', 'siege', 'avalanche', 'flyby',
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
  typewriter: 'typewriter',
  undertow: 'undertow',
  patrol: 'patrol',
  escalator: 'escalator',
  invaders: 'invaders',
  carousel: 'carousel',
  crossroads: 'crossroads',
  tide: 'tide',
  divers: 'dive bombers',
  net: 'net',
  whirlpool: 'whirlpool',
  siege: 'siege',
  avalanche: 'avalanche',
  flyby: 'flyby',
};

/** Shield of one swarm enemy: two close-range Broadcast volleys, or 9 Ping shots. */
export const SWARM_SHIELD = 8;

/** On screen, as fast as the fastest enemy bullets were before ENEMY_PACE slowed them all. */
const FAST = 3.2 / ENEMY_PACE;

/**
 * How fast each formation's shots fly, and how often each member fires. All of them are
 * the same small, plain, straight shots: escorts are the ones with special bullets. What sets
 * the swarms apart is where the shots come from, and the order and direction they are fired
 * in (each member's `turn` and `heading`). Shots that can come from behind you are slower.
 * Three swarms (typewriter, crossroads and flyby, one each of rating 3, 4 and 5) fire few but
 * fast shots, one at a time, and only from above you.
 */
const FIRE: Record<FormationId, SwarmFireOptions> = {
  v: SWARM_FIRE,
  conga: SWARM_FIRE,
  pincer: { speed: 2.2, every: 100 },
  cloud: SWARM_FIRE,
  block: SWARM_FIRE,
  escalator: { speed: 2.2, every: 108 },
  ripple: { speed: 2.2, every: 90 },
  wheel: { speed: 2, every: 96 },
  typewriter: { speed: FAST, every: 210, fromAbove: true },
  invaders: { speed: 2.1, every: 132 },
  carousel: { speed: 2.1, every: 120 },
  undertow: { speed: 1.6, every: 100 },
  patrol: { speed: 1.6, every: 140 },
  crossroads: { speed: FAST, every: 240, fromAbove: true },
  tide: { speed: 1.8, every: 85 },
  divers: { speed: 2, every: 130 },
  net: { speed: 1.7, every: 160 },
  whirlpool: { speed: 1.7, every: 100 },
  siege: { speed: 1.3, every: 140 },
  avalanche: { speed: 1.5, every: 80 },
  flyby: { speed: FAST, every: 160, fromAbove: true },
};

/** A formation member's own attack: a steady trickle of its shots. */
export function swarmAttack(a: Arena, id: FormationId, m: Member): (e: Enemy) => ScriptGen {
  return swarmFire(a, FIRE[id], m);
}
/** Shield radius of a swarm enemy (the small envelope). */
export const SWARM_RADIUS = 14;

export interface Member {
  move: Mover;
  /** Leaves the screen on its own (the game removes it once it's gone). */
  leaves: boolean;
  /** Which part of the formation it is in, two or three to each: 0 is the inside, then outward. Each part is symmetric. */
  group: number;
  /** Which way it fires (radians). Left out: at the player. */
  heading?: (e: Enemy, player: Target) => number;
  /** When it fires, as a share of the time between its shots (0-1), so that the formation fires in order, or all together. Left out: at random. */
  turn?: number;
}

const DOWN = Math.PI / 2;
const down = () => DOWN;

/** The group of member `i` in a line of `n`: the middle first, then outward in pairs, ending at the ends (or at `most`). */
const fromMiddle = (i: number, n: number, most = 2) => Math.min(most, Math.floor(Math.abs(i - (n - 1) / 2)));

const ease = (t: number) => 1 - (1 - t) * (1 - t);
const TAU = Math.PI * 2;

/** Someone a formation can move after. */
interface Target {
  x: number;
  y: number;
}

/** The members of a formation, in a fixed order. The siege closes in on `target`, the player. */
export function formation(id: FormationId, target: Target = { x: PLAYER.startX, y: PLAYER.startY }): Member[] {
  return SHAPES[id](target);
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
      heading: down,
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
        heading: down,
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
        // From the top down, both sides together.
        turn: j / 5,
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
        // A wave of shots, fanning out, that runs along the rows as they do.
        heading: () => DOWN - (col - 2) * 0.13,
        turn: (col + row / 2) / 5,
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
        // The rim fires outward one after another, which makes a spiral; the hub fires at you.
        heading: group === 1 ? (e) => (k / n) * TAU + spin * e.t : undefined,
        turn: k / n,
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

/** Typewriter: two files of 3 going back and forth across the top like a carriage, in opposite directions, tapping out fast single shots at you, one key at a time. */
function typewriter(): Member[] {
  const members: Member[] = [];
  for (const file of [0, 1]) {
    const dir = file === 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const along = (t: number) => (t - 90 - i * 22) * 0.013;
      members.push({
        leaves: false,
        turn: (i + file / 2) / 3,
        group: fromMiddle(i, 3),
        move: (e) => {
          // In from the side for the first 90 ticks, then to and fro.
          const u = along(e.t);
          e.x = u < 0 ? W / 2 + dir * u * 260 : W / 2 + dir * 195 * Math.sin(u * 1.33);
          e.y = 105 + file * 50;
        },
      });
    }
  }
  return members;
}

/**
 * Undertow: two files of 6 surface from below the screen, one on each side, and snake up
 * to the top and back down again, round and round. Grouped from the middle of each file out.
 */
function undertow(): Member[] {
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      members.push({
        leaves: false,
        // Across to the other side, at every height.
        heading: () => (side < 0 ? 0 : Math.PI),
        turn: i / 6,
        group: fromMiddle(i, 6),
        move: (e) => {
          const t = e.t - 40 - i * 23;
          const a = Math.max(0, t / 640) * TAU;
          e.x = W / 2 + side * (125 + 55 * Math.sin(a) + 30 * Math.sin(3 * a));
          e.y = 366 + 246 * Math.cos(a) + 2.5 * Math.max(0, -t);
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
 * Patrol: four files of 4, one from each corner, going round and round the edge of the
 * screen, along the bottom too. Grouped from the middle of each file out.
 */
function patrol(): Member[] {
  const w = W - 2 * PATROL_INSET;
  const h = H - PATROL_INSET - PATROL_TOP;
  const lap = 2 * (w + h);
  /** How far round the circuit each corner is, clockwise from the top left. */
  const corners = [0, w, w + h, 2 * w + h];
  const members: Member[] = [];
  corners.forEach((corner, file) => {
    for (let i = 0; i < 4; i++) {
      members.push({
        leaves: false,
        // Straight in from whichever edge it is on, all together.
        heading: (e) => (e.y <= PATROL_TOP ? DOWN : e.y >= H - PATROL_INSET ? -DOWN : e.x < W / 2 ? 0 : Math.PI),
        turn: 0,
        group: fromMiddle(i, 4),
        move: (e) => {
          const d = PATROL_SPEED * e.t - 115 - i * 42;
          const u = (corner + Math.max(0, d)) % lap;
          let x = 0;
          let y = 0;
          if (u < w) x = u;
          else if (u < w + h) [x, y] = [w, u - w];
          else if (u < 2 * w + h) [x, y] = [w - (u - w - h), h];
          else y = h - (u - 2 * w - h);
          // Until it gets to its corner, it comes in from off the screen, in line with its first edge.
          const out = Math.min(0, d);
          e.x = PATROL_INSET + x + [out, 0, -out, 0][file];
          e.y = PATROL_TOP + y + [0, out, 0, -out][file];
        },
      });
    }
  });
  return members;
}

/**
 * Escalator: two flights of 6 side by side, slanting across the top half. One slides up as
 * the other slides down, and back. Grouped from the middle of each flight out.
 */
function escalator(): Member[] {
  // Along the flights (up to the right), and from one flight to the other.
  const [ux, uy] = [0.8, -0.6];
  const members: Member[] = [];
  for (const flight of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      members.push({
        leaves: false,
        // Up the flight, so the shots come down slanting too.
        heading: down,
        turn: i / 6,
        group: fromMiddle(i, 6),
        move: (e) => {
          // The upper flight rides in from the bottom of the slope, the lower one from the top.
          const enter = 1 - ease(Math.min(1, e.t / 130));
          const ride = e.t > 130 ? 75 * Math.sin(((e.t - 130) / 420) * TAU) : 0;
          const s = (i - 2.5) * 36 + flight * (ride - 420 * enter);
          e.x = W / 2 + ux * s + flight * uy * 32;
          e.y = 225 + uy * s - flight * ux * 32;
        },
      });
    }
  }
  return members;
}

/** The invaders' march: a step this far, every so many ticks, and this many steps from one side to the other. */
const MARCH = { step: 11, ticks: 12, across: 22, down: 24 };

/**
 * Invaders: three rows of 5 that march from side to side in steps, and one step down
 * each time they get to the edge, until they are low. Grouped by column, from the middle out.
 */
function invaders(): Member[] {
  const members: Member[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      members.push({
        leaves: false,
        // Row by row, in time with the march.
        heading: down,
        turn: row / 3,
        group: fromMiddle(col, 5),
        move: (e) => {
          const t = Math.max(0, e.t - 90);
          // How many steps it has taken, the last of them quick and then a pause.
          const steps = Math.floor(t / MARCH.ticks) + Math.min(1, (t % MARCH.ticks) / 6);
          const lap = MARCH.across + 1;
          const crossings = Math.floor(steps / lap);
          const along = Math.min(MARCH.across, steps % lap) - MARCH.across / 2;
          const drops = crossings + Math.max(0, (steps % lap) - MARCH.across);
          e.x = W / 2 + (col - 2) * 46 + (crossings % 2 ? -1 : 1) * along * MARCH.step;
          e.y = -100 + 206 * ease(Math.min(1, e.t / 80)) + row * 40 + MARCH.down * Math.min(12, drops);
        },
      });
    }
  }
  return members;
}

/** Carousel: 8 going round a pole of 2 in a wide oval, seen from the side, every other one up as the rest are down. */
function carousel(): Member[] {
  const members: Member[] = [];
  const add = (group: number, at: (t: number) => readonly [number, number]) =>
    members.push({
      leaves: false,
      // All together, so the shots close in on you from right across the screen.
      turn: 0,
      group,
      move: (e) => {
        const [dx, dy] = at(e.t);
        e.x = W / 2 + dx;
        e.y = -130 + (250 + 130) * ease(Math.min(1, e.t / 120)) + dy;
      },
    });
  for (const side of [-1, 1]) add(0, () => [0, side * 17]);
  for (let k = 0; k < 8; k++) {
    add(1, (t) => {
      const a = (k / 8 + t / 620) * TAU;
      return [190 * Math.cos(a), 78 * Math.sin(a) + 11 * Math.sin((t / 110) * TAU + k * Math.PI)];
    });
  }
  return members;
}

/** Goes round and round a loop of straight legs, each at its own speed (px a tick). Waits at the first corner until t = 0. */
function circuit(legs: readonly { from: readonly [number, number]; speed: number }[]) {
  const timed = legs.map(({ from, speed }, i) => {
    const to = legs[(i + 1) % legs.length].from;
    return { from, to, ticks: Math.hypot(to[0] - from[0], to[1] - from[1]) / speed };
  });
  const lap = timed.reduce((t, l) => t + l.ticks, 0);
  const at = (t: number): readonly [number, number] => {
    let left = Math.max(0, t) % lap;
    let i = 0;
    while (i < timed.length - 1 && left >= timed[i].ticks) left -= timed[i++].ticks;
    const { from, to, ticks } = timed[i];
    return [from[0] + ((to[0] - from[0]) * left) / ticks, from[1] + ((to[1] - from[1]) * left) / ticks];
  };
  return { at, lap };
}

/**
 * Crossroads: two files of 5 come down from the top corners and cross in the middle of
 * the screen, one from each side in turn. Each leaves at the side, low down, and comes
 * back in at the top of that side, out of sight in between.
 */
function crossroads(): Member[] {
  const [top, low, out] = [104, 545, 40];
  const { at, lap } = circuit([
    { from: [-out, top], speed: 2.2 },
    { from: [W + out, low], speed: 8 },
    { from: [W + out, top], speed: 2.2 },
    { from: [-out, low], speed: 8 },
  ]);
  const lag = 42;
  const members: Member[] = [];
  for (const file of [0, 1]) {
    for (let i = 0; i < 5; i++) {
      members.push({
        leaves: false,
        // One fast shot at a time, from each file by turns.
        turn: (i + file / 2) / 5,
        group: fromMiddle(i, 5),
        move: (e) => {
          // The second file starts on the other side, half a gap behind, so they slip between each other.
          const t = Math.max(0, e.t - (i + file / 2) * lag);
          [e.x, e.y] = at(t + (file * lap) / 2);
        },
      });
    }
  }
  return members;
}

/**
 * Tide: a row of 8 right across the screen that comes up from below to the middle, sinks
 * to the bottom, and rises again, rolling like a wave. The gap in the middle lets you through.
 */
function tide(): Member[] {
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      members.push({
        leaves: false,
        // Up or down, whichever side of the row you are on, from the middle outward, slanting in over the gap and out to the edges by turns.
        heading: (e, player) => (player.y > e.y ? DOWN : -DOWN) + (player.y > e.y ? side : -side) * 0.3 * Math.sin(e.t / 90),
        turn: k / 4,
        group: Math.floor(k / 2),
        move: (e) => {
          const enter = Math.min(1, e.t / 150);
          const level = (1 - Math.cos((Math.max(0, e.t - 100) / 640) * TAU)) / 2;
          // To and fro as well, so that no gap between them stays safe.
          e.x = W / 2 + side * (52 + k * 46) + 24 * Math.sin((e.t / 390) * TAU);
          e.y = H + 70 - 122 * enter - 265 * level + 16 * Math.sin((e.t / 170) * TAU - k * 0.8);
        },
      });
    }
  }
  return members;
}

/** How long a dive takes (ticks), how long until the next pair sets off (its right one half as long after its left), and how low they go. */
const DIVE = { ticks: 380, gap: 110, low: H - 60 };

/**
 * Dive bombers: 10 hover in two rows along the top, and peel off one at a time, from
 * the left and the right by turns, to swoop to the bottom of the screen and loop back up to their places. Grouped from
 * the middle out.
 */
function divers(): Member[] {
  const members: Member[] = [];
  for (let pair = 0; pair < 5; pair++) {
    for (const side of [-1, 1]) {
      const place = 40 + pair * 35;
      // Those near the middle swing outward, and those at the ends inward.
      const swing = 230 - 2 * place;
      members.push({
        leaves: false,
        turn: pair / 5,
        group: Math.floor(pair / 2),
        move: (e) => {
          const enter = ease(Math.min(1, e.t / 90));
          // Which pair goes next: the third, the first, the fourth, the second, the fifth.
          const wait = 130 + ([1, 3, 0, 2, 4][pair] + (side > 0 ? 0.5 : 0)) * DIVE.gap;
          const p = Math.min(1, (Math.max(0, e.t - wait) % (5 * DIVE.gap)) / DIVE.ticks);
          const dive = Math.sin(Math.PI * p) ** 2;
          const y = 108 + (pair % 2) * 42;
          e.x = W / 2 + side * (place + swing * dive + 28 * Math.sin(TAU * p)) + 8 * Math.sin((e.t / 160) * TAU);
          e.y = -180 + (y + 180) * enter + (DIVE.low - y) * dive;
        },
      });
    }
  }
  return members;
}

/** Net: a group of 4 in each corner, turning. Now and then they all move on to the next corner. */
function net(): Member[] {
  const [left, right, top, low] = [62, W - 62, 142, H - 64];
  const corners = [[left, top], [right, top], [right, low], [left, low]] as const;
  const [stay, go] = [280, 180];
  const members: Member[] = [];
  corners.forEach((_, c) => {
    for (let k = 0; k < 4; k++) {
      members.push({
        leaves: false,
        // One corner after another.
        turn: c / 4,
        group: k === 0 ? 0 : 1,
        move: (e) => {
          const t = Math.max(0, e.t - 100);
          const moves = Math.floor(t / (stay + go));
          const m = Math.max(0, (t % (stay + go)) - stay) / go;
          const [x, y] = corners[(c + moves) % 4];
          const [tx, ty] = corners[(c + moves + 1) % 4];
          const step = m * m * (3 - 2 * m);
          // They come in from beyond their corners.
          const out = 170 * (1 - ease(Math.min(1, e.t / 100)));
          const r = k === 0 ? 0 : 34;
          const a = (k / 3) * TAU + 0.015 * e.t;
          e.x = x + (tx - x) * step + (x < W / 2 ? -out : out) + r * Math.cos(a);
          e.y = y + (ty - y) * step + (y < H / 2 ? -out : out) + r * Math.sin(a);
        },
      });
    }
  });
  return members;
}

/** Whirlpool: three curved arms of 5 that spiral in from the edges and keep turning, drawing in and letting out again. Grouped from the middle of the pool out. */
function whirlpool(): Member[] {
  const members: Member[] = [];
  for (let arm = 0; arm < 3; arm++) {
    for (let i = 0; i < 5; i++) {
      members.push({
        leaves: false,
        // Outward and round, from the middle of each arm to its end; the three in the middle fire at you.
        heading: i === 0 ? undefined : (e) => Math.atan2(e.y - 318, e.x - W / 2) + 0.5,
        turn: i / 5,
        group: Math.floor(i / 2),
        move: (e) => {
          // Slowly, picking up its spin on the way in.
          const enter = 1 - ease(Math.min(1, e.t / 400));
          const draw = 0.95 + 0.14 * Math.cos((e.t / 300) * TAU);
          const r = (48 + i * 38) * draw + 380 * enter;
          const a = (arm / 3 - i * 0.055 + e.t / 640 + 0.15 * enter) * TAU;
          e.x = W / 2 + r * Math.cos(a);
          e.y = 318 + r * Math.sin(a);
        },
      });
    }
  }
  return members;
}

/** How fast the siege's middle follows you (px a tick): slowly enough to slip out through a gap. */
const SIEGE_FOLLOW = 0.5;
/** How long the siege takes to come in (ticks). */
const SIEGE_ARRIVE = 420;

/** Siege: a turning ring of 14 that slowly closes in round the player, following them, but always all on screen. Every other one is in the same group. */
function siege(target: Target): Member[] {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const members: Member[] = [];
  for (let k = 0; k < 14; k++) {
    // Each keeps the middle for itself, and they all work out the same one.
    let cx = W / 2;
    let cy = 330;
    members.push({
      leaves: false,
      // Round the ring, one after another.
      turn: k / 14,
      group: k % 2,
      move: (e) => {
        const arrive = ease(Math.min(1, e.t / SIEGE_ARRIVE));
        const close = clamp((e.t - SIEGE_ARRIVE) / 660, 0, 1);
        const r = 560 - 345 * arrive - 60 * close;
        if (e.t > SIEGE_ARRIVE) {
          cx = clamp(cx + clamp(target.x - cx, -SIEGE_FOLLOW, SIEGE_FOLLOW), r + 20, W - r - 20);
          cy = clamp(cy + clamp(target.y - cy, -SIEGE_FOLLOW, SIEGE_FOLLOW), r + 95, H - r - 20);
        }
        const a = (k / 14) * TAU + 0.004 * e.t;
        e.x = cx + r * Math.cos(a);
        e.y = cy + r * Math.sin(a);
      },
    });
  }
  return members;
}

/**
 * Avalanche: three rows of 4. Each gathers along the top, half from each side, waits
 * a moment, then falls right through the screen, faster and faster, and gathers again. One row
 * sets off after another. Grouped by column, from the middle out.
 */
function avalanche(): Member[] {
  const [gather, wait, lap] = [65, 100, 420];
  const ledge = 106;
  const members: Member[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = W / 2 + (col - 1.5) * 104 + (row - 1) * 26;
      const from = col < 2 ? -260 : 260;
      members.push({
        leaves: false,
        // The outer two fire straight across, at every height they fall through, and the inner two at you.
        heading: col === 0 ? () => 0 : col === 3 ? () => Math.PI : undefined,
        turn: col / 4,
        group: fromMiddle(col, 4),
        move: (e) => {
          const t = Math.max(0, e.t - (row * lap) / 3) % lap;
          const f = Math.max(0, t - wait);
          e.x = x + from * (1 - ease(Math.min(1, t / gather)));
          e.y = ledge + 0.6 * f + 0.0045 * f * f;
        },
      });
    }
  }
  return members;
}

/** The heights the flyby's left file crosses at (the right one a little below each), and how fast. */
const FLYBY = { top: 106, apart: 108, lanes: 5, below: 46, speed: 2.4 };

/**
 * Flyby: two files of 5 fly back and forth right across the screen, one from each side, a
 * lane lower every time, down to the bottom, and start again at the top. They turn round out of
 * sight. Grouped from the middle of each file out.
 */
function flyby(): Member[] {
  const out = 40;
  const legs: { from: readonly [number, number]; speed: number }[] = [];
  // Down through the lanes twice, since there is an odd number of them: the second time from the other side.
  for (let k = 0; k < 2 * FLYBY.lanes; k++) {
    const y = FLYBY.top + (k % FLYBY.lanes) * FLYBY.apart;
    const [start, end] = k % 2 ? [W + out, -out] : [-out, W + out];
    legs.push({ from: [start, y], speed: FLYBY.speed }, { from: [end, y], speed: 8 });
  }
  const { at, lap } = circuit(legs);
  const members: Member[] = [];
  for (const file of [0, 1]) {
    for (let i = 0; i < 5; i++) {
      // Spread over the lanes, so a file is never bunched up. The lowest come in last.
      const lane = (i * (W + 2 * out + FLYBY.apart * (FLYBY.speed / 8))) / FLYBY.speed;
      const wait = i * 24 + file * 12;
      members.push({
        leaves: false,
        // One fast shot at a time: the left file's at you, and the right file's to either side of you by turns.
        heading: file === 0 ? undefined : (e, player) => Math.atan2(player.y - e.y, player.x - e.x) + (Math.floor(e.t / FIRE.flyby.every) % 2 ? 0.16 : -0.16),
        turn: (i + file / 2) / 5,
        group: fromMiddle(i, 5),
        move: (e) => {
          const [x, y] = at((lane + Math.max(0, e.t - wait)) % lap);
          e.x = file === 0 ? x : W - x;
          e.y = y + file * FLYBY.below;
        },
      });
    }
  }
  return members;
}

const SHAPES: Record<FormationId, (target: Target) => Member[]> = {
  v: vee,
  conga,
  pincer,
  cloud,
  block,
  ripple,
  wheel,
  typewriter,
  undertow,
  patrol,
  escalator,
  invaders,
  carousel,
  crossroads,
  tide,
  divers,
  net,
  whirlpool,
  siege,
  avalanche,
  flyby,
};

export interface SwarmOptions {
  /** Which shield each member wears (by member, and its index in the formation). */
  shieldFor: (m: Member, i: number) => ShieldId;
  max?: number;
  radius?: number;
  burstThreshold?: number;
  score?: number;
  /** Each member's attack, if any. */
  pattern?: (m: Member) => (e: Enemy) => ScriptGen;
}

/** Spawns a whole formation and returns its enemies. */
export function spawnFormation(a: Arena, id: FormationId, o: SwarmOptions): Enemy[] {
  return formation(id, a.player).map((m, i) =>
    a.spawn(
      createEnemy({
        phases: [
          { shield: o.shieldFor(m, i), max: o.max ?? SWARM_SHIELD, burstThreshold: o.burstThreshold, pattern: o.pattern?.(m) },
        ],
        radius: o.radius ?? SWARM_RADIUS,
        move: m.move,
        score: o.score ?? 50,
        leaves: m.leaves,
      }),
    ),
  );
}

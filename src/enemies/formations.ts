import { H, PLAYER, W } from '../config';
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
  'ripple', 'wheel', 'typewriter', 'pendulum', 'carousel',
  'undertow', 'patrol', 'crossroads', 'tide', 'door',
  'net', 'whirlpool', 'siege', 'avalanche', 'stampede',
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
  pendulum: 'pendulum',
  carousel: 'carousel',
  crossroads: 'crossroads',
  tide: 'tide',
  door: 'revolving door',
  net: 'net',
  whirlpool: 'whirlpool',
  siege: 'siege',
  avalanche: 'avalanche',
  stampede: 'stampede',
};

/** Shield of one swarm enemy: two close-range Broadcast volleys, or 9 Ping shots. */
export const SWARM_SHIELD = 8;

/**
 * How fast each formation's shots fly, and how often each member fires. All of them are
 * the same small, plain, straight shots: escorts are the ones with special bullets. What sets
 * the swarms apart is where the shots come from, and the order and direction they are fired
 * in (each member's `turn` and `heading`). Shots that can come from behind you are slower.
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
  typewriter: { speed: 2.4, every: 54 },
  pendulum: { speed: 2.2, every: 96 },
  carousel: { speed: 2.1, every: 120 },
  undertow: { speed: 2, every: 90 },
  patrol: { speed: 1.6, every: 108 },
  crossroads: { speed: 2, every: 110 },
  tide: { speed: 1.8, every: 85 },
  door: { speed: 1.8, every: 80 },
  net: { speed: 1.7, every: 160 },
  whirlpool: { speed: 1.7, every: 100 },
  siege: { speed: 1.3, every: 140 },
  avalanche: { speed: 1.5, every: 80 },
  stampede: { speed: 2, every: 120 },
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

/** Typewriter: two files of 3 going back and forth across the top like a carriage, in opposite directions, hammering out shots. */
function typewriter(): Member[] {
  const members: Member[] = [];
  for (const file of [0, 1]) {
    const dir = file === 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const along = (t: number) => (t - 90 - i * 22) * 0.013;
      members.push({
        leaves: false,
        // Leaning the way it is going.
        heading: (e) => DOWN - dir * 0.3 * Math.cos(Math.max(0, along(e.t)) * 1.33),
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
 * Undertow: two columns of 5 rise from below the screen along its side edges, up past
 * the player to the upper half, and hold there, bobbing. Grouped by height, from the middle of each column out.
 */
function undertow(): Member[] {
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      members.push({
        leaves: false,
        // Down across the screen, so the two sides' shots cross. The slant changes slowly, so no gap stays put.
        heading: (e) => DOWN + side * (0.7 + 0.2 * Math.sin(e.t / 90)),
        turn: j / 5,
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
        // Straight in from whichever edge it is on, all together.
        heading: (e) => (e.y <= PATROL_TOP ? DOWN : e.y >= H - PATROL_INSET ? -DOWN : e.x < W / 2 ? 0 : Math.PI),
        turn: 0,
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

/** The pendulum hangs from here, just below the top of the screen. */
const PIVOT_Y = 62;

/** Pendulum: a rod of 5 with a weight of 7 on its end, swinging right across the top half. */
function pendulum(): Member[] {
  const members: Member[] = [];
  // (dx, dy) from the pivot while it hangs straight down.
  const add = (dx: number, dy: number, group: number) =>
    members.push({
      leaves: false,
      // Away from the pivot, so the swing sweeps the shots across the screen like a hose.
      heading: (e) => Math.atan2(e.y - PIVOT_Y, e.x - W / 2),
      turn: ((members.length * 5) % 12) / 12,
      group,
      move: (e) => {
        const drop = 380 * (1 - ease(Math.min(1, e.t / 100)));
        const swing = Math.min(1, e.t / 200) * 0.75 * Math.sin((e.t / 440) * TAU);
        e.x = W / 2 + dx * Math.cos(swing) - dy * Math.sin(swing);
        e.y = PIVOT_Y - drop + dx * Math.sin(swing) + dy * Math.cos(swing);
      },
    });
  add(0, 268, 0);
  for (let k = 0; k < 6; k++) add(34 * Math.sin((k / 6) * TAU), 268 + 34 * Math.cos((k / 6) * TAU), 1);
  for (let i = 0; i < 5; i++) add(0, 64 + i * 34, 2);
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
        // Each file fires all together, one file and then the other.
        turn: file / 2,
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

/** Tide: a row of 9 right across the screen that comes up from below to the middle, sinks to the bottom, and rises again, rolling like a wave. */
function tide(): Member[] {
  const members: Member[] = [];
  for (let col = 0; col < 9; col++) {
    members.push({
      leaves: false,
      // Straight up or down, whichever side of the row you are on, from the middle outward.
      heading: (e, player) => (player.y > e.y ? DOWN : -DOWN),
      turn: fromMiddle(col, 9, 4) / 5,
      group: Math.floor(fromMiddle(col, 9, 4) / 2),
      move: (e) => {
        const enter = ease(Math.min(1, e.t / 90));
        const level = (1 - Math.cos((e.t / 640) * TAU)) / 2;
        // To and fro as well, so that no gap between them stays safe.
        e.x = W / 2 + (col - 4) * 50 + 22 * Math.sin((e.t / 390) * TAU);
        e.y = H + 70 - 122 * enter - 265 * level + 20 * Math.sin((e.t / 170) * TAU - col * 0.8);
      },
    });
  }
  return members;
}

/** Revolving door: a line of 12 turning about the middle of the screen. */
function door(): Member[] {
  const members: Member[] = [];
  for (let i = 0; i < 12; i++) {
    members.push({
      leaves: false,
      // The way it is moving, all together, so each side pushes a row of shots ahead of it.
      heading: (e) => (e.t / 760) * TAU + (i < 6 ? -DOWN : DOWN),
      turn: 0,
      group: Math.floor(fromMiddle(i, 12, 5) / 2),
      move: (e) => {
        const enter = ease(Math.min(1, e.t / 130));
        const a = (e.t / 760) * TAU;
        const r = (i - 5.5) * 35;
        e.x = W / 2 + Math.cos(a) * r;
        e.y = -230 + (305 + 230) * enter + Math.sin(a) * r;
      },
    });
  }
  return members;
}

/** Net: a group of 4 in each corner, turning. Now and then they all move on to the next corner. */
function net(): Member[] {
  const [left, right, top, low] = [62, W - 62, 142, H - 64];
  const corners = [[left, top], [right, top], [right, low], [left, low]] as const;
  const [stay, go] = [300, 130];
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
          const enter = 1 - ease(Math.min(1, e.t / 180));
          const draw = 0.95 + 0.14 * Math.cos((e.t / 300) * TAU);
          const r = (48 + i * 38) * draw + 380 * enter;
          const a = (arm / 3 - i * 0.055 + e.t / 640 - 0.4 * enter) * TAU;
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
        const arrive = ease(Math.min(1, e.t / 240));
        const close = clamp((e.t - 240) / 660, 0, 1);
        const r = 560 - 345 * arrive - 60 * close;
        if (e.t > 240) {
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
 * Avalanche: three rows of 4. Each gathers along the top, half from each side, trembles,
 * then falls right through the screen, faster and faster, and gathers again. One row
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
          const tremble = t > gather && t < wait ? 2 * Math.sin(t * 1.3 + col) : 0;
          e.x = x + from * (1 - ease(Math.min(1, t / gather))) + tremble;
          e.y = ledge + 0.6 * f + 0.0045 * f * f;
        },
      });
    }
  }
  return members;
}

/**
 * Stampede: two files of 6 charge down the middle side by side, part at the bottom, climb
 * back up the sides, and charge again. Grouped from the middle of each file out.
 */
function stampede(): Member[] {
  const [top, low, mid, edge] = [106, H - 36, 22, W / 2 - 32];
  const charge = 3.6;
  // How far from the middle of the screen, and how far down.
  const { at } = circuit([
    { from: [mid, top], speed: charge },
    { from: [mid, low], speed: 2.6 },
    { from: [edge, low], speed: 1.9 },
    { from: [edge, top], speed: 2.2 },
  ]);
  const members: Member[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      members.push({
        leaves: false,
        // From the front of each file to the back.
        turn: i / 6,
        group: fromMiddle(i, 6),
        move: (e) => {
          const t = e.t - 45 - i * 22;
          const [dx, y] = at(t);
          e.x = W / 2 + side * dx;
          e.y = y + charge * Math.min(0, t);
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
  pendulum,
  carousel,
  crossroads,
  tide,
  door,
  net,
  whirlpool,
  siege,
  avalanche,
  stampede,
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

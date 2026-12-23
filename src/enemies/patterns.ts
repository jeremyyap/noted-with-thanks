import type { Motion } from '../bullets/bullet';
import { H, W } from '../config';
import { armEmitter, type EmitterSpec } from '../bullets/emitter';
import { slowFlight } from '../bullets/motion';
import { WHITE, type ShotLook } from '../bullets/shots';
import type { ScriptGen } from '../core/script';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';

const TAU = Math.PI * 2;

export interface ShotStyle {
  radius?: number;
  motion?: Motion;
  accel?: number;
  maxSpeed?: number;
  amp?: number;
  freq?: number;
  /** Where in its wave a sine shot starts (radians). */
  phase?: number;
  tint?: number;
  /** Homing: turns toward the player, in a circle of radius turnRadius (px) at the tightest, for the first homeDist px of its flight. */
  turnRadius?: number;
  homeDist?: number;
  /** Homes on a point this far to the side of the player. */
  homeDX?: number;
  /** Bounces off the sides, and this many times off the bottom, keeping this share of its falling speed. */
  bounciness?: number;
  bounces?: number;
  /** Ticks it stays put before it sets off. */
  hold?: number;
  /** Ticks before it is removed (left out: it lasts until it leaves the screen). */
  life?: number;
  /** Drawn some other way than its behaviour says. */
  look?: ShotLook;
  /** Makes the shot fire bullets of its own. */
  emit?: EmitterSpec;
}

/** Enemies' own bullets are white, except escorts' (escorts.ts); reflected ones take their shield's colour instead. */
export const ENEMY_COLOR = WHITE;

export function fire(a: Arena, x: number, y: number, angle: number, speed: number, st: ShotStyle = {}): void {
  const b = a.pool.alloc();
  if (!b) return;
  b.x = x;
  b.y = y;
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.radius = st.radius ?? 5;
  b.motion = st.motion ?? 'straight';
  b.accel = st.accel ?? 0;
  b.maxSpeed = st.maxSpeed ?? 0;
  b.amp = st.amp ?? 0;
  b.freq = st.freq ?? 0;
  b.phase = st.phase ?? 0;
  b.faction = 'enemy';
  b.tint = st.tint ?? ENEMY_COLOR;
  b.turnRadius = st.turnRadius ?? 0;
  b.homeDist = st.homeDist ?? 0;
  b.homeDX = st.homeDX ?? 0;
  b.bounciness = st.bounciness ?? 0;
  b.bounces = st.bounces ?? 0;
  b.hold = st.hold ?? 0;
  b.life = st.life ?? 0;
  b.look = st.look ?? null;
  // A shot that returns flies back to where it was fired.
  if (b.motion === 'return' || b.motion === 'tide') {
    b.anchor = 'point';
    b.anchorX = x;
    b.anchorY = y;
  }
  if (st.emit) armEmitter(b, st.emit);
  slowFlight(b, a.pool.enemyPace);
}

/** On screen and far enough in from the sides to be worth firing from. */
export const inView = (e: Enemy) => e.alive && e.x > 0 && e.x < W && e.y > 0 && e.y < 600;

/** Where shots come from: an enemy, or for a boss's moves anywhere. */
export interface Spot {
  x: number;
  y: number;
}

export function angleTo(a: Arena, e: Spot): number {
  return Math.atan2(a.player.y - e.y, a.player.x - e.x);
}

export function ring(a: Arena, e: Spot, n: number, speed: number, offset = 0, st?: ShotStyle): void {
  for (let i = 0; i < n; i++) fire(a, e.x, e.y, offset + (i / n) * TAU, speed, st);
}

export function fan(a: Arena, e: Spot, center: number, n: number, spread: number, speed: number, st?: ShotStyle): void {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    fire(a, e.x, e.y, center + t * spread, speed, st);
  }
}

// ------------------------------------------------------------------ grunt patterns

/** Every `every` ticks, a small fan aimed at the player. */
export const aimedVolley =
  (a: Arena, o: { every: number; n: number; spread: number; speed: number; delay?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield o.delay ?? 50 + a.rng.int(0, 40);
    for (;;) {
      if (inView(e)) fan(a, e, angleTo(a, e), o.n, o.spread, o.speed);
      yield o.every;
    }
  };

/** Every `every` ticks, a ring with a drifting offset. */
export const ringPulse =
  (a: Arena, o: { every: number; n: number; speed: number; delay?: number; radius?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield o.delay ?? 60 + a.rng.int(0, 40);
    let off = a.rng.range(0, TAU);
    for (;;) {
      if (inView(e)) ring(a, e, o.n, o.speed, off, { radius: o.radius });
      off += 0.21;
      yield o.every;
    }
  };

/** For enemies passing through: drop a shot straight down now and then. */
export const dropper =
  (a: Arena, o: { every: number; speed: number }) =>
  function* (e: Enemy): ScriptGen {
    yield 20 + a.rng.int(0, 30);
    for (;;) {
      if (inView(e)) fire(a, e.x, e.y, Math.PI / 2, o.speed);
      yield o.every;
    }
  };

// ------------------------------------------------------------------ squad patterns

/*
 * Attacks for single enemies (see squads.ts). They stay off the departments' themes: no
 * 4- or 6-way symmetry, no bullets that return, wave, split or home, no lasers.
 */

export const startDelay = (a: Arena, delay?: number) => delay ?? 50 + a.rng.int(0, 40);

/** A short burst at you: `n` shots down one line, `gap` ticks apart. The aim is set as the burst starts. */
export const burst =
  (a: Arena, o: { every: number; n: number; gap: number; speed: number; delay?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      if (inView(e)) {
        const ang = angleTo(a, e);
        for (let i = 0; i < o.n; i++) {
          fire(a, e.x, e.y, ang, o.speed);
          yield o.gap;
        }
      }
      yield o.every;
    }
  };

/** A windscreen wiper: single shots sweeping across the arc below it, one way and then back. */
export const sweep =
  (a: Arena, o: { width: number; steps: number; gap: number; speed: number; rest: number; delay?: number; radius?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    let dir = a.rng.next() < 0.5 ? 1 : -1;
    for (;;) {
      for (let i = 0; i <= o.steps; i++) {
        if (inView(e)) fire(a, e.x, e.y, Math.PI / 2 + dir * (i / o.steps - 0.5) * o.width, o.speed, { radius: o.radius });
        yield o.gap;
      }
      dir = -dir;
      yield o.rest;
    }
  };

/** A loose cone of pellets at you, each at its own angle and speed, so they arrive as a scatter. */
export const scatter =
  (a: Arena, o: { every: number; n: number; spread: number; speed: [number, number]; delay?: number; radius?: number; look?: ShotLook }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      if (inView(e)) {
        const aim = angleTo(a, e);
        for (let i = 0; i < o.n; i++) {
          fire(a, e.x, e.y, aim + a.rng.range(-0.5, 0.5) * o.spread, a.rng.range(o.speed[0], o.speed[1]), {
            radius: o.radius ?? 4,
            look: o.look,
          });
        }
      }
      yield o.every;
    }
  };

/**
 * A stack: `n` shots fired at once down one line at rising speeds, so they string out
 * into a column coming at you. With `lanes` > 1, that many columns fanned `spread` wide.
 */
export const stack =
  (a: Arena, o: { every: number; n: number; lanes: number; spread: number; speed: [number, number]; delay?: number; radius?: number; look?: ShotLook; clearance?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      // With a clearance, not when you are closer than that.
      if (inView(e) && Math.hypot(a.player.x - e.x, a.player.y - e.y) > (o.clearance ?? 0)) {
        const aim = angleTo(a, e);
        for (let l = 0; l < o.lanes; l++) {
          const ang = aim + (o.lanes === 1 ? 0 : (l / (o.lanes - 1) - 0.5) * o.spread);
          for (let i = 0; i < o.n; i++) {
            fire(a, e.x, e.y, ang, o.speed[0] + ((o.speed[1] - o.speed[0]) * i) / Math.max(1, o.n - 1), {
              radius: o.radius,
              look: o.look,
            });
          }
        }
      }
      yield o.every;
    }
  };

/** Paperwork rain: slow shots tipped out below it, every `every` ticks, each at a random angle in the cone. */
export const rain =
  (a: Arena, o: { every: number; cone: number; speed: number; delay?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      if (inView(e)) fire(a, e.x, e.y, Math.PI / 2 + a.rng.range(-0.5, 0.5) * o.cone, o.speed * a.rng.range(0.85, 1.15));
      yield o.every;
    }
  };

/** A ring that sets off slowly and picks up speed: easy to read, then quick to close. */
export const surgeRing =
  (a: Arena, o: { every: number; n: number; speed: number; maxSpeed: number; delay?: number; radius?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      if (inView(e)) ring(a, e, o.n, o.speed, a.rng.range(0, TAU), {
          motion: 'accel',
          accel: 0.025,
          maxSpeed: o.maxSpeed,
          radius: o.radius,
        });
      yield o.every;
    }
  };

/** Two rings close together, the second turned half a step, so each gap of the first is filled by the second. */
export const doubleRing =
  (a: Arena, o: { every: number; n: number; speed: number; gap: number; delay?: number; radius?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield startDelay(a, o.delay);
    for (;;) {
      const off = a.rng.range(0, TAU);
      if (inView(e)) ring(a, e, o.n, o.speed, off, { radius: o.radius });
      yield o.gap;
      if (inView(e)) ring(a, e, o.n, o.speed, off + Math.PI / o.n, { radius: o.radius });
      yield o.every;
    }
  };

// ------------------------------------------------------------------ swarm patterns

export interface SwarmFireOptions {
  speed: number;
  /** Ticks between one member's shots. */
  every: number;
  /** Fires only while it is above the player: for shots too fast to come from behind. */
  fromAbove?: boolean;
}

/** Radius of every swarm bullet. */
const SWARM_BULLET = 4;

/** Swarm defaults: a shot every ~2 s from each member. */
export const SWARM_FIRE = { speed: 2.2, every: 120 };

/** A swarm member this close to the player holds its fire, so none fires point-blank as it passes. */
const SWARM_HOLD_FIRE = 140;

/** Anywhere on screen, right down to the bottom edge, but not close to the player. */
const canFire = (a: Arena, e: Enemy) =>
  e.alive && e.x > 0 && e.x < W && e.y > 0 && e.y < H && Math.hypot(a.player.x - e.x, a.player.y - e.y) > SWARM_HOLD_FIRE;

/**
 * A swarm member's attack: one small, plain, straight shot every so often, at a steady rate, so
 * the longer a swarm lives the more it fires. It fires the way it is heading, or at the
 * player if it has no heading. Members with a turn fire in time with each other, each at
 * its own point in the round; without one, each gap is varied ±20% so they don't fire in
 * lockstep.
 */
export const swarmFire = (a: Arena, o: SwarmFireOptions, m: { heading?: (e: Enemy, player: Arena['player']) => number; turn?: number }) =>
  function* (e: Enemy): ScriptGen {
    yield 60 + (m.turn === undefined ? a.rng.int(0, o.every) : Math.round(m.turn * o.every));
    for (;;) {
      if (canFire(a, e) && (!o.fromAbove || e.y < a.player.y)) fire(a, e.x, e.y, m.heading?.(e, a.player) ?? angleTo(a, e), o.speed, { radius: SWARM_BULLET });
      yield m.turn === undefined ? Math.round(o.every * a.rng.range(0.8, 1.2)) : o.every;
    }
  };

// ------------------------------------------------------------------ boss patterns

/** Bosses' colours, besides their shield's. White is for pushback. */
export const GOLD = 0xffc02e;
export const CYAN = 0x4fe3f0;
export const PINK = 0xff7fc4;
export const GREEN = 0x7fd18b;

/** Procurement's three quotations, one to each arm of its spiral. */
const QUOTES = [GREEN, CYAN, PINK];

/** Rings alternated with aimed triples. */
export const bossMirror = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    let off = 0;
    for (;;) {
      ring(a, e, 22, 2.1, off, { tint: CYAN });
      off += 0.13;
      yield 35;
      fan(a, e, angleTo(a, e), 3, 0.3, 3.2, { look: 'page', tint: GOLD });
      yield 35;
    }
  };

/** Three-armed spiral, then an aimed 7-way fan. */
export const bossAmplify = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    let ang = 0;
    for (;;) {
      for (let i = 0; i < 26; i++) {
        QUOTES.forEach((tint, q) => fire(a, e.x, e.y, ang + (q / QUOTES.length) * TAU, 2.4, { look: 'page', tint }));
        ang += 0.17;
        yield 5;
      }
      yield 20;
      fan(a, e, angleTo(a, e), 7, 1.1, 2.8, { radius: 6, look: 'coin', tint: GOLD });
      yield 50;
    }
  };

/**
 * Lobs shots upward that arc over and fall (boomerang),
 * plus slow accelerating rings.
 */
export const bossBurst = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    for (;;) {
      fan(a, e, -Math.PI / 2, 9, 2.2, 3.2, { motion: 'boomerang', accel: 0.045, radius: 6, look: 'coin', tint: GOLD });
      yield 45;
      ring(a, e, 16, 0.8, a.rng.range(0, TAU), { motion: 'accel', accel: 0.03, maxSpeed: 3.2, tint: CYAN });
      yield 45;
    }
  };

// ------------------------------------------------------------------ bullets that fire bullets

/** Slow shells drifting down, each spinning out a pair of bullets like a lawn sprinkler. */
export const sprinklers = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 30;
    for (;;) {
      fan(a, e, Math.PI / 2, 2, 1.4, 0.9, {
        radius: 8,
        emit: { shape: 'ring', count: 2, every: 7, times: 0, turn: 0.33, child: { speed: 2.2, radius: 4 } },
      });
      yield 150;
    }
  };

/** Mines: shells fly out, brake to a stop, then pop into a ring. */
export const mines = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 30;
    for (;;) {
      ring(a, e, 6, 4, a.rng.range(0, TAU), {
        radius: 7,
        motion: 'brake',
        accel: 0.045,
        emit: { shape: 'ring', count: 12, every: 70, times: 1, popAfter: true, child: { speed: 1.9, radius: 4 } },
      });
      yield 110;
    }
  };

/** Cluster shell: an aimed shell splits into six, and each of those fires an aimed triple at you. */
export const clusters = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 30;
    for (;;) {
      fan(a, e, angleTo(a, e), 1, 0, 2.2, {
        radius: 9,
        emit: {
          shape: 'ring',
          count: 6,
          every: 50,
          times: 1,
          popAfter: true,
          child: {
            speed: 1.4,
            radius: 6,
            motion: 'brake',
            accel: 0.03,
            emit: {
              shape: 'aimed',
              count: 3,
              spread: 0.35,
              every: 45,
              times: 1,
              popAfter: true,
              child: { speed: 2.6, radius: 4 },
            },
          },
        },
      });
      yield 120;
    }
  };

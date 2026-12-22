import type { Motion } from '../bullets/bullet';
import { H, W } from '../config';
import { armEmitter, type EmitterSpec } from '../bullets/emitter';
import type { ShotLook } from '../bullets/shots';
import type { ScriptGen } from '../core/script';
import type { Arena } from '../stage/arena';
import type { Enemy } from './enemy';

const TAU = Math.PI * 2;

export interface ShotStyle {
  radius?: number;
  windFactor?: number;
  motion?: Motion;
  accel?: number;
  maxSpeed?: number;
  amp?: number;
  freq?: number;
  /** Where in its wave a sine shot starts (radians). */
  phase?: number;
  tint?: number;
  /** Homing: turns toward the player by up to turnRate a tick, for homeTicks ticks. */
  turnRate?: number;
  homeTicks?: number;
  /** Homes on a point this far to the side of the player. */
  homeDX?: number;
  /** Bounces off the sides, and this many times off the bottom, keeping this share of its falling speed. */
  bounciness?: number;
  bounces?: number;
  /** Ticks before it is removed (left out: it lasts until it leaves the screen). */
  life?: number;
  /** Drawn some other way than its behaviour says. */
  look?: ShotLook;
  /** Makes the shot fire bullets of its own. */
  emit?: EmitterSpec;
}

/** Enemies' own bullets are white, except escorts' (escorts.ts); reflected ones take their shield's colour instead. */
export const ENEMY_COLOR = 0xffffff;

export function fire(a: Arena, x: number, y: number, angle: number, speed: number, st: ShotStyle = {}): void {
  const b = a.pool.alloc();
  if (!b) return;
  b.x = x;
  b.y = y;
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.radius = st.radius ?? 5;
  b.windFactor = st.windFactor ?? 0.25;
  b.motion = st.motion ?? 'straight';
  b.accel = st.accel ?? 0;
  b.maxSpeed = st.maxSpeed ?? 0;
  b.amp = st.amp ?? 0;
  b.freq = st.freq ?? 0;
  b.phase = st.phase ?? 0;
  b.faction = 'enemy';
  b.tint = st.tint ?? ENEMY_COLOR;
  b.turnRate = st.turnRate ?? 0;
  b.homeTicks = st.homeTicks ?? 0;
  b.homeDX = st.homeDX ?? 0;
  b.bounciness = st.bounciness ?? 0;
  b.bounces = st.bounces ?? 0;
  b.life = st.life ?? 0;
  b.look = st.look ?? null;
  // A shot that returns flies back to where it was fired.
  if (b.motion === 'return' || b.motion === 'tide') {
    b.anchor = 'point';
    b.anchorX = x;
    b.anchorY = y;
  }
  if (st.emit) armEmitter(b, st.emit);
}

/** On screen and far enough in from the sides to be worth firing from. */
export const inView = (e: Enemy) => e.alive && e.x > 0 && e.x < W && e.y > 0 && e.y < 600;

export function angleTo(a: Arena, e: Enemy): number {
  return Math.atan2(a.player.y - e.y, a.player.x - e.x);
}

export function ring(a: Arena, e: Enemy, n: number, speed: number, offset = 0, st?: ShotStyle): void {
  for (let i = 0; i < n; i++) fire(a, e.x, e.y, offset + (i / n) * TAU, speed, st);
}

export function fan(a: Arena, e: Enemy, center: number, n: number, spread: number, speed: number, st?: ShotStyle): void {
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
  /**
   * At the player, straight down, tossed roughly sideways into the screen from the nearer
   * side, the way the enemy is moving, roughly straight up, or down at a slant to either side.
   */
  aim: 'player' | 'down' | 'inward' | 'along' | 'up' | 'slant';
  speed: number;
  /** Average ticks between shots. */
  every: number;
  /** The kind of bullet (a small plain one if left out). */
  shot?: ShotStyle;
  /**
   * Keeps the bullets apart: each is off by up to this much, either way, in its angle
   * (radians), its speed (share), and how far beside the player it homes (px).
   */
  scatter?: { angle: number; speed: number; beside: number };
}

/** Swarm defaults: a shot every ~2 s from each member. */
export const SWARM_FIRE = { speed: 2.2, every: 120 };

/** A swarm member this close to the player holds its fire, so none fires point-blank as it passes. */
const SWARM_HOLD_FIRE = 140;

const canFire = (a: Arena, e: Enemy) =>
  inView(e) && Math.hypot(a.player.x - e.x, a.player.y - e.y) > SWARM_HOLD_FIRE;

/**
 * A swarm member's attack: one shot every so often, at a steady rate, so the longer a
 * swarm lives the more it fires. Each gap is varied ±20% so a formation doesn't fire
 * in lockstep.
 */
export const swarmFire = (a: Arena, o: SwarmFireOptions) =>
  function* (e: Enemy): ScriptGen {
    yield 60 + a.rng.int(0, o.every);
    for (;;) {
      if (canFire(a, e)) {
        let angle = Math.PI / 2;
        if (o.aim === 'player') angle = angleTo(a, e);
        else if (o.aim === 'inward') {
          const slant = a.rng.range(-0.5, 0.4);
          angle = e.x < W / 2 ? slant : Math.PI - slant;
        } else if (o.aim === 'along') {
          const { x, y } = e;
          yield 1;
          angle = Math.atan2(e.y - y, e.x - x);
        } else if (o.aim === 'up') angle = -Math.PI / 2 + a.rng.range(-0.3, 0.3);
        else if (o.aim === 'slant') angle += (a.rng.next() < 0.5 ? -1 : 1) * a.rng.range(0.6, 0.95);
        const s = o.scatter;
        if (s) {
          const off = (most: number) => a.rng.range(-most, most);
          fire(a, e.x, e.y, angle + off(s.angle), o.speed * (1 + off(s.speed)), { radius: 4, ...o.shot, homeDX: off(s.beside) });
        } else fire(a, e.x, e.y, angle, o.speed, { radius: 4, ...o.shot });
      }
      yield Math.round(o.every * a.rng.range(0.8, 1.2));
    }
  };

/** Ticks before a dropped mine bursts, and the share of its speed it loses each tick. */
const MINE_FUSE = 200;
const MINE_BRAKE = 0.01;

/**
 * Drops a mine now and then: it falls, slows almost to a stop somewhere in the lower
 * part of the screen, then bursts into a ring. The bottom fills up if you stay there.
 */
export const swarmMines = (a: Arena, o: { every: number; count: number; speed: number }) =>
  function* (e: Enemy): ScriptGen {
    yield 60 + a.rng.int(0, o.every);
    for (;;) {
      if (canFire(a, e)) {
        const fall = Math.max(60, a.rng.range(H * 0.62, H - 50) - e.y);
        // The speed that covers `fall` by the time the fuse runs out, slowing all the way.
        const speed = (fall * MINE_BRAKE) / (1 - (1 - MINE_BRAKE) ** MINE_FUSE);
        fire(a, e.x, e.y, Math.PI / 2, speed, {
          radius: 9,
          windFactor: 0,
          motion: 'brake',
          accel: MINE_BRAKE,
          emit: {
            shape: 'ring',
            count: o.count,
            every: MINE_FUSE,
            times: 1,
            popAfter: true,
            child: { speed: o.speed, radius: 4 },
          },
        });
      }
      yield Math.round(o.every * a.rng.range(0.8, 1.2));
    }
  };

// ------------------------------------------------------------------ boss patterns

/** Phase 1 (Alignment shield): rings alternated with aimed triples. */
export const bossMirror = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    let off = 0;
    for (;;) {
      ring(a, e, 22, 2.1, off);
      off += 0.13;
      yield 35;
      fan(a, e, angleTo(a, e), 3, 0.3, 3.2);
      yield 35;
    }
  };

/** Phase 2 (Leverage shield): three-armed spiral, then an aimed 7-way fan. */
export const bossAmplify = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    let ang = 0;
    for (;;) {
      for (let i = 0; i < 26; i++) {
        ring(a, e, 3, 2.4, ang);
        ang += 0.17;
        yield 5;
      }
      yield 20;
      fan(a, e, angleTo(a, e), 7, 1.1, 2.8, { radius: 6 });
      yield 50;
    }
  };

/**
 * Phase 3 (burst shield): lobs shots upward that arc over and fall (boomerang),
 * carried by the wind, plus slow accelerating rings.
 */
export const bossBurst = (a: Arena) =>
  function* (e: Enemy): ScriptGen {
    yield 40;
    for (;;) {
      fan(a, e, -Math.PI / 2, 9, 2.2, 3.2, { motion: 'boomerang', accel: 0.045, windFactor: 0.8, radius: 6 });
      yield 45;
      ring(a, e, 16, 0.8, a.rng.range(0, TAU), { motion: 'accel', accel: 0.03, maxSpeed: 3.2 });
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

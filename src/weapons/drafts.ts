import type { Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { SHOTS } from '../bullets/shots';

/** Draft: how many emails you can have saved at once. Saving the last one sends them all. */
export const MAX_DRAFTS = 18;

/** An enemy a draft may be sent to. */
export interface DraftTarget {
  x: number;
  y: number;
  /** Damage it can still take. */
  left: number;
}

/** The player's saved drafts, oldest first. */
export function savedDrafts(pool: BulletPool): Bullet[] {
  return pool.active
    .slice(0, pool.count)
    .filter((b) => b.faction === 'player' && b.shot === 'draft' && b.hold > 0)
    .sort((a, b) => b.age - a.age);
}

/**
 * Sends every saved draft at once, each straight at where the enemy nearest to it is now: one
 * that moves away quickly is missed, which is Draft's weakness. An enemy that the drafts
 * already sent will finish off is passed over for the next nearest, so a full batch isn't
 * wasted on one small enemy. With no enemies they fly straight up. Returns how many were sent.
 */
export function sendDrafts(pool: BulletPool, targets: readonly DraftTarget[]): number {
  const drafts = savedDrafts(pool);
  const left = targets.map((t) => t.left);
  const { spec: { speed }, homing } = SHOTS.draft;
  for (const b of drafts) {
    b.hold = 0;
    b.homeDist = homing!.dist;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < targets.length; i++) {
      // Any enemy still to be finished off comes before those that are covered.
      const d = Math.hypot(targets[i].x - b.x, targets[i].y - b.y) + (left[i] > 0 ? 0 : 1e6);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) continue;
    left[best] -= b.power;
    const a = Math.atan2(targets[best].y - b.y, targets[best].x - b.x);
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
  }
  return drafts.length;
}

/** How far off its heading a draft still homes on an enemy (radians). */
const HOMING_ARC = Math.PI / 4;

/** Which of these a sent draft homes on: the one most nearly straight ahead of it, so that it isn't pulled off course by others on the way. */
export function draftHomesOn<T extends { x: number; y: number }>(b: Bullet, enemies: readonly T[]): T | null {
  const heading = Math.atan2(b.vy, b.vx);
  let best: T | null = null;
  let bestOff = HOMING_ARC;
  for (const e of enemies) {
    const d = Math.atan2(e.y - b.y, e.x - b.x) - heading;
    const off = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    if (off < bestOff) {
      bestOff = off;
      best = e;
    }
  }
  return best;
}

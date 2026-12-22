import type { Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { SHOTS } from '../bullets/shots';

/** Draft: how many emails you can have saved at once. Saving the last one sends them all. */
export const MAX_DRAFTS = 12;

/** An enemy a draft may be sent to. */
export interface DraftTarget {
  x: number;
  y: number;
  /** How far it moved in the last tick. */
  vx: number;
  vy: number;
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

/** The heading that meets a target moving steadily from where it is now, for a shot from (x, y). */
function lead(x: number, y: number, speed: number, t: DraftTarget): number {
  let ticks = 0;
  // Each pass aims at where the target will be after the last pass's flight time.
  for (let i = 0; i < 4; i++) ticks = Math.hypot(t.x + t.vx * ticks - x, t.y + t.vy * ticks - y) / speed;
  return Math.atan2(t.y + t.vy * ticks - y, t.x + t.vx * ticks - x);
}

/**
 * Sends every saved draft at once, each straight at the enemy nearest to it. An enemy
 * that the drafts already sent will finish off is passed over for the next nearest, so a
 * full batch isn't wasted on one small enemy. With no enemies they fly straight up.
 * Returns how many were sent.
 */
export function sendDrafts(pool: BulletPool, targets: readonly DraftTarget[]): number {
  const drafts = savedDrafts(pool);
  const left = targets.map((t) => t.left);
  const { speed } = SHOTS.draft.spec;
  for (const b of drafts) {
    b.hold = 0;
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
    const a = lead(b.x, b.y, speed, targets[best]);
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
  }
  return drafts.length;
}

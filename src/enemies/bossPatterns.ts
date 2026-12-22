import { H, W } from '../config';
import { BIG, repeat } from './escortPatterns';
import { fire } from './patterns';

/*
 * Attacks whose bullets don't come from the enemy but from the edges of the screen, or
 * right across it. These are for boss fights only: the Director's moves are built on them
 * (see bossMoves.ts).
 */

const DOWN = Math.PI / 2;

/** Width of the way through a wall, how far from you it can be, and how far apart the wall's shots are (px). */
const WALL_GAP = 160;
const WALL_REACH = 150;
const WALL_STEP = 20;

/** A wall right across the screen with one way through. It sets off slowly. */
export const wall = repeat((a, e) => {
  const edge = WALL_GAP / 2 + 20;
  const gap = Math.max(edge, Math.min(W - edge, a.player.x + a.rng.range(-WALL_REACH, WALL_REACH)));
  // Edge to edge, with nothing to slip through but the gap.
  for (let x = 0; x <= W; x += WALL_STEP) {
    if (Math.abs(x - gap) < WALL_GAP / 2) continue;
    // Never on top of a player who is up there.
    if (Math.hypot(a.player.x - x, a.player.y - e.y) < 90) continue;
    fire(a, x, e.y, DOWN, 0.3, { radius: BIG, motion: 'accel', accel: 0.016, maxSpeed: 1.8, windFactor: 0, look: 'square' });
  }
});

/** They come in slowly from just off the screen, so none springs up beside you. */
const FROM_EDGE = { radius: BIG, motion: 'accel', accel: 0.012, windFactor: 0, look: 'arrow' } as const;

/** Rows of shots that rise from below the screen, each row filling the gaps of the one before. */
export const risers = repeat(function* (a) {
  const step = 84;
  const from = a.rng.range(0, step);
  for (const shift of [0, step / 2]) {
    for (let x = (from + shift) % step; x < W; x += step) fire(a, x, H + 12, -DOWN, 0.4, { ...FROM_EDGE, maxSpeed: 1.7 });
    yield 70;
  }
});

/** Rows of shots that fly in from the left and then the right, down the whole height, each side between the other's rows. */
export const crossfire = repeat(function* (a) {
  const step = 84;
  const from = 90 + a.rng.range(0, step);
  const first = a.rng.next() < 0.5 ? -1 : 1;
  for (const side of [first, -first]) {
    for (let y = from + (side === first ? 0 : step / 2); y < H; y += step) {
      fire(a, side < 0 ? -12 : W + 12, y, side < 0 ? 0 : Math.PI, 0.4, { ...FROM_EDGE, maxSpeed: 1.9 });
    }
    yield 65;
  }
});

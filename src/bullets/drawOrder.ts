import type { Bullet } from './bullet';

/**
 * Puts bullets in the order they are drawn: bigger ones first, so that they never hide a smaller
 * one, and of the same size the oldest first, so that two that overlap don't swap places.
 */
export function drawOrder(a: Bullet, b: Bullet): number {
  return b.radius - a.radius || b.age - a.age || a.id - b.id;
}

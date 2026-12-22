import type { Graphics } from 'pixi.js';

/** The game's typeface (bundled; loaded before the game starts, see main.ts). */
export const FONT = "'Chakra Petch', 'Segoe UI', system-ui, sans-serif";

/** Width of an ordinary neon line (px). */
export const NEON_LINE = 1.8;
/** How far a neon line's core is lightened toward white, and how wide it is. */
const CORE_LIGHT = 0.45;
const CORE_WIDTH = 0.42;

/** Two colours mixed: `a` at k = 0, `b` at k = 1. */
export function mix(a: number, b: number, k: number): number {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return channel(16) | channel(8) | channel(0);
}

/**
 * Strokes a path as a neon line: the colour, then a thin paler core. The glow round it
 * comes from Bloom. `path` is called once per stroke, to draw the path into `g`.
 */
export function neon(g: Graphics, path: (g: Graphics) => void, color: number, alpha = 1, width = NEON_LINE): void {
  path(g);
  g.stroke({ width, color, alpha, cap: 'round', join: 'round' });
  path(g);
  g.stroke({ width: width * CORE_WIDTH, color: mix(color, 0xffffff, CORE_LIGHT), alpha, cap: 'round', join: 'round' });
}

const SHIP = 0x7fd8ff;

/** The player's ship: a small wireframe arrowhead. */
export function drawPlayerShip(g: Graphics): void {
  g.clear();
  const hull = [0, -14, 10, 10, 0, 5, -10, 10];
  g.poly(hull).fill({ color: 0x000000, alpha: 0.6 });
  neon(g, (p) => p.moveTo(0, -14).lineTo(0, 5), SHIP, 0.7, 1);
  neon(g, (p) => p.poly(hull), SHIP);
}

/** An envelope in outline: the enemy itself. Centred on (0, 0). */
export function drawEnvelope(g: Graphics, w: number, h: number, color: number): void {
  const x = w / 2;
  const y = h / 2;
  const line = w > 40 ? NEON_LINE : 1.3;
  g.clear();
  g.rect(-x, -y, w, h).fill({ color: 0x000000, alpha: 0.55 });
  neon(g, (p) => p.rect(-x, -y, w, h), color, 1, line);
  // Flap: a V from the top corners to just below the middle.
  neon(g, (p) => p.moveTo(-x, -y).lineTo(0, h * 0.1).lineTo(x, -y), color, 1, line);
}

/** A heart in outline, about 16 px wide, centred on (x, y). */
export function heartPath(g: Graphics, x: number, y: number): void {
  g.moveTo(x, y + 6)
    .bezierCurveTo(x - 13, y - 3, x - 5, y - 10, x, y - 3)
    .bezierCurveTo(x + 5, y - 10, x + 13, y - 3, x, y + 6);
}

export function drawHitbox(g: Graphics, r: number): void {
  g.clear();
  g.circle(0, 0, r + 2).fill({ color: 0xffffff, alpha: 0.35 });
  g.circle(0, 0, r).fill(0xffffff).stroke({ width: 1, color: 0xff3b6b });
}

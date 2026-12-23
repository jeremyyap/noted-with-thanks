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

/** The colour `c` darkened: each channel times k. */
export const shade = (c: number, k: number): number => mix(0, c, k);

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

/**
 * A plastic cup of bubble tea, `h` px high with its straw: another skin's enemy. Centred on (0, 0).
 * A small one has fewer pearls, so they can still be told apart.
 */
export function drawCup(g: Graphics, h: number, color: number): void {
  const line = h > 50 ? NEON_LINE : 1.3;
  const top = -h * 0.24;
  const bottom = h / 2;
  /** Half the cup's width at a height. */
  const half = (y: number) => h * (0.33 - (0.1 * (y - top)) / (bottom - top));
  /** The cup's inside from a height down. */
  const cup = (y: number) => [-half(y), y, half(y), y, half(bottom), bottom, -half(bottom), bottom];
  const tea = top + h * 0.14;
  g.clear();
  g.poly(cup(top)).fill({ color: 0x000000, alpha: 0.55 });
  g.poly(cup(tea)).fill({ color, alpha: 0.38 });
  // The straw, through the lid.
  neon(g, (p) => p.moveTo(h * 0.02, top).lineTo(h * 0.14, -h / 2), color, 1, line * 1.5);
  neon(g, (p) => p.poly(cup(top)), color, 1, line);
  neon(g, (p) => p.moveTo(-half(top) - h * 0.05, top).lineTo(half(top) + h * 0.05, top), color, 1, line * 1.3);
  // Pearls, heaped at the bottom.
  const r = h * (h < 24 ? 0.075 : 0.06);
  const rows = h < 24 ? [2, 1] : [3, 4, 2];
  rows.forEach((n, row) => {
    const y = bottom - line - r * (1.2 + row * 1.9);
    for (let i = 0; i < n; i++) g.circle((i - (n - 1) / 2) * r * 2.3, y, r).fill(mix(color, 0xffffff, 0.35));
  });
}

/** A spreadsheet, `w` px wide: another skin's enemy. Centred on (0, 0). A small one has fewer cells. */
export function drawSheet(g: Graphics, w: number, color: number): void {
  const line = w > 40 ? NEON_LINE : 1.3;
  const [cols, rows] = w < 20 ? [2, 3] : w > 40 ? [4, 6] : [3, 4];
  const h = w * 0.84;
  const [x, y, cw, ch] = [-w / 2, -h / 2, w / cols, h / rows];
  g.clear();
  g.rect(x, y, w, h).fill({ color: 0x000000, alpha: 0.55 });
  // The header row, and a cell someone has highlighted.
  g.rect(x, y, w, ch).fill({ color, alpha: 0.6 });
  g.rect(x + cw * (cols - 1), y + ch * (rows - 2), cw, ch).fill({ color, alpha: 0.4 });
  for (let i = 1; i < cols; i++) g.moveTo(x + cw * i, y).lineTo(x + cw * i, y + h);
  for (let i = 1; i < rows; i++) g.moveTo(x, y + ch * i).lineTo(x + w, y + ch * i);
  g.stroke({ width: line * 0.6, color, alpha: 0.75 });
  neon(g, (p) => p.rect(x, y, w, h), color, 1, line);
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

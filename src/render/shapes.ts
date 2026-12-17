import { Graphics } from 'pixi.js';

/** The player's ship: a small arrowhead, plus the hitbox dot shown in focus mode. */
export function drawPlayerShip(g: Graphics): void {
  g.clear();
  g.poly([0, -14, 10, 10, 0, 5, -10, 10]).fill(0x7fd8ff).stroke({ width: 1.5, color: 0xd6f4ff });
  g.poly([0, -6, 4, 6, -4, 6]).fill(0x1b4a6b);
}

/** An envelope icon: the enemy itself. Centred on (0, 0). */
export function drawEnvelope(g: Graphics, w: number, h: number): void {
  const x = -w / 2;
  const y = -h / 2;
  const line = Math.max(1.5, w / 22);
  g.clear();
  g.roundRect(x, y, w, h, Math.max(2, w / 14)).fill(0xeef2fa).stroke({ width: line, color: 0x8a93ad });
  // Flap: a V from the top corners to just below the middle.
  g.moveTo(x + line, y + line)
    .lineTo(0, y + h * 0.58)
    .lineTo(x + w - line, y + line)
    .stroke({ width: line, color: 0x5d6680, join: 'round', cap: 'round' });
}

export function drawHitbox(g: Graphics, r: number): void {
  g.clear();
  g.circle(0, 0, r + 2).fill({ color: 0xffffff, alpha: 0.35 });
  g.circle(0, 0, r).fill(0xffffff).stroke({ width: 1, color: 0xff3b6b });
}

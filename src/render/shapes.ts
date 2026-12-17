import { Graphics } from 'pixi.js';

/** The player's ship: a small arrowhead, plus the hitbox dot shown in focus mode. */
export function drawPlayerShip(g: Graphics): void {
  g.clear();
  g.poly([0, -14, 10, 10, 0, 5, -10, 10]).fill(0x7fd8ff).stroke({ width: 1.5, color: 0xd6f4ff });
  g.poly([0, -6, 4, 6, -4, 6]).fill(0x1b4a6b);
}

export function drawHitbox(g: Graphics, r: number): void {
  g.clear();
  g.circle(0, 0, r + 2).fill({ color: 0xffffff, alpha: 0.35 });
  g.circle(0, 0, r).fill(0xffffff).stroke({ width: 1, color: 0xff3b6b });
}

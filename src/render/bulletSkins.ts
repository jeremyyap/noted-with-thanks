import type { Graphics } from 'pixi.js';
import type { ShotLook } from '../bullets/shots';
import type { Skin } from '../run/skins';
import { shade } from './shapes';

/** The dark edge outside the hitbox (radii), as orbs have, so a bullet stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/** Draws a bullet whose hitbox is the circle. `alpha`: below 1 for the player's own, which are see-through and have no dark edge. */
type Draw = (g: Graphics, x: number, y: number, r: number, tint: number, alpha: number) => void;

/** How a skin draws bullets in place of the orb. */
export interface BulletSkin {
  /** An ordinary bullet. */
  plain: Draw;
  /** One with room inside for the mark that tells what kind it is. */
  frame: Draw;
  /** The colour of that room, as a share of the bullet's. */
  inside: number;
  /** The mark that is an ordinary bullet in this skin. */
  same: ShotLook;
}

const edge: Draw = (g, x, y, r, _tint, alpha) => {
  if (alpha === 1) g.circle(x, y, r * (1 + EDGE_WIDTH)).fill(EDGE);
};

/** Width of a bubble's bright rim (radii), and how dark it is inside. */
const RIM = 0.24;
const BUBBLE_INSIDE = 0.55;

const bubble: Draw = (g, x, y, r, tint, alpha) => {
  edge(g, x, y, r, tint, alpha);
  g.circle(x, y, r * (1 - RIM / 2)).fill({ color: shade(tint, BUBBLE_INSIDE), alpha });
  g.circle(x, y, r * (1 - RIM / 2)).stroke({ width: r * RIM, color: tint, alpha });
};

/** A pie chart's slices, clockwise from the top: share of the pie, and shade. The largest is the bullet's own colour. */
const SLICES = [
  { share: 0.27, k: 0.45 },
  { share: 0.18, k: 0.7 },
  { share: 0.55, k: 1 },
];
/** How dark the hole of a doughnut chart is, and its radius (radii). */
const HOLE = 0.3;
const HOLE_R = 0.64;

const pie: Draw = (g, x, y, r, tint, alpha) => {
  edge(g, x, y, r, tint, alpha);
  let from = -Math.PI / 2;
  for (const { share, k } of SLICES) {
    const to = from + share * Math.PI * 2;
    g.moveTo(x, y).arc(x, y, r, from, to).closePath().fill({ color: shade(tint, k), alpha });
    from = to;
  }
};

export const BULLET_SKINS: Record<Exclude<Skin['bullet'], 'orb'>, BulletSkin> = {
  bubble: {
    plain(g, x, y, r, tint, alpha) {
      bubble(g, x, y, r, tint, alpha);
      // The light it catches.
      g.ellipse(x - r * 0.3, y - r * 0.36, r * 0.25, r * 0.18).fill({ color: tint, alpha });
    },
    frame: bubble,
    inside: BUBBLE_INSIDE,
    same: 'bubble',
  },
  pie: {
    plain: pie,
    // A doughnut chart.
    frame(g, x, y, r, tint, alpha) {
      pie(g, x, y, r, tint, alpha);
      g.circle(x, y, r * HOLE_R).fill({ color: shade(tint, HOLE), alpha });
    },
    inside: HOLE,
    same: 'pie',
  },
};

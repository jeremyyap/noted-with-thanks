import type { Graphics } from 'pixi.js';
import type { Skin } from '../run/skins';
import { shade } from './shapes';

/** The dark edge outside the hitbox (radii), as orbs have, so a bullet stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/** Draws a bullet whose hitbox is the circle, in white and greys, to be tinted. */
type Draw = (g: Graphics, x: number, y: number, r: number) => void;

const WHITE = 0xffffff;

const edge: Draw = (g, x, y, r) => g.circle(x, y, r * (1 + EDGE_WIDTH)).fill(EDGE);

/** Width of a bubble's bright rim (radii), and how dark it is inside. */
const RIM = 0.24;
const BUBBLE_INSIDE = 0.55;

/** A pie chart's slices, clockwise from the top: share of the pie, and shade. The largest is the bullet's own colour. */
const SLICES = [
  { share: 0.27, k: 0.45 },
  { share: 0.18, k: 0.7 },
  { share: 0.55, k: 1 },
];

/**
 * How a skin draws plain bullets in place of the orb. Those with a look of their own keep it in
 * every skin: marks such as bricks looked odd inside a bubble (playtest).
 */
export const BULLET_SKINS: Record<Exclude<Skin['bullet'], 'orb'>, Draw> = {
  bubble(g, x, y, r) {
    edge(g, x, y, r);
    const middle = r * (1 - RIM / 2);
    g.circle(x, y, middle).fill(shade(WHITE, BUBBLE_INSIDE));
    g.circle(x, y, middle).stroke({ width: r * RIM, color: WHITE });
    // The light it catches.
    g.ellipse(x - r * 0.3, y - r * 0.36, r * 0.25, r * 0.18).fill(WHITE);
  },
  pie(g, x, y, r) {
    edge(g, x, y, r);
    let from = -Math.PI / 2;
    for (const { share, k } of SLICES) {
      const to = from + share * Math.PI * 2;
      g.moveTo(x, y).arc(x, y, r, from, to).closePath().fill(shade(WHITE, k));
      from = to;
    }
  },
};

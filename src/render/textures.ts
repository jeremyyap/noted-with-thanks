import { FillGradient, Graphics, Renderer, Texture } from 'pixi.js';
import { BULLET_SKINS } from './bulletSkins';

/** Texture radius in px. Bullets scale these by radius / TEX_R. */
export const TEX_R = 16;
/** Width of the dark edge round each bullet, outside its hitbox (at texture size). */
const EDGE = 3.5;
/** Radius of the glow texture. */
export const GLOW_R = 32;
/** Length of the grid line texture. */
export const LINE_LENGTH = 16;

export interface Textures {
  orb: Texture;
  /** What other skins have in place of the orb. */
  bubble: Texture;
  pie: Texture;
  /** A plain disc, without the orb's dark edge. */
  dot: Texture;
  /** A soft round glow, drawn behind bullets. */
  glow: Texture;
  /** A piece of grid line: a thin core in a faint halo. */
  line: Texture;
}

/** Builds every texture once from code; there are no image assets. */
export function makeTextures(renderer: Renderer): Textures {
  // A plain orb: a white disc (tinted per bullet) the size of the hitbox, on a dark edge
  // that keeps it clear of the glow behind.
  const orb = new Graphics()
    .circle(0, 0, TEX_R + EDGE)
    .fill(0x05060c)
    .circle(0, 0, TEX_R)
    .fill(0xffffff);
  const skinned = (skin: keyof typeof BULLET_SKINS) => {
    const g = new Graphics();
    BULLET_SKINS[skin].plain(g, 0, 0, TEX_R, 0xffffff, 1);
    return g;
  };
  const dot = new Graphics().circle(0, 0, TEX_R).fill(0xffffff);
  const fade = new FillGradient({
    type: 'radial',
    colorStops: [
      { offset: 0, color: 'rgba(255,255,255,0.75)' },
      { offset: 0.4, color: 'rgba(255,255,255,0.28)' },
      { offset: 1, color: 'rgba(255,255,255,0)' },
    ],
  });
  const glow = new Graphics().circle(0, 0, GLOW_R).fill(fade);
  const line = new Graphics()
    .rect(0, 0, LINE_LENGTH, 5)
    .fill({ color: 0xffffff, alpha: 0.12 })
    .rect(0, 1.5, LINE_LENGTH, 2)
    .fill({ color: 0xffffff, alpha: 0.2 })
    .rect(0, 2, LINE_LENGTH, 1)
    .fill(0xffffff);
  const make = (g: Graphics) => {
    const t = renderer.generateTexture({ target: g, resolution: 2, antialias: true });
    g.destroy();
    return t;
  };
  return { orb: make(orb), bubble: make(skinned('bubble')), pie: make(skinned('pie')), dot: make(dot), glow: make(glow), line: make(line) };
}

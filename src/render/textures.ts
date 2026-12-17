import { Graphics, Renderer, Texture } from 'pixi.js';

/** Texture radius in px. Bullets scale these by radius / TEX_R. */
export const TEX_R = 16;

export interface Textures {
  orb: Texture;
  streak: Texture;
}

/** Builds every texture once from code; there are no image assets. */
export function makeTextures(renderer: Renderer): Textures {
  // A plain orb: white fill (tinted per bullet) with a thin dark rim for contrast.
  const orb = new Graphics()
    .circle(TEX_R, TEX_R, TEX_R)
    .fill(0x1a1d26)
    .circle(TEX_R, TEX_R, TEX_R - 2.5)
    .fill(0xffffff);
  const streak = new Graphics().rect(0, 0, 10, 1.5).fill(0xffffff);
  const make = (g: Graphics) => {
    const t = renderer.generateTexture({ target: g, resolution: 2, antialias: true });
    g.destroy();
    return t;
  };
  return { orb: make(orb), streak: make(streak) };
}

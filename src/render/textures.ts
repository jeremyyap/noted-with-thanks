import { Graphics, Renderer, Texture } from 'pixi.js';

/** Texture radius in px. Bullets scale these by radius / TEX_R. */
export const TEX_R = 16;

export interface Textures {
  core: Texture;
  ring: Texture;
  streak: Texture;
}

/** Builds every texture once from code; there are no image assets. */
export function makeTextures(renderer: Renderer): Textures {
  const core = new Graphics()
    .circle(TEX_R, TEX_R, TEX_R)
    .fill({ color: 0xffffff, alpha: 0.35 })
    .circle(TEX_R, TEX_R, TEX_R - 3)
    .fill(0xffffff);
  const ring = new Graphics().circle(TEX_R, TEX_R, TEX_R - 2.5).stroke({ width: 5, color: 0xffffff });
  const streak = new Graphics().rect(0, 0, 10, 1.5).fill(0xffffff);
  const make = (g: Graphics) => {
    const t = renderer.generateTexture({ target: g, resolution: 2, antialias: true });
    g.destroy();
    return t;
  };
  return { core: make(core), ring: make(ring), streak: make(streak) };
}

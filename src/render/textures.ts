import { FillGradient, Graphics, Renderer, Texture } from 'pixi.js';

/** Radius of the disc, in px. */
export const TEX_R = 16;
/** Radius of the glow texture. */
export const GLOW_R = 32;
/** Length of the grid line texture. */
export const LINE_LENGTH = 16;

export interface Textures {
  /** A plain disc. */
  dot: Texture;
  /** A soft round glow, drawn behind bullets. */
  glow: Texture;
  /** A piece of grid line: a thin core in a faint halo. */
  line: Texture;
}

/** Builds every texture once from code; there are no image assets. */
export function makeTextures(renderer: Renderer): Textures {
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
  return { dot: make(dot), glow: make(glow), line: make(line) };
}

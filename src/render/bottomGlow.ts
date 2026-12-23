import { FillGradient, Graphics } from 'pixi.js';
import { H, W } from '../config';
import { SHIELDS } from '../shields/shields';

/** How far up the screen it reaches (px). */
const HEIGHT = 50;
/** Share of full brightness gained or lost each tick: half a second to fade in or out. */
const FADE = 1 / 30;

/**
 * An orange glow along the bottom of the screen while a Disruption shield is out: a
 * warning that its pushback comes back in from there. It fades off quickly, so the
 * bullets above it stay easy to see (playtest).
 */
export class BottomGlow {
  readonly view = new Graphics();
  /** How bright it is (0–1). */
  level = 0;

  constructor() {
    const { color } = SHIELDS.disruption;
    const at = (offset: number, alpha: number) => ({
      offset,
      color: `rgba(${color >> 16},${(color >> 8) & 255},${color & 255},${alpha})`,
    });
    const fade = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [at(0, 0), at(0.4, 0.04), at(0.7, 0.13), at(0.88, 0.24), at(1, 0.4)],
    });
    this.view.rect(0, H - HEIGHT, W, HEIGHT).fill(fade);
    this.view.rect(0, H - 2, W, 2).fill({ color, alpha: 0.9 });
    this.view.blendMode = 'add';
    this.view.alpha = 0;
  }

  reset(): void {
    this.level = 0;
  }

  step(on: boolean): void {
    this.level = Math.max(0, Math.min(1, this.level + (on ? FADE : -FADE)));
  }

  draw(): void {
    this.view.alpha = this.level;
    this.view.visible = this.level > 0;
  }
}

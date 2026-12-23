import { Container, FillGradient, Graphics } from 'pixi.js';
import { H, W } from '../config';
import type { Enemy } from '../enemies/enemy';
import { SHIELDS } from '../shields/shields';

/** How far it reaches to each side of the boss's centre: a little past its shield (px). */
const REACH = 62;
/** How far up the screen it reaches (px). */
const HEIGHT = 34;
/** Share of full brightness gained or lost each tick: half a second to fade in or out. */
const FADE = 1 / 30;

/** Half an oval on the bottom edge, strongest in the middle and fading out: `stops` are alphas from the centre out. */
function spot(rgb: string, stops: readonly [number, number][]): Graphics {
  const fill = new FillGradient({
    type: 'radial',
    colorStops: stops.map(([offset, alpha]) => ({ offset, color: `rgba(${rgb},${alpha})` })),
  });
  // Its lower half is off the screen.
  const g = new Graphics().circle(0, 0, REACH).fill(fill);
  g.scale.y = HEIGHT / REACH;
  return g;
}

/**
 * Shows where the boss is from side to side, on the bottom edge under it, so you can aim
 * while watching the bullets round your ship. A glow in its shield's colour; where the edge
 * already glows orange (BottomGlow), a shadow in that instead.
 */
export class BossMarker {
  readonly view = new Container();
  private glow = spot('255,255,255', [[0, 0.6], [0.3, 0.34], [0.65, 0.1], [1, 0]]);
  private shadow = spot('4,6,15', [[0, 1], [0.45, 0.95], [0.75, 0.5], [1, 0]]);
  private level = 0;

  constructor() {
    this.glow.blendMode = 'add';
    this.view.addChild(this.glow, this.shadow);
    this.view.y = H;
    this.view.visible = false;
  }

  reset(): void {
    this.level = 0;
  }

  step(enemies: readonly Enemy[]): void {
    const boss = enemies.find((e) => e.kind === 'boss' && e.alive);
    this.level = Math.max(0, Math.min(1, this.level + (boss ? FADE : -FADE)));
    // Once it's beaten, the marker fades out where it was.
    if (!boss) return;
    this.view.x = Math.max(0, Math.min(W, boss.x));
    this.glow.tint = SHIELDS[boss.shield.type].color;
  }

  /** `orange` is how bright the orange glow is (0–1): the marker turns from glow to shadow with it. */
  draw(orange: number): void {
    this.view.visible = this.level > 0;
    this.glow.alpha = this.level * (1 - orange);
    this.shadow.alpha = this.level * orange;
  }
}

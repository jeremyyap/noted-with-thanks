import { Container, Text } from 'pixi.js';
import type { BulletPool } from './bullets/pool';
import { H, W } from './config';
import { ENEMY_COLOR } from './enemies/patterns';

export interface DebugStats {
  fps: number;
  tickMs: number;
  lines: string[];
}

/** F3 overlay: FPS, tick cost, counts. */
export class DebugOverlay {
  enabled = false;
  readonly view = new Container();
  private text = new Text({
    text: '',
    style: { fontFamily: 'monospace', fontSize: 11, fill: 0x9cff9c, lineHeight: 13 },
  });
  private frames = 0;

  constructor() {
    this.text.position.set(22, 124);
    this.view.addChild(this.text);
    this.view.visible = false;
  }

  toggle(): void {
    this.enabled = !this.enabled;
    this.view.visible = this.enabled;
  }

  /** Refreshes text every 10 frames so Text isn't re-rasterised each frame. */
  update(stats: DebugStats): void {
    if (!this.enabled) return;
    if (this.frames++ % 10 !== 0) return;
    this.text.text = [
      `fps ${stats.fps.toFixed(0)}  tick ${stats.tickMs.toFixed(2)}ms`,
      ...stats.lines,
    ].join('\n');
  }
}

/** Spawns 2500 slow enemy bullets in rings to test rendering throughput. */
export function stress(pool: BulletPool): void {
  for (let ring = 0; ring < 25; ring++) {
    for (let k = 0; k < 100; k++) {
      const b = pool.alloc();
      if (!b) return;
      const a = (k / 100) * Math.PI * 2 + ring * 0.05;
      const s = 0.6 + ring * 0.04;
      b.x = W / 2;
      b.y = H / 3;
      b.vx = Math.cos(a) * s;
      b.vy = Math.sin(a) * s;
      b.tint = ENEMY_COLOR;
    }
  }
}

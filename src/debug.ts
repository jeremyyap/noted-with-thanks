import { Container, Graphics, Text } from 'pixi.js';

export interface DebugStats {
  fps: number;
  tickMs: number;
  lines: string[];
}

/** F3 overlay: FPS, tick cost, counts, plus a Graphics layer for hitboxes. */
export class DebugOverlay {
  enabled = false;
  readonly view = new Container();
  readonly shapes = new Graphics();
  private text = new Text({
    text: '',
    style: { fontFamily: 'monospace', fontSize: 11, fill: 0x9cff9c, lineHeight: 13 },
  });
  private frames = 0;

  constructor() {
    this.text.position.set(22, 124);
    this.view.addChild(this.shapes, this.text);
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

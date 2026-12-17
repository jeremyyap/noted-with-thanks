import { Graphics } from 'pixi.js';

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  len: number;
  color: number;
  width: number;
}

const MAX = 96;

/** Expanding, fading rings: hit sparks, shield breaks, bursts, player hits. */
export class Effects {
  readonly view = new Graphics();
  private rings: Ring[] = [];

  ring(x: number, y: number, r0: number, r1: number, len: number, color: number, width = 2): void {
    if (this.rings.length >= MAX) this.rings.shift();
    this.rings.push({ x, y, r0, r1, t: 0, len, color, width });
  }

  clear(): void {
    this.rings.length = 0;
  }

  step(): void {
    for (const r of this.rings) r.t++;
    this.rings = this.rings.filter((r) => r.t < r.len);
  }

  draw(): void {
    const g = this.view.clear();
    for (const r of this.rings) {
      const k = r.t / r.len;
      const e = 1 - (1 - k) * (1 - k);
      g.circle(r.x, r.y, r.r0 + (r.r1 - r.r0) * e).stroke({ width: r.width * (1 - k * 0.5), color: r.color, alpha: 1 - k });
    }
  }
}

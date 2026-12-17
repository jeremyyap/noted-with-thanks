import type { Vec } from '../bullets/motion';

/**
 * Global wind. Changes are ramped so bullets visibly swing over rather than snap.
 * Gusts add a short-lived extra push on top of the base wind.
 */
export class Wind implements Vec {
  x = 0;
  y = 0;
  private baseX = 0;
  private baseY = 0;
  private fromX = 0;
  private fromY = 0;
  private toX = 0;
  private toY = 0;
  private rampT = 0;
  private rampLen = 0;
  private gustX = 0;
  private gustT = 0;
  private gustLen = 0;

  /** Ease toward a new wind over rampTicks. */
  set(x: number, y = 0, rampTicks = 90): void {
    this.fromX = this.baseX;
    this.fromY = this.baseY;
    this.toX = x;
    this.toY = y;
    this.rampT = 0;
    this.rampLen = Math.max(1, rampTicks);
  }

  /** A sideways gust that rises and falls over `ticks`. */
  gust(strength: number, ticks = 60): void {
    this.gustX = strength;
    this.gustT = 0;
    this.gustLen = ticks;
  }

  reset(): void {
    this.x = this.y = this.baseX = this.baseY = this.toX = this.toY = 0;
    this.rampLen = this.rampT = this.gustLen = this.gustT = 0;
  }

  step(): void {
    if (this.rampT < this.rampLen) {
      this.rampT++;
      const t = this.rampT / this.rampLen;
      const e = t * t * (3 - 2 * t);
      this.baseX = this.fromX + (this.toX - this.fromX) * e;
      this.baseY = this.fromY + (this.toY - this.fromY) * e;
    }
    let g = 0;
    if (this.gustT < this.gustLen) {
      this.gustT++;
      g = this.gustX * Math.sin((this.gustT / this.gustLen) * Math.PI);
    }
    this.x = this.baseX + g;
    this.y = this.baseY;
  }
}

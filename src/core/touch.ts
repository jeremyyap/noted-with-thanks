/**
 * Touch input on the playfield, read once per simulation tick like the keyboard.
 *
 * - Drag anywhere: the ship moves as far as your finger does (relative, so your finger
 *   never covers the ship). Firing is the weapon buttons' job (ui/touchControls.ts).
 * - A tap (short, barely moving): starts, retries and resumes.
 *
 * Mouse input is ignored: on a computer the keyboard plays.
 */
export interface Tap {
  x: number;
  y: number;
}

/** A touch shorter than this, moving less than TAP_SLOP, is a tap. */
const TAP_MS = 250;
export const TAP_SLOP = 10;

export class Touch {
  private points = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; button: boolean }>();
  private dx = 0;
  private dy = 0;
  private queuedTaps: Tap[] = [];
  /** This tick's drag (playfield units) and taps. */
  moveX = 0;
  moveY = 0;
  taps: Tap[] = [];
  /** Whether a touch has ever been seen: the page then shows touch hints. */
  used = false;

  /**
   * @param el the element that takes touches: the playfield and the margin around it,
   *   so you can steer from below the playfield without covering it
   * @param field the playfield's canvas, for converting to playfield units
   * @param width the playfield's width in its own units
   */
  constructor(
    private el: HTMLElement,
    private field: () => HTMLElement,
    private width: number,
  ) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e, true));
    el.addEventListener('pointercancel', (e) => this.up(e, false));
  }

  beginTick(): void {
    this.moveX = this.dx;
    this.moveY = this.dy;
    this.dx = this.dy = 0;
    this.taps = this.queuedTaps;
    this.queuedTaps = [];
  }

  /** Playfield units per CSS pixel (changes when the window is resized). */
  private scale(): number {
    return this.width / (this.field().getBoundingClientRect().width || 1);
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return;
    // Buttons handle their own touches. One marked data-drag (pause) handles taps, but a drag from it still steers.
    const button = (e.target as Element).closest?.('button');
    if (button && !('drag' in button.dataset)) return;
    this.used = true;
    if (!button) this.el.setPointerCapture?.(e.pointerId);
    this.points.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), button: !!button });
    e.preventDefault();
  }

  private move(e: PointerEvent): void {
    const p = this.points.get(e.pointerId);
    if (!p) return;
    // Only the first finger steers.
    if (e.pointerId === this.points.keys().next().value) {
      const s = this.scale();
      this.dx += (e.clientX - p.x) * s;
      this.dy += (e.clientY - p.y) * s;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  }

  private up(e: PointerEvent, ended: boolean): void {
    const p = this.points.get(e.pointerId);
    if (!p) return;
    this.points.delete(e.pointerId);
    const quick = performance.now() - p.t0 < TAP_MS;
    const still = Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < TAP_SLOP;
    if (ended && quick && still && !p.button) {
      const r = this.field().getBoundingClientRect();
      const s = this.scale();
      this.queuedTaps.push({ x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s });
    }
  }
}

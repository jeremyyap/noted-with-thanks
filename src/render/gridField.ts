import { H, W } from '../config';

/** Distance between the grid's points (px). Rows are one apart, columns two: a cell is 40 × 20. */
export const GRID_GAP = 20;
export const CELL_W = GRID_GAP * 2;
export const GRID_COLS = W / GRID_GAP + 1;
export const GRID_ROWS = H / GRID_GAP + 1;

/** The grid lines' own colour: dim, so Blitz's blue-violet pushback stands out from it. */
const BASE = { r: 0x40, g: 0x4c, b: 0x98, alpha: 0.55 };

/** How strongly a point is pulled back to rest, evened out with its neighbours, and slowed. */
const SPRING = 0.05;
const TENSION = 0.16;
const DAMPING = 0.9;

/** A shockwave: how fast its front moves (px a tick), how thick it is, and how long it lasts. */
const WAVE_SPEED = 5;
const WAVE_WIDTH = 22;
const WAVE_TICKS = 40;
/** The last ticks of a wave, over which it fades. */
const WAVE_FADE = 20;
const MAX_WAVES = 24;

/** Something that bends the grid and colours the lines near it. */
export interface Pull {
  x: number;
  y: number;
  /** How far it reaches (px). */
  reach: number;
  /** Above 0 pulls the grid in, below 0 pushes it away. */
  force: number;
  color: number;
}

interface Wave {
  x: number;
  y: number;
  r: number;
  force: number;
  left: number;
}

/**
 * The background's points on springs: enemies pull them in, the ship and shockwaves
 * push them away. Only for show; it never affects play.
 */
export class GridField {
  /** Each point's offset from where it rests (px). */
  readonly ox = new Float32Array(GRID_COLS * GRID_ROWS);
  readonly oy = new Float32Array(GRID_COLS * GRID_ROWS);
  /** Each point's colour (0xrrggbb) and alpha. */
  readonly color = new Uint32Array(GRID_COLS * GRID_ROWS);
  readonly alpha = new Float32Array(GRID_COLS * GRID_ROWS);
  private vx = new Float32Array(GRID_COLS * GRID_ROWS);
  private vy = new Float32Array(GRID_COLS * GRID_ROWS);
  private waves: Wave[] = [];

  constructor() {
    this.reset();
  }

  reset(): void {
    for (const a of [this.ox, this.oy, this.vx, this.vy]) a.fill(0);
    this.color.fill((BASE.r << 16) | (BASE.g << 8) | BASE.b);
    this.alpha.fill(BASE.alpha);
    this.waves.length = 0;
  }

  /** Starts a shockwave spreading from (x, y). */
  push(x: number, y: number, force: number): void {
    if (this.waves.length >= MAX_WAVES) this.waves.shift();
    this.waves.push({ x, y, r: 0, force, left: WAVE_TICKS });
  }

  step(pulls: readonly Pull[]): void {
    for (const w of this.waves) {
      w.r += WAVE_SPEED;
      w.left--;
    }
    this.waves = this.waves.filter((w) => w.left > 0);
    const { ox, oy, vx, vy } = this;
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const n = row * GRID_COLS + col;
        const x = col * GRID_GAP + ox[n];
        const y = row * GRID_GAP + oy[n];
        let fx = -ox[n] * SPRING;
        let fy = -oy[n] * SPRING;
        let { r, g, b, alpha } = BASE;
        for (const p of pulls) {
          const dx = p.x - x;
          const dy = p.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= p.reach * p.reach) continue;
          const d = Math.sqrt(d2);
          const near = 1 - d / p.reach;
          // Colour: the closer, the more of it.
          const k = Math.min(1, near * 1.3) * 0.85;
          r += (((p.color >> 16) & 255) - r) * k;
          g += (((p.color >> 8) & 255) - g) * k;
          b += ((p.color & 255) - b) * k;
          alpha += (0.8 - alpha) * k;
          if (d < 1) continue;
          // Eased off at the very centre, where the direction flips.
          const f = (p.force * near * Math.min(1, d / 18)) / d;
          fx += dx * f;
          fy += dy * f;
        }
        for (const w of this.waves) {
          const dx = x - w.x;
          const dy = y - w.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const off = Math.abs(d - w.r);
          if (off >= WAVE_WIDTH) continue;
          const f = (w.force * (1 - off / WAVE_WIDTH) * Math.min(1, w.left / WAVE_FADE)) / d;
          fx += dx * f;
          fy += dy * f;
        }
        // Toward the average of its neighbours, so a bend spreads.
        let sx = 0;
        let sy = 0;
        let count = 0;
        const add = (m: number) => {
          sx += ox[m];
          sy += oy[m];
          count++;
        };
        if (col > 0) add(n - 1);
        if (col < GRID_COLS - 1) add(n + 1);
        if (row > 0) add(n - GRID_COLS);
        if (row < GRID_ROWS - 1) add(n + GRID_COLS);
        fx += (sx / count - ox[n]) * TENSION;
        fy += (sy / count - oy[n]) * TENSION;
        vx[n] = (vx[n] + fx) * DAMPING;
        vy[n] = (vy[n] + fy) * DAMPING;
        this.color[n] = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
        this.alpha[n] = alpha;
      }
    }
    for (let n = 0; n < ox.length; n++) {
      ox[n] += vx[n];
      oy[n] += vy[n];
    }
  }
}

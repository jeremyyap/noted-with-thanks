import { Container, Graphics, Particle, ParticleContainer, Rectangle, Text } from 'pixi.js';
import { H, W } from '../config';
import { CELL_W, GRID_COLS, GRID_GAP, GRID_ROWS, GridField, type Pull } from './gridField';
import { FONT } from './shapes';
import { LINE_LENGTH, type Textures } from './textures';

/** Height of the strip of column letters along the top. */
export const HEADER_H = 15;
/** The first row whose number shows; the score and lives cover those above. */
const FIRST_ROW = 5;
/** The last one; the weapon slots cover those below. */
const LAST_ROW = 29;

const LABEL = 0x8296f5;
const SELECTED = 0x7fd8ff;
/** Faint: it moves with the ship, and shouldn't draw the eye from the bullets (playtest). */
const CELL_ALPHA = 0.22;
const SELECTED_LABEL_ALPHA = 0.8;

/** What a destroyed enemy leaves in its cell, and for how many ticks. */
const ERRORS = ['#REF!', '#N/A', '#VALUE!', '#NAME?'];
const ERROR_TICKS = 70;
const MAX_ERRORS = 12;

/**
 * The background: a spreadsheet drawn in light, which bends under enemies and ripples
 * when they break. The ship's cell is the selected one. The lines are particles, one
 * per stretch between two points, so the whole grid is a single draw.
 */
export class GridView {
  readonly view = new Container();
  readonly field = new GridField();
  private segments: { p: Particle; a: number; b: number }[] = [];
  private cell = new Graphics();
  private letters: Text[] = [];
  private numbers: Text[] = [];
  private errors: { text: Text; left: number }[] = [];
  private nextError = 0;

  constructor(tex: Textures) {
    const lines = new ParticleContainer({
      texture: tex.line,
      dynamicProperties: { position: true, vertex: true, rotation: true, color: true, uvs: false },
    });
    lines.boundsArea = new Rectangle(0, 0, W, H);
    const add = (a: number, b: number) => {
      const p = new Particle({ texture: tex.line, anchorX: 0.5, anchorY: 0.5 });
      this.segments.push({ p, a, b });
    };
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const n = row * GRID_COLS + col;
        if (col < GRID_COLS - 1) add(n, n + 1);
        if (col % 2 === 0 && row < GRID_ROWS - 1) add(n, n + GRID_COLS);
      }
    }
    lines.addParticle(...this.segments.map((s) => s.p));

    const header = new Graphics().rect(0, 0, W, HEADER_H).fill({ color: 0x080c22, alpha: 0.85 });
    this.view.addChild(lines, this.cell, header);
    const label = (text: string, x: number, y: number) => {
      const t = new Text({ text, style: { fontFamily: FONT, fontSize: 9, fill: 0xffffff } });
      t.anchor.set(0.5);
      t.position.set(x, y);
      this.view.addChild(t);
      return t;
    };
    for (let i = 0; i < W / CELL_W; i++) this.letters.push(label(String.fromCharCode(65 + i), (i + 0.5) * CELL_W, HEADER_H / 2));
    for (let j = FIRST_ROW; j <= LAST_ROW; j++) this.numbers.push(label(String(j), 9, (j + 0.5) * GRID_GAP));
    for (let i = 0; i < MAX_ERRORS; i++) {
      const text = label(ERRORS[i % ERRORS.length], 0, 0);
      text.style.fontSize = 11;
      text.visible = false;
      this.errors.push({ text, left: 0 });
    }
  }

  reset(): void {
    this.field.reset();
    for (const e of this.errors) e.left = 0;
  }

  /** A destroyed enemy leaves a formula error in the cell it was in. */
  markError(x: number, y: number, color: number): void {
    const e = this.errors[this.nextError++ % MAX_ERRORS];
    e.left = ERROR_TICKS;
    e.text.tint = color;
    e.text.position.set((Math.floor(x / CELL_W) + 0.5) * CELL_W, (Math.floor(y / GRID_GAP) + 0.5) * GRID_GAP);
  }

  step(pulls: readonly Pull[]): void {
    this.field.step(pulls);
    for (const e of this.errors) if (e.left > 0) e.left--;
  }

  /** @param selected where the ship is, or null when it isn't shown */
  draw(selected: { x: number; y: number } | null): void {
    const { ox, oy, color, alpha } = this.field;
    const px = (n: number) => (n % GRID_COLS) * GRID_GAP + ox[n];
    const py = (n: number) => Math.floor(n / GRID_COLS) * GRID_GAP + oy[n];
    for (const { p, a, b } of this.segments) {
      const x = px(a);
      const y = py(a);
      const dx = px(b) - x;
      const dy = py(b) - y;
      p.x = x + dx / 2;
      p.y = y + dy / 2;
      p.rotation = Math.atan2(dy, dx);
      p.scaleX = Math.hypot(dx, dy) / LINE_LENGTH;
      p.tint = color[a];
      p.alpha = alpha[a];
    }

    const col = selected ? Math.min(W / CELL_W - 1, Math.floor(selected.x / CELL_W)) : -1;
    const row = selected ? Math.min(GRID_ROWS - 2, Math.floor(selected.y / GRID_GAP)) : -1;
    const g = this.cell.clear();
    if (selected) {
      const n = row * GRID_COLS + col * 2;
      const m = n + GRID_COLS;
      g.poly([n, n + 1, n + 2, m + 2, m + 1, m].flatMap((k) => [px(k), py(k)])).stroke({ width: 1, color: SELECTED, alpha: CELL_ALPHA });
    }
    this.letters.forEach((t, i) => {
      t.tint = i === col ? SELECTED : LABEL;
      t.alpha = SELECTED_LABEL_ALPHA;
    });
    this.numbers.forEach((t, i) => {
      const on = i + FIRST_ROW === row;
      t.tint = on ? SELECTED : LABEL;
      t.alpha = on ? SELECTED_LABEL_ALPHA : 0.5;
    });
    for (const e of this.errors) {
      e.text.visible = e.left > 0;
      e.text.alpha = (0.85 * e.left) / ERROR_TICKS;
    }
  }
}

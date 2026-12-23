import type { Graphics } from 'pixi.js';
import type { RoundMark, SquareMark } from '../bullets/shots';

/** What a mark is drawn with: the bullet's place and size, its colour, that colour a little darker, and how far it has turned. */
export interface Mark {
  g: Graphics;
  x: number;
  y: number;
  r: number;
  tint: number;
  dark: number;
  /** Radians, for marks that roll as they fly. */
  roll: number;
  /** How far the whole mark is turned, so that its foot points the way the bullet flies. 0 for most round ones. */
  turn: number;
}

export type Pt = readonly [number, number];

/** A point given in radii from the centre, turned with the bullet. */
export function at(m: Mark, [u, v]: Pt): Pt {
  const [c, s] = [Math.cos(m.turn) * m.r, Math.sin(m.turn) * m.r];
  return [m.x + u * c - v * s, m.y + u * s + v * c];
}

/** A line through points. */
export function path(m: Mark, pts: readonly Pt[], width: number, color = m.dark): void {
  pts.forEach((p, i) => (i ? m.g.lineTo(...at(m, p)) : m.g.moveTo(...at(m, p))));
  m.g.stroke({ width: width * m.r, color, cap: 'round', join: 'round' });
}

export const dot = (m: Mark, u: number, v: number, size: number, color = m.dark) => m.g.circle(...at(m, [u, v]), size * m.r).fill(color);
export const poly = (m: Mark, pts: readonly Pt[], color = m.dark) => m.g.poly(pts.flatMap((p) => at(m, p))).fill(color);

/** Marks for round bullets, drawn on a disc of the bullet's colour. */
export const ROUND_MARKS: Record<RoundMark, (m: Mark) => void> = {
  /** Consultant: a pie chart, its slice facing the way it flies. */
  pie(m: Mark) {
    const { g, x, y, r } = m;
    const [mid, half] = [m.turn + Math.PI / 2, 0.32 * Math.PI];
    g.moveTo(x, y).arc(x, y, 0.84 * r, mid - half, mid + half).closePath().fill(m.dark);
  },
  /** Technician: the head of a screw, turning. */
  screw(m: Mark) {
    const [c, s] = [Math.cos(m.roll) * 0.55, Math.sin(m.roll) * 0.55];
    path(m, [[-c, -s], [c, s]], 0.24);
    path(m, [[s, -c], [-s, c]], 0.24);
  },
  /** Recyclers: two arrows chasing each other. */
  recycle(m: Mark) {
    const { g, x, y, r } = m;
    for (const from of [m.roll, m.roll + Math.PI]) {
      const to = from + 2.1;
      g.moveTo(x + Math.cos(from) * 0.52 * r, y + Math.sin(from) * 0.52 * r).arc(x, y, 0.52 * r, from, to).stroke({ width: 0.2 * r, color: m.dark });
      const tip = to + 0.62;
      poly(m, [[Math.cos(to) * 0.24, Math.sin(to) * 0.24], [Math.cos(to) * 0.82, Math.sin(to) * 0.82], [Math.cos(tip) * 0.52, Math.sin(tip) * 0.52]]);
    }
  },
  /** Tea lady: a biscuit. */
  biscuit(m: Mark) {
    m.g.circle(m.x, m.y, 0.8 * m.r).stroke({ width: 0.09 * m.r, color: m.dark });
    for (const [u, v] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, 0]] as const) dot(m, u, v, 0.11);
  },
  /** Cleaner, tea lady and fire wardens, along the floor: a bubble. */
  bubble(m: Mark) {
    const { g, x, y, r } = m;
    g.circle(x, y, 0.8 * r).fill(m.dark);
    g.moveTo(x + Math.cos(Math.PI * 1.08) * 0.52 * r, y + Math.sin(Math.PI * 1.08) * 0.52 * r).arc(x, y, 0.52 * r, Math.PI * 1.08, Math.PI * 1.48).stroke({ width: 0.2 * r, color: m.tint, cap: 'round' });
    dot(m, 0.32, 0.34, 0.1, m.tint);
  },
  /** Micromanager: a target. */
  target(m: Mark) {
    m.g.circle(m.x, m.y, 0.62 * m.r).stroke({ width: 0.2 * m.r, color: m.dark });
    dot(m, 0, 0, 0.24);
  },
  /** For bosses: a chevron pointing the way it flies. */
  arrow(m: Mark) {
    path(m, [[-0.55, -0.2], [0, 0.45], [0.55, -0.2]], 0.24);
  },
  /** Finance's boss: a coin. */
  coin(m: Mark) {
    m.g.circle(m.x, m.y, 0.72 * m.r).stroke({ width: 0.13 * m.r, color: m.dark });
    path(m, [[0, -0.32], [0, 0.32]], 0.24);
  },
  /** HR's boss: a good mood and a bad one. */
  smile(m: Mark) {
    for (const u of [-0.34, 0.34]) dot(m, u, -0.25, 0.16);
    path(m, [[-0.48, 0.2], [-0.25, 0.46], [0, 0.54], [0.25, 0.46], [0.48, 0.2]], 0.17);
  },
  frown(m: Mark) {
    for (const u of [-0.34, 0.34]) dot(m, u, -0.25, 0.16);
    path(m, [[-0.46, 0.55], [-0.24, 0.32], [0, 0.25], [0.24, 0.32], [0.46, 0.55]], 0.17);
  },
  /** Internal Audit's boss: a question, and a tick. */
  query(m: Mark) {
    path(m, [[-0.34, -0.3], [-0.2, -0.56], [0.12, -0.6], [0.34, -0.36], [0.24, -0.1], [0, 0.06], [0, 0.24]], 0.2);
    dot(m, 0, 0.56, 0.14);
  },
  tick(m: Mark) {
    path(m, [[-0.46, 0.04], [-0.14, 0.38], [0.48, -0.36]], 0.24);
  },
  /** Event organiser: a beach ball, rolling. Darker panels between plain ones, meeting at a cap that is off to one side. */
  ball(m: Mark) {
    const { g, x, y, r, roll } = m;
    const [px, py] = [x + Math.cos(roll) * r * 0.3, y + Math.sin(roll) * r * 0.3];
    const rim = r * 0.94;
    const n = 6;
    for (let k = 0; k < n; k += 2) {
      const from = roll + (k / n) * Math.PI * 2;
      const to = roll + ((k + 1) / n) * Math.PI * 2;
      // Seams bulge the way the ball does.
      const seam = (t: number) => [(px + x) / 2 + Math.cos(t - 0.5) * r * 0.55, (py + y) / 2 + Math.sin(t - 0.5) * r * 0.55] as const;
      g.moveTo(px, py)
        .quadraticCurveTo(...seam(from), x + Math.cos(from) * rim, y + Math.sin(from) * rim)
        .arc(x, y, rim, from, to)
        .quadraticCurveTo(...seam(to), px, py)
        .fill(m.dark);
    }
    g.circle(px, py, r * 0.17).fill(m.tint).stroke({ width: 1, color: m.dark });
  },
};

/** Marks for square bullets, drawn on a square of the bullet's colour that faces the way it flies, 0.9 radii from centre to side. */
export const SQUARE_MARKS: Record<SquareMark, (m: Mark) => void> = {
  /** Messengers: an envelope. */
  letter(m: Mark) {
    path(m, [[-0.8, -0.72], [0, 0.12], [0.8, -0.72]], 0.16);
    path(m, [[-0.8, 0.76], [-0.26, 0.0]], 0.1);
    path(m, [[0.8, 0.76], [0.26, 0.0]], 0.1);
  },
  /** Couriers: a parcel, taped up. */
  parcel(m: Mark) {
    poly(m, [[-0.17, -0.9], [0.17, -0.9], [0.17, 0.9], [-0.17, 0.9]]);
    poly(m, [[-0.9, -0.17], [0.9, -0.17], [0.9, 0.17], [-0.9, 0.17]]);
  },
  /** Accountant: a dollar sign. */
  dollar(m: Mark) {
    path(m, [[0.38, -0.4], [-0.38, -0.4], [-0.38, 0], [0.38, 0], [0.38, 0.4], [-0.38, 0.4]], 0.17);
    path(m, [[0, -0.7], [0, 0.7]], 0.13);
  },
  /** Security guard: bricks. */
  brick(m: Mark) {
    for (const v of [-0.3, 0.3]) path(m, [[-0.86, v], [0.86, v]], 0.11);
    for (const [u, v] of [[0, -0.6], [-0.45, 0], [0.45, 0], [0, 0.6]] as const) path(m, [[u, v - 0.28], [u, v + 0.28]], 0.11);
  },
};

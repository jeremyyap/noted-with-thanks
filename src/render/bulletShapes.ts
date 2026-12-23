import type { Silhouette } from '../bullets/shots';
import { dot, path, poly, type Mark, type Pt } from './bulletMarks';

/** A bullet that isn't round: its outline in radii, foot (+y) first the way it flies, and a mark drawn on it. */
interface Shape {
  outline: readonly Pt[];
  mark?: (m: Mark) => void;
  /** Turns as it flies, instead of pointing. */
  rolls?: boolean;
}

const TAU = Math.PI * 2;

/** Points along an arc about (u, v). */
const arc = (u: number, v: number, r: number, from: number, to: number, steps: number): Pt[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [u + Math.cos(a) * r, v + Math.sin(a) * r];
  });

const mirrored = (half: readonly Pt[]): Pt[] => [...half, ...half.map(([u, v]): Pt => [-u, v]).reverse()];

/*
 * Each is about as big as its round hitbox, a little over at the points: grazing a tip
 * does nothing. They have few corners, as hundreds can be on the screen at once.
 */
export const SHAPES: Record<Silhouette, Shape> = {
  leaf: {
    outline: mirrored([[0, 1.45], [0.5, 0.95], [0.84, 0.3], [0.8, -0.35], [0.45, -0.95], [0, -1.35]]),
    mark: (m) => path(m, [[0, 0.85], [0, -1.25]], 0.15),
  },
  drop: { outline: [[0, -1.6], ...arc(0, 0.15, 0.95, -0.5, Math.PI + 0.5, 9)] },
  heart: {
    outline: mirrored([[0, -0.55], [0.28, -0.92], [0.66, -1], [1.02, -0.72], [1.1, -0.25], [0.85, 0.3], [0.45, 0.8], [0, 1.25]]),
  },
  star: {
    outline: Array.from({ length: 10 }, (_, i): Pt => {
      const r = i % 2 ? 0.72 : 1.45;
      return [Math.cos((i / 10) * TAU) * r, Math.sin((i / 10) * TAU) * r];
    }),
    rolls: true,
  },
  speech: {
    outline: [[-1.1, -0.85], [1.1, -0.85], [1.25, -0.65], [1.25, 0.5], [1.1, 0.7], [0.1, 0.7], [-0.45, 1.4], [-0.45, 0.7], [-1.1, 0.7], [-1.25, 0.5], [-1.25, -0.65]],
    mark: (m) => [-0.55, 0, 0.55].forEach((u) => dot(m, u, -0.08, 0.17)),
  },
  warning: {
    outline: [[-0.16, -1.45], [0.16, -1.45], [1.38, 0.72], [1.22, 0.98], [-1.22, 0.98], [-1.38, 0.72]],
    mark(m) {
      path(m, [[0, -0.6], [0, 0.18]], 0.26);
      dot(m, 0, 0.6, 0.16);
    },
  },
  cross: {
    outline: [[0, -0.55], [0.72, -1.25], [1.25, -0.72], [0.55, 0], [1.25, 0.72], [0.72, 1.25], [0, 0.55], [-0.72, 1.25], [-1.25, 0.72], [-0.55, 0], [-1.25, -0.72], [-0.72, -1.25]],
  },
  note: {
    outline: [[-1.35, -0.78], [1.35, -0.78], [1.35, 0.78], [-1.35, 0.78]],
    mark(m) {
      dot(m, 0, 0, 0.36);
      for (const u of [-0.95, 0.95]) dot(m, u, 0, 0.13);
    },
  },
  page: {
    outline: [[-0.88, -1.15], [0.45, -1.15], [0.88, -0.7], [0.88, 1.15], [-0.88, 1.15]],
    mark(m) {
      for (const v of [-0.4, 0.1, 0.6]) path(m, [[-0.5, v], [0.5, v]], 0.15);
    },
  },
  diamond: { outline: [[0, -1.4], [1, 0], [0, 1.4], [-1, 0]] },
  rocket: {
    outline: mirrored([[0, 1.55], [0.5, 0.95], [0.62, 0.3], [0.62, -0.4], [1.1, -1.2], [0.4, -0.95]]),
    mark: (m) => dot(m, 0, 0.35, 0.28),
  },
};

/** Draws it in the mark's tint, over a dark copy `edge` times the size if given. */
export function drawShape(m: Mark, look: Silhouette, edge?: number, edgeColor = 0): void {
  const { outline, mark, rolls } = SHAPES[look];
  const at = rolls ? { ...m, turn: m.roll } : m;
  if (edge) poly({ ...at, r: m.r * edge }, outline, edgeColor);
  poly(at, outline, m.tint);
  mark?.(at);
}

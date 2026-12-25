import type { Silhouette } from '../bullets/shots';
import { shade } from './shapes';
import { dot, path, poly, type Mark, type Pt } from './bulletMarks';

/** A bullet that isn't round: its outline in radii, foot (+y) first the way it flies, and a mark drawn on it. */
interface Shape {
  outline: readonly Pt[];
  /** The dark edge behind it, if a bigger copy of the outline won't do. */
  edge?: readonly Pt[];
  mark?: (m: Mark) => void;
  /** Turns as it flies, instead of pointing. */
  rolls?: boolean;
  /** Turned a quarter from how its outline has it. */
  sideways?: boolean;
}

const TAU = Math.PI * 2;

/** Points along an arc about (u, v). */
const arc = (u: number, v: number, r: number, from: number, to: number, steps: number): Pt[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [u + Math.cos(a) * r, v + Math.sin(a) * r];
  });

/** A rectangle with round corners, from its centre. */
const rounded = (w: number, h: number, r: number): Pt[] =>
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([u, v], i) => arc(u * (w - r), v * (h - r), r, (i * TAU) / 4, ((i + 1) * TAU) / 4, 4));

/** How dark a banknote's oval is, against its own colour: more than other marks, as it is only a thin line. */
const OVAL_SHADE = 0.25;

const mirrored = (half: readonly Pt[]): Pt[] => [...half, ...half.map(([u, v]): Pt => [-u, v]).reverse()];

/** A banknote: a thin border and an oval in the middle (Jeremy's drawing). */
const NOTE: Shape = {
  outline: rounded(1.4, 0.8, 0.14),
  edge: rounded(1.58, 0.98, 0.3),
  mark: (m) => {
    path(m, [...rounded(1.2, 0.6, 0.06), [1.2, 0.54]], 0.07);
    path(m, arc(0, 0, 1, 0, TAU, 24).map(([u, v]): Pt => [u * 0.32, v * 0.43]), 0.13, shade(m.tint, OVAL_SHADE));
  },
};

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
  triangle: { outline: [[-0.16, -1.45], [0.16, -1.45], [1.38, 0.72], [1.22, 0.98], [-1.22, 0.98], [-1.38, 0.72]] },
  note: NOTE,
  /** One that flies end first. */
  longNote: { ...NOTE, sideways: true },
  /** A letter, a sheet of paper. */
  slip: { outline: [[-1.35, -0.78], [1.35, -0.78], [1.35, 0.78], [-1.35, 0.78]] },
  diamond: { outline: [[0, -1.4], [1, 0], [0, 1.4], [-1, 0]] },
  rocket: {
    outline: mirrored([[0, 1.55], [0.5, 0.95], [0.62, 0.3], [0.62, -0.4], [1.1, -1.2], [0.4, -0.95]]),
    mark: (m) => dot(m, 0, 0.35, 0.28),
  },
  /** Eight rays round a disc. It only turns as its flight does, like a leaf or a drop. */
  sun: {
    outline: Array.from({ length: 8 }, (_, i) => [[-0.24, 0.98], [0, 1.6], [0.24, 0.98]].map(([off, r]): Pt => {
      const a = (i / 8) * TAU + off;
      return [Math.cos(a) * r, Math.sin(a) * r];
    })).flat(),
    mark: (m) => path(m, arc(0, 0, 0.72, 0, TAU, 20), 0.13),
  },
  /** A round tablet, with a line across it to break it along. */
  pill: { outline: arc(0, 0, 1, 0, TAU, 24), mark: (m) => path(m, [[0, -0.7], [0, 0.7]], 0.18), rolls: true },
};

/** Draws it in the mark's tint, over a dark copy `edge` times the size if given. */
export function drawShape(m: Mark, look: Silhouette, edge?: number, edgeColor = 0): void {
  const { outline, edge: rim, mark, rolls, sideways } = SHAPES[look];
  const at = { ...m, turn: (rolls ? m.roll : m.turn) + (sideways ? Math.PI / 2 : 0) };
  if (edge && rim) poly(at, rim, edgeColor);
  else if (edge) poly({ ...at, r: m.r * edge }, outline, edgeColor);
  poly(at, outline, m.tint);
  mark?.(at);
}

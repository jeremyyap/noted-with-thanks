export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** How far apart two spans are (0 if they overlap). */
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);

/** The index of the box to go to from `at` with an arrow key (dx, dy): the nearest that way, and those straight ahead first. -1 if there is none. */
export function nearest(at: Box, others: readonly Box[], dx: number, dy: number): number {
  let best = -1;
  let bestScore = Infinity;
  others.forEach((o, i) => {
    const ahead = dx ? (dx > 0 ? o.left - at.right : at.left - o.right) : dy > 0 ? o.top - at.bottom : at.top - o.bottom;
    if (ahead < -1) return;
    const aside = dx ? gap(at.top, at.bottom, o.top, o.bottom) : gap(at.left, at.right, o.left, o.right);
    // Left and right stay in their row.
    if (dx && aside > 0) return;
    // Among several straight ahead, the one whose middle is closest.
    const off = dx ? 0 : Math.abs((o.left + o.right - at.left - at.right) / 2);
    const score = ahead + aside * 2 + off * 0.01;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

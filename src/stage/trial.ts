import { REFLECT_SPEED_SCALE } from '../shields/shields';

/** Speeds to try out, without changing the game for anyone else. */
export interface Trial {
  /** How fast enemies' own bullets fly, as a share of normal. */
  bullets: number;
  /** How fast pushback flies, as a share of the speed of the shot that caused it. */
  pushback: number;
}

/** A percentage from the page URL, kept between 10 and 200; `usual` if it isn't there. */
function percent(q: URLSearchParams, name: string, usual: number): number {
  const n = Number(q.get(name));
  return n > 0 ? Math.min(200, Math.max(10, n)) / 100 : usual;
}

/**
 * Reads `?bullets=80&pushback=30` from the page URL: enemies' bullets at 80% of their usual speed, and
 * pushback at 30% of its shot's (40 is usual). Works in a run and with any preview. Null if nothing changes.
 */
export function trialFromUrl(search: string): Trial | null {
  const q = new URLSearchParams(search);
  const t = { bullets: percent(q, 'bullets', 1), pushback: percent(q, 'pushback', REFLECT_SPEED_SCALE) };
  return t.bullets === 1 && t.pushback === REFLECT_SPEED_SCALE ? null : t;
}

/** What to multiply every echo's speed by for this trial. */
export function trialEchoScale(t: Trial | null): number {
  return t ? t.pushback / REFLECT_SPEED_SCALE : 1;
}

/** For the title screen, so it is plain which version this is. */
export function trialLabel(t: Trial): string {
  return `· trial ·\nenemy bullets ${Math.round(t.bullets * 100)}% of usual speed\npushback ${Math.round(t.pushback * 100)}% of your shot's`;
}

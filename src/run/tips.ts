import type { Rng } from '../core/rng';

/**
 * Tips for the game over screen, one per game over. Lines are broken by hand to fit
 * TIP_WIDTH. Keep each one true of how the game plays now.
 */
export interface Tip {
  text: string;
  /** Said instead on touch screens, where the controls differ. */
  touch?: string;
  /** Only of use if you can fire (a secret seed takes that away). */
  firing?: boolean;
}

/** Most characters in a line, so tips also fit the larger text of phones. */
export const TIP_WIDTH = 36;

export const TIPS: readonly Tip[] = [
  { text: 'Hold your fire to create gaps in\nthe pushback, so you can dodge\nmore easily.', firing: true },
  { text: "If you're cornered, use a bomb\nto clear the screen." },
  { text: 'Nothing can hurt you for a moment\nafter a bomb. Use it to move\nsomewhere safer.' },
  { text: 'Losing a life refills your bombs,\nso use them before you get hit.' },
  { text: 'Clear a wave without losing a life\nor using a bomb for a bonus.' },
  { text: 'The faster you destroy a whole wave,\nthe more points it is worth.', firing: true },
  { text: 'Beating a boss gives you\nan extra life.' },
  {
    text: 'Hold Shift to move slowly and see\nyour hitbox. Only that small dot\ncan be hit.',
    touch: 'Only the small centre of your ship\ncan be hit. Bullets can graze\nits wings.',
  },
  { text: 'Most pushback is aimed at where you\nare when your shot lands.\nKeep moving.', firing: true },
  { text: 'Every weapon has its own pushback.\nSwitch to one you can dodge.', firing: true },
  { text: 'Some weapons are better against some\nshields, and worse against others.', firing: true },
  { text: 'Touching an enemy costs a life,\njust like a bullet.' },
  { text: 'Dashed blue shields store your hits,\nthen burst. Breaking one always\nsets off a final burst.', firing: true },
  { text: 'When the bottom of the screen glows\norange, your shots come back\nfrom below.', firing: true },
  { text: 'Break violet shields first. Enemies\ntethered to them take far\nless damage.', firing: true },
  { text: 'Green shields heal when you stop\nhitting them, and slowly heal the\nenemies near them.', firing: true },
  { text: 'Indigo shields copy the pushback of\nenemies near them. Break them early.', firing: true },
];

/** A random tip, never the same one twice in a row. `armed`: whether you can fire. */
export function pickTip(rng: Rng, last: Tip | null, armed = true): Tip {
  const others = TIPS.filter((t) => t !== last && (armed || !t.firing));
  return others[rng.int(0, others.length - 1)];
}

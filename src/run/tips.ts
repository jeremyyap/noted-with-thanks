import type { Rng } from '../core/rng';

/**
 * Tips for the game over screen, one per game over. Lines are broken by hand to fit
 * TIP_WIDTH. Keep each one true of how the game plays now.
 */
export interface Tip {
  text: string;
  /** Said instead on touch screens, where the controls differ. */
  touch?: string;
}

/** Most characters in a line, so tips also fit the larger text of phones. */
export const TIP_WIDTH = 36;

export const TIPS: readonly Tip[] = [
  { text: 'Hold your fire to create gaps in\nthe pushback, so you can dodge\nmore easily.' },
  { text: "If you're cornered, use a bomb\nto clear the screen." },
  { text: 'Nothing can hurt you for a moment\nafter a bomb. Use it to move\nsomewhere safer.' },
  {
    text: 'Hold Shift to move slowly and see\nyour hitbox. Only that small dot\ncan be hit.',
    touch: 'Only the small centre of your ship\ncan be hit. Bullets can graze\nits wings.',
  },
  { text: 'Most pushback is aimed at where you\nare when your shot lands.\nKeep moving.' },
  { text: 'Every weapon has its own pushback.\nSwitch to one you can dodge.' },
  { text: 'Touching an enemy costs a life,\njust like a bullet.' },
  { text: 'Dashed blue shields store your hits,\nthen burst. Breaking one always\nsets off a final burst.' },
  { text: 'When the bottom of the screen glows\norange, your shots come back\nfrom below.' },
  { text: 'Break violet shields first. Enemies\ntethered to them take far\nless damage.' },
  { text: 'Green shields heal when you stop\nhitting them. Finish one off before\nyou move on.' },
  { text: 'Indigo shields copy the pushback of\nenemies near them. Break them early.' },
  // Weapons that are bad against a shield, one for each special shield.
  { text: 'Yellow shields turn every shot into\nfive. Avoid rapid fire like Ping.\nPayload needs far fewer hits.' },
  { text: 'Avoid Broadcast on dashed blue\nshields. Every bullet in the burst\nbecomes a fan of five.' },
  { text: 'Avoid Payload on red shields.\nIts pushback is big already, and\nthey make it almost twice the size.' },
  { text: 'Avoid Chaser on orange shields.\nIts pushback comes back from below,\nthen homes in on you.' },
  { text: 'Avoid Broadcast near indigo shields.\nThey copy its whole fan\nof pushback.' },
  { text: 'Green shields heal while you save up\nDraft. Send small batches, or use\nanother weapon.' },
  { text: 'Break violet shields with a weapon\nyou aim. Chaser and Draft just go\nfor the nearest enemy.' },
];

/** A random tip, never the same one twice in a row. */
export function pickTip(rng: Rng, last: Tip | null): Tip {
  const others = TIPS.filter((t) => t !== last);
  return others[rng.int(0, others.length - 1)];
}

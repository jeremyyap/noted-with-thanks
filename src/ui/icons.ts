import type { CardView } from '../run/run';

/**
 * Card icons: simple line drawings on a 48×48 grid in currentColor, one per weapon,
 * upgrade and the extra life.
 */
const PATHS: Record<CardView['icon'], string> = {
  // Ping: a dot sending out signal arcs.
  ping: '<circle cx="14" cy="34" r="4" fill="currentColor"/><path d="M14 22a12 12 0 0 1 12 12M14 12a22 22 0 0 1 22 22"/>',
  // Broadcast: a megaphone.
  broadcast: '<path d="M8 20h8l18-10v28L16 28H8z"/><path d="M14 28l3 10h5l-2-10"/><path d="M40 18l4-3M40 30l4 3M41 24h5"/>',
  // Payload: a paperclip (an attachment).
  payload: '<path d="M30 14v20a8 8 0 0 1-16 0V12a5 5 0 0 1 10 0v21a2 2 0 0 1-4 0V16"/>',
  // Chaser: an arrow curving onto a target.
  chaser: '<circle cx="36" cy="14" r="7"/><circle cx="36" cy="14" r="2" fill="currentColor"/><path d="M8 40c0-16 8-22 20-24"/><path d="M22 11l7 5-6 6"/>',
  // Draft: an envelope and a pencil.
  draft: '<path d="M26 36H6V12h34v10"/><path d="M6 13l17 13 17-13"/><path d="M28 40l2-7 11-11 5 5-11 11z"/>',
  // Spam: a stack of envelopes.
  spam: '<rect x="12" y="8" width="28" height="18" rx="2"/><path d="M12 10l14 9 14-9"/><rect x="6" y="20" width="28" height="18" rx="2" fill="var(--icon-bg, #fff)"/><path d="M6 22l14 9 14-9"/>',
  // Stream: a beam of wavy lines.
  stream: '<path d="M6 14c6-5 10 5 16 0s10 5 20 0M6 24c6-5 10 5 16 0s10 5 20 0M6 34c6-5 10 5 16 0s10 5 20 0"/>',
  // Out of office: a suitcase.
  outOfOffice: '<rect x="8" y="16" width="32" height="24" rx="3"/><path d="M18 16v-5h12v5M8 26h32"/>',
  // Slow reply: an hourglass.
  slowReply: '<path d="M12 6h24M12 42h24M15 6c0 12 18 12 18 18s-18 6-18 18M33 6c0 12-18 12-18 18s18 6 18 18"/><path d="M19 38h10l-5-5z" fill="currentColor"/>',
  // Low profile: arrows closing in on a small dot (a smaller hitbox).
  lowProfile: '<circle cx="24" cy="24" r="3" fill="currentColor"/><path d="M6 6l11 11M42 6L31 17M6 42l11-11M42 42L31 31"/><path d="M17 11v6h-6M31 11v6h6M17 37v-6h-6M31 37v-6h6"/>',
  // Extra life: a heart.
  life: '<path d="M24 40S7 29 7 17a8.5 8.5 0 0 1 17-2 8.5 8.5 0 0 1 17 2c0 12-17 23-17 23z"/>',
};

const svg = (paths: string) =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export function iconSvg(icon: CardView['icon']): string {
  return svg(PATHS[icon]);
}

/** The touch bomb button's icon: a ball with a lit fuse. */
export const BOMB_SVG = svg('<circle cx="20" cy="29" r="13" fill="currentColor"/><path d="M29 20l6-6M39 5v4M43 14h-4M42 7l-3 3"/>');

import type { CardView } from '../run/run';

/**
 * Card icons: simple line drawings on a 48×48 grid in currentColor, one per weapon
 * and upgrade.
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
  // Focus time: headphones.
  focusTime: '<path d="M8 30v-6a16 16 0 0 1 32 0v6"/><rect x="6" y="28" width="8" height="13" rx="3" fill="currentColor"/><rect x="34" y="28" width="8" height="13" rx="3" fill="currentColor"/>',
  // Hot-desking: an office chair, rolling.
  hotDesking: '<path d="M18 6h14l-2 17H20zM16 28h20M26 28v7M18 40l8-5 8 5"/><circle cx="17" cy="42" r="1.5" fill="currentColor"/><circle cx="35" cy="42" r="1.5" fill="currentColor"/><path d="M5 14h7M3 22h8M5 30h6"/>',
  // Spam filter: a funnel stopping an envelope.
  spamFilter: '<path d="M6 8h36L29 25v15l-10-6v-9z"/><path d="M18 14h12"/>',
  // Face to face: two people looking at each other.
  faceToFace: '<circle cx="13" cy="15" r="7"/><circle cx="35" cy="15" r="7"/><path d="M4 40c0-9 4-13 9-13s8 4 8 13M27 40c0-9 3-13 8-13s9 4 9 13"/>',
  // Behind their back: a person, and an arrow curving round behind them.
  behindTheirBack: '<circle cx="20" cy="13" r="7"/><path d="M8 38c0-10 5-14 12-14 4 0 7 1 9 4"/><path d="M42 16c2 12-3 22-18 24"/><path d="M30 34l-7 6 8 4"/>',
  // Strongly worded email: an envelope with an exclamation mark.
  stronglyWorded: '<path d="M28 38H5V12h38v8"/><path d="M5 13l19 14 10-7"/><path d="M38 26v9"/><circle cx="38" cy="41" r="1.5" fill="currentColor"/>',
  // Work-life balance: a pair of scales.
  workLife: '<path d="M24 6v34M14 41h20M8 13h32"/><path d="M8 13L3 27h10zM40 13l-5 14h10z"/><path d="M3 27a5 5 0 0 0 10 0M35 27a5 5 0 0 0 10 0"/>',
  // Multitasking: two arrows taking turns.
  multitasking: '<path d="M9 21a16 16 0 0 1 28-6M39 27a16 16 0 0 1-28 6"/><path d="M38 6v10H28M10 42V32h10"/>',
  // Reorg: an organisation chart.
  reorg: '<rect x="17" y="6" width="14" height="10" rx="2"/><rect x="4" y="32" width="14" height="10" rx="2"/><rect x="30" y="32" width="14" height="10" rx="2" fill="currentColor"/><path d="M24 16v8M11 32v-8h26v8"/>',
};

const svg = (paths: string) =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export function iconSvg(icon: CardView['icon']): string {
  return svg(PATHS[icon]);
}

/** The touch bomb button's icon: a ball with a lit fuse. */
export const BOMB_SVG = svg('<circle cx="20" cy="29" r="13" fill="currentColor"/><path d="M29 20l6-6M39 5v4M43 14h-4M42 7l-3 3"/>');

import type { LevelId } from '../run/run';
import { SHIELDS } from '../shields/shields';

/** Every colour in a boss's attacks: its main one, and two others that each attack also uses. */
export interface Scheme {
  main: number;
  second: number;
  third: number;
}

const { leverage, disruption, granularity, resilience, blitz, alignment, synergy } = SHIELDS;
const RED = leverage.color;
const ORANGE = disruption.color;
const GREEN = resilience.color;
const BLUE = blitz.color;
const GOLD = 0xffc02e;
const CYAN = 0x4fe3f0;
const PINK = 0xff7fc4;
/** Deeper than Synergy's violet, which is HR's. */
const PURPLE = 0xa64dff;

/**
 * A department boss's main colour is its shield's. Procurement's shield is cream, too close
 * to the white of pushback, and the Director's shield changes, so they have their own.
 * No scheme has white or cream in it.
 */
export const SCHEMES: Record<LevelId, Scheme> = {
  /** Coins, and the paper of competing quotations. */
  intro: { main: GOLD, second: GREEN, third: synergy.color },
  /** Red figures, gold coins, green banknotes. */
  finance: { main: RED, second: GOLD, third: GREEN },
  /** Leaves, water, sunshine. */
  sustainability: { main: GREEN, second: CYAN, third: GOLD },
  /** Highlighter, blue ink, red pen. */
  legal: { main: granularity.color, second: BLUE, third: RED },
  /** Hearts and sunshine. */
  hr: { main: synergy.color, second: RED, third: granularity.color },
  /** A brand's palette. */
  comms: { main: alignment.color, second: CYAN, third: PINK },
  /** Tools, safety orange, water. */
  facilities: { main: BLUE, second: ORANGE, third: CYAN },
  /** Colour-coded tabs. */
  audit: { main: ORANGE, second: granularity.color, third: PURPLE },
  /** The one main colour that no department has. */
  boss: { main: CYAN, second: GOLD, third: RED },
};

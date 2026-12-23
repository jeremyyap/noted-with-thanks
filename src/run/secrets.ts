import { randomSeed } from '../core/seed';
import { SHIELDS, type ShieldId } from '../shields/shields';
import type { SkinId } from './skins';

/**
 * Secret seeds: typed as a run's seed, these words also change its rules. They are hidden
 * in bold in the intern's other emails (ui/inbox.ts), except the game's own name. Unlike
 * other seeds, each gives a new random run every time. Some change only its look, and unlock a skin (run/skins.ts).
 */
export interface Secret {
  /** As cleanSeed leaves it: capitals, no spaces. */
  seed: string;
  /** What it does, shown as the run starts and while paused. Lines are broken by hand to fit phones. */
  blurb: string;
  /** Enemies send nothing back. */
  noPushback?: boolean;
  /** Hits are only counted. */
  invincible?: boolean;
  /** One hit ends the run, and bosses give a bomb instead of a life. */
  oneLife?: boolean;
  /** How fast the whole game runs. */
  speed?: number;
  /** The ship never stops firing. */
  nonstop?: boolean;
  /** You have no weapons and are offered no cards; instead, each wave, and each of a boss's shield bars, is gone after this many seconds. */
  waitOut?: number;
  /** How many times as fast as usual enemies move and fire, and their bullets fly. Their lasers fire that much sooner, and stay that much shorter. */
  enemyPace?: number;
  /** What every Plain shield is instead. */
  plain?: ShieldId;
  /** The skin it unlocks and starts in. */
  skin?: SkinId;
}

export const SECRETS: readonly Secret[] = [
  { seed: 'UNSUBSCRIBE', blurb: 'enemies send no pushback', noPushback: true },
  { seed: 'NOTEDWITHTHANKS', blurb: 'nothing can hurt you', invincible: true },
  { seed: 'RUN', blurb: 'one life, 20% faster, and\nbosses give bombs, not lives', oneLife: true, speed: 1.2 },
  { seed: 'EMAILSTORM', blurb: 'you never stop firing', nonstop: true },
  { seed: 'ONMUTE', blurb: "you can't fire; enemies are\n20% faster, but gone after\n20 seconds", waitOut: 20, enemyPace: 1.2 },
  { seed: 'PAPERTRAIL', blurb: 'paper trail skin unlocked:\nchange it on the main menu', skin: 'papertrail' },
  { seed: 'BUBBLETEA', blurb: 'bubble tea skin unlocked:\nchange it on the main menu', skin: 'bubbletea' },
  { seed: 'PIVOTTABLES', blurb: 'spreadsheet skin unlocked:\nchange it on the main menu', skin: 'spreadsheet' },
  // The name of a shield.
  ...Object.values(SHIELDS)
    .filter((s) => s.id !== 'plain')
    .map((s): Secret => ({ seed: s.name.toUpperCase(), blurb: `every Plain shield\nis ${s.name} instead`, plain: s.id })),
];

/** The secret behind a seed (as cleanSeed leaves it), or null. */
export function secretOf(seed: string): Secret | null {
  return SECRETS.find((s) => s.seed === seed) ?? null;
}

/** The seed a run is drawn from: the one typed, or a new random one if that is empty or a secret. */
export function runSeed(typed: string): string {
  return typed && !secretOf(typed) ? typed : randomSeed();
}

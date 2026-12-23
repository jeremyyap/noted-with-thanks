import { Rng } from './rng';

/**
 * Seeds: a short text that decides a run. Each part of a run draws from a stream of its
 * own (rngFor), named after what it is for, so nothing you do while playing changes what
 * comes next: only the seed and the cards you take do.
 */

export const MAX_SEED = 16;
/** No letters or digits that look alike (0/O, 1/I/L). */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const RANDOM_LENGTH = 6;

/** A typed seed as it is used: capitals and digits only. '' if nothing is left. */
export function cleanSeed(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, MAX_SEED);
}

/**
 * What the seed box shows while you type: the seed, plus single spaces between words. They
 * are only for reading: cleanSeed drops them, and they don't count towards MAX_SEED.
 */
export function seedText(raw: string): string {
  const text = raw
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/ +/g, ' ')
    .trimStart();
  return text.match(new RegExp(`^(?:[A-Z0-9] ?){0,${MAX_SEED}}`))![0];
}

export function randomSeed(random: () => number = Math.random): string {
  return Array.from({ length: RANDOM_LENGTH }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join('');
}

/** A 32-bit hash of a text (FNV-1a, then mixed so that similar texts end up far apart). */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The random stream for one part of a seeded run, such as rngFor(seed, 'section', 2, 1). */
export function rngFor(seed: string, ...part: (string | number)[]): Rng {
  return new Rng(hash([seed, ...part].join('|')));
}

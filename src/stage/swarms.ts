import type { Rng } from '../core/rng';
import { FORMATION_NAMES, groupCount, type FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';

/** The swarms waves are made of, rated from 1 to 4. How each moves and what it fires is in formations.ts. */
export const SWARMS: readonly { shape: FormationId; rating: number }[] = [
  // 1: always Plain.
  { shape: 'v', rating: 1 },
  { shape: 'conga', rating: 1 },
  { shape: 'pincer', rating: 1 },
  // 2: small plain shots, but special shields.
  { shape: 'block', rating: 2 },
  { shape: 'cloud', rating: 2 },
  // 3: a more dangerous bullet each.
  { shape: 'ripple', rating: 3 },
  { shape: 'wheel', rating: 3 },
  { shape: 'minelayers', rating: 3 },
  // 4: these also come through the bottom of the screen.
  { shape: 'undertow', rating: 4 },
  { shape: 'patrol', rating: 4 },
];

/** A swarm in its shields. */
export interface Swarm {
  /** Such as "block (synergy / blitz)". */
  name: string;
  shape: FormationId;
  rating: number;
  /** What each of its groups wears, inside first. */
  shields: readonly ShieldId[];
}

/** Whether a swarm can give each of its groups a different shield, with Plain and this many special ones. */
export const canWear = (shape: FormationId, specials: number) => groupCount(shape) <= specials + 1;

/**
 * Dresses a swarm: the main shield on one group, and on each of the others a different
 * one, drawn at random from the special shields given and Plain. Rating 1 stays Plain.
 */
export function dressSwarm(r: Rng, { shape, rating }: (typeof SWARMS)[number], main: ShieldId, specials: readonly ShieldId[]): Swarm {
  const shields = Array<ShieldId>(groupCount(shape)).fill('plain');
  if (rating > 1) {
    const rest = [...new Set<ShieldId>(['plain', ...specials])].filter((s) => s !== main);
    const mainAt = r.int(0, shields.length - 1);
    for (let i = 0; i < shields.length; i++) {
      if (i === mainAt) shields[i] = main;
      else if (rest.length) shields[i] = rest.splice(r.int(0, rest.length - 1), 1)[0];
    }
  }
  const plain = shields.every((s) => s === 'plain');
  return { name: FORMATION_NAMES[shape] + (plain ? '' : ` (${shields.join(' / ')})`), shape, rating, shields };
}

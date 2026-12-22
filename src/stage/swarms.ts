import type { Rng } from '../core/rng';
import { FORMATION_NAMES, groupCount, type FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';

/** The swarms waves are made of, rated from 1 to 4. How each moves and what it fires is in formations.ts. */
export const SWARMS: readonly { shape: FormationId; rating: number }[] = [
  // 1: small plain shots.
  { shape: 'v', rating: 1 },
  { shape: 'conga', rating: 1 },
  { shape: 'pincer', rating: 1 },
  // 2: the same shots, from more enemies packed closer.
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
  /** What each part of its formation wears, inside first. */
  shields: readonly ShieldId[];
}

/** Shields that work through their neighbours, so they go to the inside of a swarm first. */
const INNER_FIRST: readonly ShieldId[] = ['synergy', 'alignment'];

/** xs in a random order. */
function shuffled<T>(r: Rng, xs: readonly T[]): T[] {
  const left = [...xs];
  return xs.map(() => left.splice(r.int(0, left.length - 1), 1)[0]);
}

/**
 * Dresses a swarm. It is split into 1 to 3 groups, from the inside out (as many as its
 * formation has parts, or fewer, with neighbouring parts joined), and each group wears a
 * shield of its own: the main one, and others drawn from the special shields given and
 * Plain. Which goes where is random, but Synergy and Alignment take the inner groups.
 */
export function dressSwarm(r: Rng, { shape, rating }: (typeof SWARMS)[number], main: ShieldId, specials: readonly ShieldId[]): Swarm {
  const parts = groupCount(shape);
  const others = shuffled(r, [...new Set<ShieldId>(['plain', ...specials])].filter((s) => s !== main));
  const groups = r.int(1, Math.min(parts, others.length + 1));
  const drawn = shuffled(r, [main, ...others.slice(0, groups - 1)]);
  const worn = [...drawn.filter((s) => INNER_FIRST.includes(s)), ...drawn.filter((s) => !INNER_FIRST.includes(s))];

  // Where one group ends and the next begins: at a random choice of the borders between parts.
  const borders = shuffled(r, Array.from({ length: parts - 1 }, (_, i) => i + 1)).slice(0, groups - 1);
  const shields = Array.from({ length: parts }, (_, part) => worn[borders.filter((b) => b <= part).length]);
  return { name: FORMATION_NAMES[shape] + (main === 'plain' && groups === 1 ? '' : ` (${worn.join(' / ')})`), shape, rating, shields };
}

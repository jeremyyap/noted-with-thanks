import { FORMATION_NAMES, type FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';

/**
 * The swarms waves are made of. Each entry is one deliberate enemy: a formation, the
 * shield each of its groups wears (inside first), and a rating from 1 to 4. The
 * formation's movement and bullets are defined once, in formations.ts.
 *
 * Every formation rated 2 or more has a simple version with each shield it takes
 * (that shield and Plain), so a shield can be introduced on its own.
 */
export interface Swarm {
  /** Such as "block (synergy / blitz)". */
  name: string;
  shape: FormationId;
  rating: number;
  shields: readonly ShieldId[];
}

type Special = Exclude<ShieldId, 'plain'>;
/** Inside / outside. */
type Pair = `${Special}/${Special}`;
type Triple = `${ShieldId}/${ShieldId}/${ShieldId}`;

const ALL: Special[] = ['leverage', 'resilience', 'granularity', 'synergy', 'alignment', 'blitz', 'disruption'];

/** For a formation with an inside and an outside (block, wheel, and cloud with Plain between them). */
const INSIDE_OUT: Pair[] = [
  // Synergy guards everyone outside it: break in to the middle first.
  'synergy/leverage',
  'synergy/resilience',
  'synergy/granularity',
  'synergy/alignment',
  'synergy/blitz',
  'synergy/disruption',
  // Alignment repeats what its neighbours send back. (Not with Granularity: 25 bullets a hit.)
  'alignment/leverage',
  'alignment/disruption',
  'alignment/resilience',
  'alignment/blitz',
  // The dangerous one in the middle, behind something you can shoot more freely.
  'leverage/resilience',
  'leverage/granularity',
  'leverage/disruption',
  'blitz/leverage',
  'blitz/resilience',
  'blitz/granularity',
  'blitz/disruption',
  'granularity/resilience',
  'granularity/disruption',
  'disruption/resilience',
];

const swarm = (shape: FormationId, rating: number, shields: ShieldId[]): Swarm => ({
  name: `${FORMATION_NAMES[shape]}${shields.every((s) => s === 'plain') ? '' : ` (${shields.join(' / ')})`}`,
  shape,
  rating,
  shields,
});

/** A formation with two groups: a simple version for each shield, then the pairs. */
const twoGroups = (shape: FormationId, rating: number, simple: Special[], pairs: Pair[]): Swarm[] => [
  ...simple.map((s) => swarm(shape, rating, [s, 'plain'])),
  ...pairs.map((p) => swarm(shape, rating, p.split('/') as ShieldId[])),
];

/** Cloud: every ring different. */
const CLOUD: Triple[] = [
  'synergy/leverage/resilience',
  'synergy/blitz/granularity',
  'synergy/disruption/leverage',
  'alignment/leverage/disruption',
  'alignment/blitz/resilience',
  'leverage/resilience/granularity',
  'blitz/granularity/disruption',
  'blitz/leverage/resilience',
  'disruption/leverage/granularity',
];

export const SWARMS: Swarm[] = [
  // 1: always Plain.
  swarm('v', 1, ['plain', 'plain']),
  swarm('conga', 1, ['plain', 'plain']),
  swarm('pincer', 1, ['plain', 'plain']),

  // 2: small plain shots, but special shields.
  ...twoGroups('block', 2, ALL, INSIDE_OUT),
  ...INSIDE_OUT.map((p) => {
    const [inside, outside] = p.split('/') as ShieldId[];
    return swarm('cloud', 2, [inside, 'plain', outside]);
  }),
  ...CLOUD.map((t) => swarm('cloud', 2, t.split('/') as ShieldId[])),

  // 3: a more dangerous bullet each.
  ...twoGroups('ripple', 3, ALL, [
    // Upper row / lower row.
    'synergy/leverage',
    'synergy/blitz',
    'alignment/leverage',
    'alignment/disruption',
    'leverage/resilience',
    'blitz/granularity',
    'disruption/resilience',
  ]),
  ...twoGroups('wheel', 3, ALL, INSIDE_OUT),
  // The files pass each other, so no Synergy or Alignment: they need neighbours that stay put.
  ...twoGroups('minelayers', 3, ['leverage', 'resilience', 'granularity', 'blitz', 'disruption'], [
    'leverage/resilience',
    'blitz/leverage',
    'granularity/disruption',
    'blitz/disruption',
  ]),

  // 4: these also come through the bottom of the screen.
  ...twoGroups('undertow', 4, ALL, [
    // Alternating up each column.
    'synergy/resilience',
    'synergy/leverage',
    'alignment/leverage',
    'alignment/disruption',
    'blitz/leverage',
    'granularity/resilience',
  ]),
  ...twoGroups('patrol', 4, ALL, [
    // 2 of each file of 6 / the rest.
    'synergy/resilience',
    'synergy/disruption',
    'alignment/leverage',
    'leverage/resilience',
    'blitz/disruption',
    'disruption/granularity',
  ]),
];

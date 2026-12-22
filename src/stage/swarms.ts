import { FORMATION_NAMES, type FormationId } from '../enemies/formations';
import type { ShieldId } from '../shields/shields';
import { centreOnly, INSIDE_OUT, Kit, SPECIALS, split, type Formation, type Pair, type Special } from './formation';
import { ESCORTS } from './squads';

/**
 * The swarms, and which escorts each may have. The shapes, how they move and what they
 * fire are in formations.ts; here each gets a rating from 1 to 4, the shields its groups
 * may wear (inside first), and a list of escorts chosen to leave the player room.
 *
 * Synergy and Alignment only go in a swarm's centre. Disruption, whose echoes come back
 * from the bottom, isn't used where the bottom is dangerous already (minelayers, undertow
 * and patrol).
 *
 * Every swarm rated 2 or more has a simple version with each shield it takes (that
 * shield and Plain), so a shield can be introduced on its own.
 */
interface Swarm {
  shape: FormationId;
  rating: number;
  shields: ShieldId[][];
  /** Names of escorts, each with how far down it is moved to keep clear of the swarm (px). */
  escorts: Record<string, number>;
}

/** Shields for a swarm of two groups: a simple version for each shield, then the pairs. */
const inOut = (simple: Special[], pairs: Pair[]): ShieldId[][] => [
  ...simple.map((s): ShieldId[] => [s, 'plain']),
  ...pairs.map(split),
];

/** The same for a swarm with a small centre: the other shields go round it, where there are more to show them. */
const roundCentre = (simple: Special[], pairs: Pair[]): ShieldId[][] =>
  inOut(simple, pairs).map(([centre, rest]) => (rest === 'plain' && !centreOnly(centre) ? [rest, centre] : [centre, rest]));

/** Every special shield but Disruption. */
const NOT_DISRUPTION = SPECIALS.filter((s) => s !== 'disruption');

const PLAIN: ShieldId[][] = [['plain', 'plain']];

const SWARMS: Swarm[] = [
  // 1: always Plain.
  {
    shape: 'v',
    rating: 1,
    shields: PLAIN,
    escorts: { supervisor: 0, messengers: 0, manager: 0, couriers: 0, managers: 0, meeting: 0, management: 0, 'meeting and couriers': 0 },
  },
  {
    shape: 'conga',
    rating: 1,
    shields: PLAIN,
    escorts: { supervisor: 0, messengers: 0, supervisors: 0, manager: 0, managers: 0, meeting: 0, management: 0 },
  },
  {
    shape: 'pincer',
    rating: 1,
    shields: PLAIN,
    escorts: { supervisor: 0, messengers: 0, manager: 0, couriers: 0, managers: 0, meeting: 0, management: 0, 'meeting and couriers': 0 },
  },

  // 2: small plain shots, but special shields.
  {
    shape: 'block',
    rating: 2,
    shields: inOut(SPECIALS, INSIDE_OUT),
    escorts: { supervisor: 0, supervisors: 0, manager: 0, couriers: 0, managers: 0, meeting: 0 },
  },
  {
    // A different shield on every ring. Its top ring swings through the top middle, so no escort waits there.
    shape: 'cloud',
    rating: 2,
    shields: [
      ...INSIDE_OUT.map((p): ShieldId[] => {
        const [inside, outside] = split(p);
        return [inside, 'plain', outside];
      }),
      ...[
        'synergy/leverage/resilience',
        'synergy/blitz/granularity',
        'synergy/disruption/leverage',
        'alignment/leverage/disruption',
        'alignment/blitz/resilience',
        'leverage/resilience/granularity',
        'blitz/granularity/disruption',
        'blitz/leverage/resilience',
        'disruption/leverage/granularity',
      ].map(split),
    ],
    escorts: { supervisor: 0, messengers: 0, supervisors: 0, couriers: 0, managers: 0 },
  },

  // 3: a more dangerous bullet each.
  {
    // Middle column / the rest. Hovering escorts wait below it.
    shape: 'ripple',
    rating: 3,
    shields: roundCentre(SPECIALS, [
      'synergy/leverage',
      'synergy/blitz',
      'alignment/leverage',
      'alignment/disruption',
      'leverage/resilience',
      'blitz/granularity',
      'disruption/resilience',
    ]),
    escorts: { messengers: 0, couriers: 0, manager: 155, managers: 155 },
  },
  {
    shape: 'wheel',
    rating: 3,
    shields: inOut(SPECIALS, INSIDE_OUT),
    escorts: { supervisor: 0, messengers: 0, manager: 0, couriers: 0, managers: 0, meeting: 0, management: 0 },
  },
  {
    // Upper file / lower file, so it has no centre.
    shape: 'minelayers',
    rating: 3,
    shields: inOut(
      ['leverage', 'resilience', 'granularity', 'blitz'],
      ['leverage/resilience', 'blitz/leverage', 'granularity/resilience', 'blitz/granularity'],
    ),
    escorts: { supervisor: 125, couriers: 0, manager: 125, managers: 125, management: 125 },
  },

  // 4: these also come through the bottom of the screen, so they get few escorts.
  {
    // The middle of each column / the rest.
    shape: 'undertow',
    rating: 4,
    shields: roundCentre(NOT_DISRUPTION, [
      'synergy/resilience',
      'synergy/leverage',
      'alignment/leverage',
      'alignment/blitz',
      'blitz/leverage',
      'granularity/resilience',
    ]),
    escorts: { messengers: 0, couriers: 0, manager: 0 },
  },
  {
    // The middle two of each file / the rest.
    shape: 'patrol',
    rating: 4,
    shields: roundCentre(NOT_DISRUPTION, [
      'synergy/resilience',
      'synergy/leverage',
      'alignment/leverage',
      'alignment/resilience',
      'leverage/resilience',
      'blitz/granularity',
    ]),
    escorts: { messengers: 60, couriers: 0, manager: 60 },
  },
];

/**
 * What an escort's main enemies may wear with a swarm in these shields (its others are
 * Plain). With a Plain swarm, anything it can; otherwise the swarm's outermost special
 * shield, so a wave keeps to its theme.
 */
function escortShields(swarm: ShieldId[], core = false): ShieldId[] {
  if (swarm.every((s) => s === 'plain')) return ['plain', ...SPECIALS.filter((s) => core || !centreOnly(s))];
  return [[...swarm].reverse().find((s) => s !== 'plain' && !centreOnly(s)) ?? 'plain'];
}

const alone = (sw: Swarm): Formation => ({
  name: FORMATION_NAMES[sw.shape],
  kind: 'swarm',
  lead: sw.shape,
  difficulty: sw.rating,
  shields: sw.shields,
  spawn: (a, shields) => new Kit(a, sw.rating, ['plain', 'plain']).swarm(sw.shape, shields),
});

/** A swarm with an escort: its shields are the swarm's, then the escort's. */
function escorted(sw: Swarm, name: string, drop: number): Formation {
  const escort = ESCORTS.find((e) => e.name === name)!;
  const difficulty = sw.rating + escort.rating;
  return {
    name: `${FORMATION_NAMES[sw.shape]} + ${name}`,
    kind: 'swarm',
    lead: sw.shape,
    difficulty,
    shields: sw.shields.flatMap((s) => escortShields(s, escort.core).map((e) => [...s, e])),
    spawn(a, shields) {
      const k = new Kit(a, difficulty, [shields[shields.length - 1], 'plain'], drop);
      k.swarm(sw.shape, shields);
      escort.build(k);
    },
  };
}

export const SWARM_FORMATIONS: Formation[] = SWARMS.flatMap((sw) => [
  alone(sw),
  ...Object.entries(sw.escorts).map(([name, drop]) => escorted(sw, name, drop)),
]);

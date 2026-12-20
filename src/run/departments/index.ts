import type { Department, ItemId } from '../run';
import type { DeptThread } from './types';
import * as finance from './finance';
import * as sustainability from './sustainability';
import * as legal from './legal';
import * as hr from './hr';
import * as comms from './comms';
import * as facilities from './facilities';
import * as audit from './audit';

export type { DeptStep, DeptThread } from './types';

/**
 * The department emails: for each department and item, four exchanges (three
 * pushbacks, then the approval), one file per department. The first email to each
 * department is the same request (see story.ts), so steps[0] has no `you` of its
 * own. Hooks come from the "Department storylines for each item" doc; the ones
 * marked GUESS were not marked chosen there.
 */
const DEPARTMENTS = { finance, sustainability, legal, hr, comms, facilities, audit };

/** How each department signs off its replies. */
export const SIGN_OFF = Object.fromEntries(Object.entries(DEPARTMENTS).map(([id, d]) => [id, d.SIGN_OFF])) as Record<Department, string>;

export const THREADS = Object.fromEntries(Object.entries(DEPARTMENTS).map(([id, d]) => [id, d.THREADS])) as Record<
  Department,
  Record<ItemId, DeptThread>
>;

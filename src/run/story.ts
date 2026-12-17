import { levelName, recipientOf, type Department, type ItemId, type LevelId } from './run';

/**
 * The story, as email text (docs/STORY.md). You are the new intern; your manager asks
 * you to procure the run's item. Each level is an exchange with one recipient: each
 * section of the level sends your next email and gets a reply. Procurement (the
 * tutorial) ends by naming the run's three departments. Departments (3 emails each)
 * and the Director (1 email, at the end) still have placeholder text.
 */

export interface Email {
  from: string;
  /** Short role or department line under the name. */
  role: string;
  body: string;
}

interface Item {
  subject: string;
  /** How the emails refer to it. */
  short: string;
  /** What your manager asks for, after "First task for you: ". */
  ask: string;
}

export const ITEM: Record<ItemId, Item> = {
  redTape: {
    subject: 'Request for red tape (1 roll)',
    short: 'the red tape',
    ask: 'please get 1 (one) roll of red tape. We need it to tie up the audit files.',
  },
  stamp: {
    subject: 'Request for "APPROVED" stamp',
    short: 'the stamp',
    ask: 'please get a new "APPROVED" stamp. The old one now says "APPRO ED".',
  },
  stickers: {
    subject: 'Request for "URGENT" stickers (URGENT)',
    short: 'the stickers',
    ask: `please get a pack of "URGENT" stickers. It's urgent.`,
  },
  poster: {
    subject: 'Request for TEAMWORK poster',
    short: 'the poster',
    ask: `please get a "TEAMWORK: Together Everyone Achieves More" poster for the pantry. It's Engagement Month.`,
  },
  toner: {
    subject: 'Request for printer toner (Level 3)',
    short: 'the toner',
    ask: 'please get toner for the Level 3 printer. Forms must be submitted in hard copy, and it has run out.',
  },
};

/** The subject of your emails, which all reply to your manager's. */
export function replySubject(item: ItemId): string {
  return `RE: ${ITEM[item].subject}`;
}

interface Person {
  name: string;
  role: string;
  /** How you greet them. */
  greet: string;
}

const MANAGER: Person = { name: 'Alvin Ng', role: 'Manager, Operations', greet: 'Alvin' };

/** Who answers each level's emails. */
export const CAST: Record<LevelId, Person> = {
  intro: { name: 'Bryan Tay', role: 'Procurement Executive', greet: 'Bryan' },
  finance: { name: 'Mdm Koh Siew Lan', role: 'Senior Manager, Finance', greet: 'Mdm Koh' },
  it: { name: 'IT Service Desk', role: 'Ticket auto-response', greet: 'IT Service Desk' },
  legal: { name: 'Grace Teo', role: 'Legal Counsel', greet: 'Grace' },
  hr: { name: 'Priya Nair', role: 'HR Business Partner', greet: 'Priya' },
  comms: { name: 'Michelle Goh', role: 'Head of Corporate Communications', greet: 'Michelle' },
  facilities: { name: 'Nur Aisyah', role: 'Facilities Manager', greet: 'Aisyah' },
  audit: { name: 'Darren Lim', role: 'Internal Audit', greet: 'Darren' },
  boss: { name: 'Ong Boon Keat', role: 'Director', greet: 'Director' },
};

/** The run, as the story needs it. */
export interface StoryRun {
  item: ItemId;
  route: readonly LevelId[];
}

/** Your manager's email at the start of a run. */
export function managerEmail(run: StoryRun): Email {
  return {
    from: MANAGER.name,
    role: MANAGER.role,
    body: `Hi,\n\nWelcome to the team. First task for you: ${ITEM[run.item].ask}\n\nPlease check with Procurement on the process.\n\nThanks,\n${MANAGER.greet}`,
  };
}

function you(id: LevelId, text: string, signoff = 'Thank you!'): Email {
  const p = CAST[id];
  const hi = id === 'boss' ? 'Dear Director' : `Hi ${p.greet}`;
  return { from: 'You', role: `To: ${recipientOf(id)}`, body: `${hi},\n\n${text}\n\n${signoff ? `${signoff}\n` : ''}Intern` };
}

function from(id: LevelId, text: string): Email {
  const p = CAST[id];
  return { from: p.name, role: p.role, body: text };
}

/** "A, B and C". */
function listed(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** Procurement, the tutorial: your emails, one per section. */
const PROCUREMENT_YOU = [
  (item: string) => `I'm the new intern in Operations. My manager has asked me to procure ${item}. May I know the process?`,
  () => 'Please find the PR-01 form attached.',
  () => 'Attached are 3 quotations. The cheapest is $4.20.',
];

/** Procurement's replies; the last names the run's departments. */
function procurementReply(part: number, run: StoryRun): string {
  const sign = (text: string) => `Hi,\n\n${text}\n\nRegards,\nBryan`;
  if (part === 0) return sign('Please submit your request using the Purchase Requisition form (PR-01), not by email.');
  if (part === 1) return sign('Please note that all purchases require 3 (three) quotations from approved vendors. Kindly resubmit.');
  const depts = run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss').map(levelName);
  return sign(
    'Noted. As per the procurement policy, all purchases require approval from 3 (three) of the following 7 departments: ' +
      'Finance, IT, Legal, HR, Corporate Communications, Facilities and Internal Audit.\n\n' +
      `For ${ITEM[run.item].short}, kindly obtain approval from ${listed(depts)}, in that order, followed by final approval from the Office of the Director.\n\n` +
      'Please keep Procurement in cc.',
  );
}

/** Your email `part` (0 = the first) in level `id`, the `at`th level of the run. */
export function yourEmail(id: LevelId, part: number, run: StoryRun): Email {
  const item = ITEM[run.item].short;
  if (id === 'intro') return you(id, (PROCUREMENT_YOU[part] ?? PROCUREMENT_YOU[2])(item));
  // Placeholders until the departments and the Director are written.
  if (id === 'boss') return you(id, `The request for ${item} has been approved by 3 (three) departments (see trail below). Seeking your kind approval.`, 'Yours sincerely,');
  return you(id, part === 0 ? `Seeking your kind approval for ${item} (see below). [Content TBD]` : 'I have addressed the comments below. [Content TBD]');
}

/** The reply to your email `part` in level `id`. */
export function replyEmail(id: LevelId, part: number, run: StoryRun): Email {
  if (id === 'intro') return from(id, procurementReply(part, run));
  // Placeholders until the departments and the Director are written.
  if (id === 'boss') return from(id, 'Approved.\n\nNoted with thanks.');
  return from(id, `Hi,\n\n${part < 2 ? 'Please resubmit. [Pushback TBD]' : 'Approved. [Reply TBD]'}\n\n${CAST[id].greet}`);
}

/** On game over the intern gives up: this is sent instead of the email being written. */
export function givingUpEmail(id: LevelId): Email {
  return you(id, 'Noted with thanks.', '');
}

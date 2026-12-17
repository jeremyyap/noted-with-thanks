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
  /** Files the body says are attached. */
  attachments?: Attachment[];
}

export interface Attachment {
  name: string;
  size: string;
}

const PR_01: Attachment = { name: 'PR-01_Purchase_Requisition (2019).docx', size: '86 KB' };

interface Item {
  subject: string;
  /** How the emails refer to it. */
  short: string;
  /** What your manager asks for, after "Quick win for you: ". */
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
  /** The player's name: how they sign off and how others greet them. */
  name: string;
}

/** Your manager's email at the start of a run. */
export function managerEmail(run: StoryRun): Email {
  return {
    from: MANAGER.name,
    role: MANAGER.role,
    body: `Hi ${run.name},\n\nWelcome onboard! Quick win for you: ${ITEM[run.item].ask}\n\nPls align with Procurement on the process and keep me in the loop.\n\nThanks,\n${MANAGER.greet}`,
  };
}

function you(id: LevelId, name: string, text: string, signoff = 'Thank you!'): Email {
  const p = CAST[id];
  const hi = id === 'boss' ? 'Dear Director' : `Hi ${p.greet}`;
  return { from: 'You', role: `To: ${recipientOf(id)}`, body: `${hi},\n\n${text}\n\n${signoff ? `${signoff}\n` : ''}${name}` };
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
  (item: string) =>
    'I hope this email finds you well, and apologies in advance for the trouble.\n\n' +
    `I am the new intern in Operations, and today is my first day. My manager, Alvin, has kindly asked me to procure ${item} for our team. ` +
    'I tried to look up the process on the intranet, but the procurement page says "Under construction", so I thought it best to check with you directly.\n\n' +
    'Would you be so kind as to advise on the process, and whether there is a form I should fill in? I would be happy to provide any further details you may need.\n\n' +
    'Thank you very much for your time and guidance!',
  () =>
    'Thank you so much for getting back to me so quickly, and for pointing me to the right form.\n\n' +
    'Please find the completed PR-01 form attached. I have filled in all the fields, including the optional ones, as advised. ' +
    'The only field I have left blank is "Vendor", as I was unsure which vendor would be most appropriate and did not want to make an assumption.\n\n' +
    'Please do let me know if I have missed anything, or if there is anything else I can provide to help move this along.\n\n' +
    'Thank you once again for your patience!',
  () =>
    'Thank you for the clarification, and my apologies for not including the quotations earlier.\n\n' +
    'Please find attached 3 (three) quotations from vendors on the approved list, none of which are marked with an asterisk. ' +
    'The cheapest is $4.20, from Vendor B. I have attached all three to the PR-01 and resubmitted it, as requested.\n\n' +
    'I really appreciate your help with this. Please let me know if anything else is required.',
  () =>
    'Thank you for the list of departments. Before I approach them, may I check whether the PR-01 needs to be signed off by Procurement first?\n\n' +
    'I would not want to trouble the departments with an incomplete request.',
];

/** Procurement's replies; the last names the run's departments. */
function procurementReply(part: number, run: StoryRun): string {
  const sign = (text: string) => `Hi ${run.name},\n\n${text}\n\nRegards,\nBryan`;
  if (part === 0)
    return sign(
      'Noted. FYI, Procurement does not accept requests via email. Pls submit via PR-01 ' +
        '(shared drive > Forms > Procurement > Current > PR-01 (2019)). All fields are mandatory, incl. the optional ones. Will action upon receipt.',
    );
  if (part === 1)
    return sign(
      'Thanks for the PR. As per SOP, all purchases require 3 (three) quotations from approved vendors, regardless of quantum. ' +
        'Vendor list attached; vendors marked * have ceased operations. Pls resubmit with quotes so we can close the loop.',
    );
  if (part === 3)
    return sign(
      'Noted. PR-01 signed off by Procurement (attached). Pls proceed with the stakeholder approvals as listed below.\n\n' +
        'Kindly note that a signed PR-01 is valid for 14 (fourteen) calendar days.',
    );
  const depts = run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss').map(levelName);
  return sign(
    `Noted with thanks. As per policy, ${ITEM[run.item].short} requires approval from the following stakeholder departments, in this order: ${listed(depts)}. ` +
      'Thereafter, final approval from the Office of the Director.\n\n' +
      'Approvals via email are acceptable. Pls keep Procurement in cc for visibility.',
  );
}

/** Your email `part` (0 = the first) in level `id`, the `at`th level of the run. */
export function yourEmail(id: LevelId, part: number, run: StoryRun): Email {
  const item = ITEM[run.item].short;
  if (id === 'intro') {
    const mail = you(id, run.name, (PROCUREMENT_YOU[part] ?? PROCUREMENT_YOU[2])(item), 'Best regards,');
    if (part === 1) mail.attachments = [PR_01];
    if (part === 2)
      mail.attachments = [
        { ...PR_01, name: 'PR-01_Purchase_Requisition (2019)_v2.docx' },
        { name: 'Quotation_Vendor_A.pdf', size: '212 KB' },
        { name: 'Quotation_Vendor_B.pdf', size: '64 KB' },
        { name: 'Quotation_Vendor_C.pdf', size: '1.3 MB' },
      ];
    return mail;
  }
  // Placeholders until the departments and the Director are written.
  if (id === 'boss') return you(id, run.name, `The request for ${item} has been approved by 3 (three) departments (see trail below). Seeking your kind approval.`, 'Yours sincerely,');
  return you(id, run.name, part === 0 ? `Seeking your kind approval for ${item} (see below). [Content TBD]` : 'I have addressed the comments below. [Content TBD]');
}

/** The reply to your email `part` in level `id`. */
export function replyEmail(id: LevelId, part: number, run: StoryRun): Email {
  if (id === 'intro') {
    const mail = from(id, procurementReply(part, run));
    if (part === 1) mail.attachments = [{ name: 'Approved_Vendor_List_FINAL (2016).xlsx', size: '1.8 MB' }];
    if (part === 3) mail.attachments = [{ name: 'PR-01_Purchase_Requisition (2019)_v2_SIGNED.pdf', size: '412 KB' }];
    return mail;
  }
  // Placeholders until the departments and the Director are written.
  if (id === 'boss') return from(id, 'Approved.\n\nNoted with thanks.');
  return from(id, `Hi ${run.name},\n\n${part < 2 ? 'Please resubmit. [Pushback TBD]' : 'Approved. [Reply TBD]'}\n\n${CAST[id].greet}`);
}

/** The demo's last email: your manager, once Procurement has signed off. */
export function demoEndEmail(run: StoryRun): Email {
  return {
    from: MANAGER.name,
    role: MANAGER.role,
    body: `Hi ${run.name},\n\nNoted with thanks. Good progress for day 1!\n\nThe departments can wait till tomorrow.\n\nThanks,\n${MANAGER.greet}`,
  };
}

/** On game over the intern gives up: this is sent instead of the email being written. */
export function givingUpEmail(id: LevelId, run: StoryRun): Email {
  return you(id, run.name, 'Noted with thanks.', '');
}

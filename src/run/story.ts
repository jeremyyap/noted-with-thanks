import { levelName, recipientOf, type Department, type ItemId, type LevelId } from './run';

/**
 * The story, as email text (docs/STORY.md). You are the new intern; your manager asks
 * you to procure the run's item. Each level is a series of exchanges with one
 * recipient: each section of the level sends your next email and gets a reply.
 * Procurement (the tutorial) ends by naming the run's three departments. Departments
 * (3 exchanges each) and the Director (1) still have placeholder text.
 *
 * writeStory() writes a run's whole thread up front: every email complete, with its
 * own subject, body and attachments. Callers only look emails up.
 */

export interface Email {
  from: string;
  /** Short role or department line under the name. */
  role: string;
  subject: string;
  body: string;
  /** Files the body says are attached. */
  attachments?: Attachment[];
}

export interface Attachment {
  name: string;
  size: string;
}


interface Item {
  subject: string;
  /** How the emails refer to it. */
  short: string;
  /** Procurement's first reply: why it won't order this. */
  refusal: string;
  /** Your case for reconsidering (an exception, or a loophole), in your second email (whole sentences). */
  exception: string;
  /** What that email attaches, if its case mentions an attachment. */
  exceptionAttachment?: Attachment;
  /** The subject your second email to Procurement changes it to, if it does. */
  laterSubject?: string;
  /** What your manager asks for, after "Quick win for you: ". */
  ask: string;
}

export const ITEM: Record<ItemId, Item> = {
  ribbon: {
    refusal: 'FYI, all departments agreed to discontinue the use of red ribbon after the last Red Tape Cutting exercise, as red ribbon was found to be indistinguishable from red tape. Procurement is therefore unable to support this request.',
    exception: 'Our feng shui master has advised that the ribbon for the opening of the new pantry must be red, for good luck. I understand the opening is next week, so the timing is quite important.',
    subject: 'Request for red ribbon (1 roll)',
    short: 'the red ribbon',
    ask: 'please get 1 (one) roll of red ribbon. We need it for the ribbon-cutting at the opening of the new pantry next week.',
  },
  stamp: {
    refusal: 'FYI, rubber stamps were reclassified as hazardous items following an incident at last year\'s D&D. They can only be issued with a valid permit or a medical certificate.',
    exception: 'Since the old stamp wore out, a colleague in Finance has been writing "APPROVED" by hand on every form, and has injured his writing hand. His medical certificate is attached. Unfortunately, his left-handed approvals are illegible, and Finance has started to reject them.',
    exceptionAttachment: { name: 'MC_Finance_Writing_Hand.pdf', size: '96 KB' },
    subject: 'Request for "APPROVED" stamp',
    short: 'the stamp',
    ask: 'please get a new "APPROVED" stamp. The old one now says "APPRO ED".',
  },
  stickers: {
    refusal: 'FYI, there is a freeze on urgent requests for "URGENT" stickers under the Urgency Rationalisation Framework, as too many items were marked urgent last FY.',
    exception: 'If I have understood the Urgency Rationalisation Framework correctly, the freeze only applies to urgent requests. I would like to clarify that "(URGENT)" in the title of my earlier email was a typo, and I have since removed it. As my request is not urgent, I believe the freeze would not apply to it.',
    subject: 'Request for "URGENT" stickers (URGENT)',
    laterSubject: 'Request for "URGENT" stickers',
    short: 'the stickers',
    ask: 'please get a pack of "URGENT" stickers. It\'s urgent.',
  },
  poster: {
    refusal: 'FYI, posters are classified as wall assets, which were owned by the Workplace Aesthetics Committee. The committee was dissolved in the last reorg, so wall assets currently have no owner. Procurement is therefore unable to support this request.',
    exception: 'To help, I have set up an ad-hoc Workplace Aesthetics (Interim) Committee to take ownership of wall assets. I am its chair, secretary and only member for now, and teamwork is the first item on our agenda.',
    subject: 'Request for TEAMWORK poster',
    short: 'the poster',
    ask: 'please get a "TEAMWORK: Together Everyone Achieves More" poster for the pantry. It\'s Engagement Month.',
  },
  toner: {
    refusal: 'FYI, the Level 3 printer is scheduled for replacement in Q3 of next FY, so no further toner will be purchased for it. Kindly note that all forms must still be submitted in hard copy.',
    exception: 'To comply with the policy, I would like to amend my request to toner for the Level 4 printer instead, which is not scheduled for replacement. It is the same model as the Level 3 printer.',
    subject: 'Request for printer toner (Level 3)',
    laterSubject: 'Request for printer toner (Level 4)',
    short: 'the toner',
    ask: 'please get toner for the printer on our floor. Forms must be submitted in hard copy, and it has run out.',
  },
};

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

/** One section's emails: yours, and the reply to it. */
export interface Exchange {
  you: Email;
  reply: Email;
}

/** A run's whole thread. */
export interface Story {
  /** Your manager's request, which starts the thread. */
  manager: Email;
  /** Each level's exchanges, one per section, in order. */
  levels: Partial<Record<LevelId, Exchange[]>>;
  /** The demo's last email: your manager, once Procurement has signed off. */
  demoEnd: Email;
}

/** What one exchange says. Greetings, sign-offs and subjects are added by writeStory. */
interface Step {
  /** Your email's text, between the greeting and the sign-off. */
  you: string;
  youAttach?: Attachment[];
  /** A new subject from your email on (it stays for the rest of the thread). */
  newSubject?: string;
  /** The whole reply. */
  reply: string;
  replyAttach?: Attachment[];
}

/** The request's reference number on FormSIN (a spoof of FormSG). */
const FORM_REF = 'PRQ-2026-04821';

/** "A, B and C". */
function listed(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** Procurement, the tutorial: a refusal, the form, the quotes, then the sign-off naming the run's departments. */
function procurement(run: StoryRun): Step[] {
  const item = ITEM[run.item];
  const bryan = (text: string) => `Hi ${run.name},\n\n${text}\n\nRegards,\nBryan`;
  const depts = run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss').map(levelName);
  return [
    {
      you:
        'I hope this email finds you well, and apologies in advance for the trouble.\n\n' +
        `I am the new intern in Operations, and today is my first day. My manager, Alvin, has kindly asked me to procure ${item.short} for our team. ` +
        'I tried to look up the process on the intranet, but the procurement page says "Under construction", so I thought it best to check with you directly.\n\n' +
        'Would you be so kind as to advise on the process, and whether there is a form I should fill in? I would be happy to provide any further details you may need.\n\n' +
        'Thank you very much for your time and guidance!',
      reply: bryan(`Noted. ${item.refusal}`),
    },
    {
      you:
        'Thank you for your reply, and for taking the time to explain the background. I completely understand, and I apologise for not being aware of this.\n\n' +
        `If I may, I would be very grateful if you could kindly reconsider. ${item.exception}\n\n` +
        'I am of course happy to follow whatever process is required, and to provide any justification you may need.\n\n' +
        'Thank you very much for your understanding!',
      youAttach: item.exceptionAttachment && [item.exceptionAttachment],
      newSubject: item.laterSubject,
      reply: bryan(
        'Noted. All requests must be submitted via FormSIN (form.gov.sin/procurement-request-v3). ' +
          'Requests via email will not be actioned. All fields are mandatory, incl. the optional ones.',
      ),
    },
    {
      you:
        'Thank you so much for pointing me to the right form, and for your patience with my questions.\n\n' +
        `I have submitted the request on FormSIN, and the acknowledgement (reference ${FORM_REF}) is attached. I have filled in all the fields, including the optional ones, as advised. ` +
        'The only field I have left blank is "Vendor", as I was unsure which vendor would be most appropriate and did not want to make an assumption.\n\n' +
        'Please do let me know if I have missed anything, or if there is anything else I can provide to help move this along.\n\n' +
        'Thank you once again for your patience!',
      youAttach: [{ name: `FormSIN_Acknowledgement_${FORM_REF}.pdf`, size: '58 KB' }],
      reply: bryan(
        'Thanks for the submission. As per SOP, all purchases require 3 (three) quotations from approved vendors, regardless of quantum. ' +
          'Vendor list attached; vendors marked * have ceased operations. Pls resubmit with quotes so we can close the loop.',
      ),
      replyAttach: [{ name: 'Approved_Vendor_List_FINAL (2016).xlsx', size: '1.8 MB' }],
    },
    {
      you:
        'Thank you for the clarification, and my apologies for not including the quotations earlier.\n\n' +
        'Please find attached 3 (three) quotations from vendors on the approved list, none of which are marked with an asterisk. ' +
        'The cheapest is $4.20, from Vendor B. I have also uploaded all three to the FormSIN submission, as requested.\n\n' +
        'I really appreciate your help with this. Please let me know if anything else is required.',
      youAttach: [
        { name: 'Quotation_Vendor_A.pdf', size: '212 KB' },
        { name: 'Quotation_Vendor_B.pdf', size: '64 KB' },
        { name: 'Quotation_Vendor_C.pdf', size: '1.3 MB' },
      ],
      reply: bryan(
        `Noted with thanks. Your request ${FORM_REF} has been signed off by Procurement (attached). ` +
          `As per policy, ${item.short} requires approval from the following stakeholder departments, in this order: ${listed(depts)}. ` +
          'Thereafter, final approval from the Office of the Director.\n\n' +
          'Approvals via email are acceptable. Pls keep Procurement in cc for visibility. Kindly note that sign-off is valid for 14 (fourteen) calendar days.',
      ),
      replyAttach: [{ name: `FormSIN_${FORM_REF}_SIGNED_OFF.pdf`, size: '412 KB' }],
    },
  ];
}

/** A department: placeholders until the departments are written. */
function department(id: Department, run: StoryRun): Step[] {
  const reply = (text: string) => `Hi ${run.name},\n\n${text}\n\n${CAST[id].greet}`;
  return [
    { you: `Seeking your kind approval for ${ITEM[run.item].short} (see below). [Content TBD]`, reply: reply('Please resubmit. [Pushback TBD]') },
    { you: 'I have addressed the comments below. [Content TBD]', reply: reply('Please resubmit. [Pushback TBD]') },
    { you: 'I have addressed the comments below. [Content TBD]', reply: reply('Approved. [Reply TBD]') },
  ];
}

/** The Director: a placeholder until it is written. */
function director(run: StoryRun): Step[] {
  return [
    {
      you: `The request for ${ITEM[run.item].short} has been approved by 3 (three) departments (see trail below). Seeking your kind approval.`,
      reply: 'Approved.\n\nNoted with thanks.',
    },
  ];
}

/** How you open and close your emails to each recipient. */
function yourGreeting(id: LevelId): string {
  return id === 'boss' ? 'Dear Director' : `Hi ${CAST[id].greet}`;
}
const SIGN_OFF: Partial<Record<LevelId, string>> = { intro: 'Best regards,', boss: 'Yours sincerely,' };

function yours(id: LevelId, run: StoryRun, subject: string, text: string, signOff = SIGN_OFF[id] ?? 'Thank you!'): Email {
  return {
    from: 'You',
    role: `To: ${recipientOf(id)}`,
    subject,
    body: `${yourGreeting(id)},\n\n${text}\n\n${signOff ? `${signOff}\n` : ''}${run.name}`,
  };
}

/** Writes a run's whole thread. */
export function writeStory(run: StoryRun): Story {
  const item = ITEM[run.item];
  let subject = item.subject;
  const manager: Email = {
    from: MANAGER.name,
    role: MANAGER.role,
    subject,
    body: `Hi ${run.name},\n\nWelcome onboard! Quick win for you: ${item.ask}\n\nPls align with Procurement on the process and keep me in the loop.\n\nThanks,\n${MANAGER.greet}`,
  };
  const levels: Story['levels'] = {};
  for (const id of run.route) {
    const steps = id === 'intro' ? procurement(run) : id === 'boss' ? director(run) : department(id, run);
    levels[id] = steps.map((s) => {
      if (s.newSubject) subject = s.newSubject;
      const re = `RE: ${subject}`;
      const you = yours(id, run, re, s.you);
      if (s.youAttach) you.attachments = s.youAttach;
      const reply: Email = { from: CAST[id].name, role: CAST[id].role, subject: re, body: s.reply };
      if (s.replyAttach) reply.attachments = s.replyAttach;
      return { you, reply };
    });
  }
  const demoEnd: Email = {
    from: MANAGER.name,
    role: MANAGER.role,
    subject: `RE: ${subject}`,
    body: `Hi ${run.name},\n\nNoted with thanks. Good progress for day 1!\n\nThe departments can wait till tomorrow.\n\nThanks,\n${MANAGER.greet}`,
  };
  return { manager, levels, demoEnd };
}

/** Exchange `part` of level `id` (a level with more sections than exchanges repeats its last). */
export function exchangeAt(story: Story, id: LevelId, part: number): Exchange {
  const xs = story.levels[id] ?? [];
  return xs[Math.min(part, xs.length - 1)];
}

/** On game over the intern gives up: this goes out instead of the email being written. */
export function givingUpEmail(id: LevelId, run: StoryRun, subject: string): Email {
  return yours(id, run, subject, 'Noted with thanks.', '');
}

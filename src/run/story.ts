import { SIGN_OFF as DEPT_SIGN_OFF, THREADS } from './departments/index';
import { levelName, recipientOf, type Department, type ItemId, type LevelId } from './run';

/**
 * The story, as email text. You are the new intern; your manager asks
 * you to procure the run's item. Each level is a series of exchanges with one
 * recipient: each section of the level sends your next email and gets a reply.
 * Procurement (the tutorial) ends by naming the run's three departments. Each department
 * has 4 exchanges (three pushbacks, then its approval; the text is in departments.ts),
 * and the Director 1.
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
    refusal: 'FYI, red ribbon was discontinued after the previous Director banned it, as a symbolic gesture of reducing red tape. Procurement is therefore unable to support this request.',
    exception: 'Our feng shui master has advised that the ribbon for the opening of the new pantry must be red, for good luck. I understand the opening is next week, so the timing is quite important.',
    subject: 'Request for red ribbon (1 roll)',
    short: 'the red ribbon',
    ask: 'please get 1 (one) roll of red ribbon. We need it for the ribbon-cutting at the opening of the new pantry, The Kopi Bean, next week.',
  },
  stamp: {
    refusal:
      'FYI, rubber stamps are now controlled items. During last month\'s fire drill, an unattended "APPROVED" stamp was used to approve the office cat\'s promotion to Senior Manager. ' +
      'Stamps are therefore only issued to approving officers with a valid permit, or on medical grounds to staff who are unable to sign by hand.',
    exception: 'Since the old stamp wore out, a colleague in Finance has been writing "APPROVED" by hand on every form, and has injured his writing hand. His medical certificate is attached. Unfortunately, his left-handed approvals are illegible, and Finance has started to reject them.',
    exceptionAttachment: { name: 'MC_Finance_Writing_Hand.pdf', size: '96 KB' },
    subject: 'Request for "APPROVED" stamp',
    short: 'the stamp',
    ask: 'please get a new "APPROVED" stamp. The old one now says "APPRO ED".',
  },
  stickers: {
    refusal: 'FYI, there is a freeze on urgent requests under the Urgency Rationalisation Framework, as too many items were marked urgent last FY. Procurement is therefore unable to support this request.',
    exception: 'If I have understood the Urgency Rationalisation Framework correctly, the freeze only applies to urgent requests. I would like to clarify that "URGENT" in the subject of my email refers to the stickers, and not to the request. To avoid any confusion, I have updated the subject to make this clear. As my request is not urgent, I believe the freeze would not apply to it.',
    subject: 'Request for "URGENT" stickers',
    laterSubject: 'Request for "URGENT" stickers (NOT URGENT)',
    short: 'the stickers',
    ask: 'please get a pack of "URGENT" stickers. We\'re running out.',
  },
  poster: {
    refusal: 'FYI, posters are classified as wall assets, which were owned by the Workplace Aesthetics Committee. The committee was dissolved in the last reorg, so wall assets currently have no owner. Procurement is therefore unable to support this request.',
    exception: 'To help, I have set up an ad-hoc Workplace Aesthetics (Interim) Committee to take ownership of wall assets. I am its chair, secretary and only member for now, and teamwork is the first item on our agenda.',
    subject: 'Request for TEAMWORK poster',
    short: 'the poster',
    ask: 'please get a "TEAMWORK" poster for the pantry, with the subtitle "Together, everyone achieves more". It\'s Engagement Month.',
  },
  toner: {
    refusal: 'FYI, the Level 3 printer is scheduled for replacement in Q3 of next FY, so no further toner will be purchased for it.',
    exception: 'To comply with the policy, I would like to amend my request to toner for the Level 4 printer instead, which is not scheduled for replacement. It is the same model as the Level 3 printer.',
    subject: 'Request for printer toner (Level 3)',
    laterSubject: 'Request for printer toner (Level 4)',
    short: 'the toner',
    ask: 'please get toner for the printer on our floor. Some departments haven\'t moved their forms to QuestionnaireSG yet, so they still only take hard copies, and it has run out. If you need to print any hard copies in the meantime, use the printer on Level 4.',
  },
};

interface Person {
  name: string;
  role: string;
  /** How you greet them. */
  greet: string;
}

export const MANAGER: Person = { name: 'Alvin Ng', role: 'Manager, Operations', greet: 'Alvin' };

/** Who answers each level's emails. */
export const CAST: Record<LevelId, Person> = {
  intro: { name: 'Bryan Tay', role: 'Procurement Executive', greet: 'Bryan' },
  finance: { name: 'Mdm Koh Siew Lan', role: 'Senior Manager, Finance', greet: 'Mdm Koh' },
  sustainability: { name: 'Sunny Leong', role: 'Sustainability Lead', greet: 'Sunny' },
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

/** The year the player is playing in, so the story always happens this year. */
const CURRENT_YEAR = new Date().getFullYear();

/** The request's reference number on QuestionnaireSG (a spoof of FormSG). */
const FORM_REF = `PRQ-${CURRENT_YEAR}-04821`;

/** "A, B and C". */
function listed(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** Procurement, the tutorial: a refusal, the form, the quotes, then the sign-off naming the run's departments. */
function procurement(run: StoryRun): Step[] {
  const item = ITEM[run.item];
  const bryan = (text: string) => `Hi ${run.name},\n\n${text}\n\nRegards,\nBryan`;
  const depts = departmentsOf(run).map(levelName);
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
        'Noted. All requests must be submitted via QuestionnaireSG (questionnaire.gov.sg/procurement-request-v3). ' +
          'Requests via email will not be actioned. All fields are mandatory, incl. the optional ones.',
      ),
    },
    {
      you:
        'Thank you so much for pointing me to the right form, and for your patience with my questions.\n\n' +
        `I have submitted the request on QuestionnaireSG, and the acknowledgement (reference ${FORM_REF}) is attached. I have filled in all the fields, including the optional ones, as advised. ` +
        'The only field I have left blank is "Vendor", as I was unsure which vendor would be most appropriate and did not want to make an assumption.\n\n' +
        'Please do let me know if I have missed anything, or if there is anything else I can provide to help move this along.\n\n' +
        'Thank you once again for your patience!',
      youAttach: [{ name: `QuestionnaireSG_Acknowledgement_${FORM_REF}.pdf`, size: '58 KB' }],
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
        'The cheapest is $4.20, from Huat Huat Trading. I have also uploaded all three to the QuestionnaireSG submission, as requested.\n\n' +
        'I really appreciate your help with this. Please let me know if anything else is required.',
      youAttach: [
        { name: 'Quotation_Kiasu_Office_Supplies.pdf', size: '212 KB' },
        { name: 'Quotation_Huat_Huat_Trading.pdf', size: '64 KB' },
        { name: 'Quotation_Synergix_Business_Solutions.pdf', size: '1.3 MB' },
      ],
      reply: bryan(
        `Noted with thanks. Your request ${FORM_REF} has been signed off by Procurement (attached). ` +
          `As per policy, ${item.short} requires approval from the following stakeholder departments, in this order: ${listed(depts)}. ` +
          'Thereafter, final approval from the Office of the Director.\n\n' +
          'Approvals via email are acceptable. Pls keep Procurement in cc for visibility. Kindly note that sign-off is valid for 14 (fourteen) calendar days. FYNA.',
      ),
      replyAttach: [{ name: `QuestionnaireSG_${FORM_REF}_SIGNED_OFF.pdf`, size: '412 KB' }],
    },
  ];
}

/** The departments of a run, in order. */
function departmentsOf(run: StoryRun): Department[] {
  return run.route.filter((l): l is Department => l !== 'intro' && l !== 'boss');
}

/** A department: the same request, then its own three pushbacks and approval. */
function department(id: Department, run: StoryRun): Step[] {
  const item = ITEM[run.item];
  const request =
    'I hope this email finds you well, and apologies in advance for the trouble. I am the new intern in Operations, ' +
    `and I am writing to seek your kind approval for ${item.short}.\n\n` +
    `Procurement has signed off on the request (reference ${FORM_REF}), and advised that it requires approval from ${levelName(id)}. ` +
    'The signed-off form is attached, and the full trail is below for your reference.\n\n' +
    'Would you be so kind as to review the request? I would be happy to provide any further details you may need.';
  return THREADS[id][run.item].steps.map((s, i) => ({
    you: s.you ?? request,
    youAttach: i === 0 ? [{ name: `QuestionnaireSG_${FORM_REF}_SIGNED_OFF.pdf`, size: '412 KB' }] : s.youAttach,
    reply: s.bare ? s.reply : `Hi ${run.name},\n\n${s.reply}\n\n${DEPT_SIGN_OFF[id]}`,
    replyAttach: s.replyAttach,
  }));
}

/** The Director: the final approval. */
function director(run: StoryRun): Step[] {
  const item = ITEM[run.item];
  return [
    {
      you:
        'I hope this email finds you well, and please forgive me for writing to you directly. I am the new intern in Operations.\n\n' +
        `My request for ${item.short} (reference ${FORM_REF}) has been signed off by Procurement, and approved by ${listed(departmentsOf(run).map(levelName))}. ` +
        'As per policy, I am now seeking your final approval. The full trail is below for your reference, ' +
        'and I would be happy to provide anything else you may need.',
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
    body: `Hi ${run.name},\n\nWelcome onboard! Some low-hanging fruit for you: ${item.ask}\n\nPls align with Procurement on the process and keep me in the loop. Chop chop.\n\nThanks,\n${MANAGER.greet}`,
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

/**
 * On game over the intern gives up: instead of the email being written, they send
 * their manager a resignation, and the manager answers.
 */
export function givingUpEmails(id: LevelId, run: StoryRun, subject: string): Email[] {
  const item = ITEM[run.item];
  const resignation: Email = {
    from: 'You',
    role: `To: ${MANAGER.name}`,
    subject,
    body:
      `Hi ${MANAGER.greet},\n\n` +
      `I have been trying to get ${item.short} approved since this morning. ` +
      `${id === 'boss' ? 'The Office of the Director' : recipientOf(id)} has sent it back again.\n\n` +
      'I have filled in more forms today than I did for my university application. ' +
      'I joined to do meaningful work, not to chase signatures for office supplies.\n\n' +
      'Please take this email as my resignation, effective immediately. ' +
      'My access card is on my desk, next to the request form.\n\n' +
      `Regards,\n${run.name}`,
  };
  const reply: Email = {
    from: MANAGER.name,
    role: MANAGER.role,
    subject,
    body: `Hi ${run.name},\n\nNoted with thanks.\n\n${MANAGER.greet}`,
  };
  return [resignation, reply];
}

import { playerName } from './playerName';
import { DEMO, type CardView, type ItemId, type LevelId } from '../run/run';
import { exchangeAt, givingUpEmail, writeStory, type Attachment, type Email as StoryEmail, type Story, type StoryRun } from '../run/story';

/**
 * What the game tells the page about the run: the mail client follows the email
 * chain, the game window's title shows the draft, and the request form shows choices.
 * `at` is the level's place in the run (0 = the intro); `part` is the email's place
 * in its level (each section of a level sends one); `final` marks the level's last.
 */
export type GameEvent =
  | { type: 'run'; item: ItemId; route: readonly LevelId[] }
  /** A level starts or resumes after a section: your next email's draft begins. */
  | { type: 'level'; id: LevelId; at: number; part: number }
  /** How much of the section is done (0–1): that much of the draft is typed. */
  | { type: 'typing'; progress: number }
  | { type: 'sent'; id: LevelId; at: number; part: number; final: boolean }
  | { type: 'reply'; id: LevelId; at: number; part: number; final: boolean }
  /** Cards are on offer; the request form opens when you press Reply ('form'). */
  | { type: 'pick'; cards: CardView[]; first: boolean; next: string }
  | { type: 'form' }
  | { type: 'picked' }
  | { type: 'clear' }
  | { type: 'gameover'; id: LevelId | null };

/** An email as the client shows it. The inbox filler's emails go by their thread's subject. */
export interface Email extends Omit<StoryEmail, 'subject'> {
  subject?: string;
  time: string;
}

interface Thread {
  subject: string;
  emails: Email[];
  unread: boolean;
}

const AVATAR_COLORS = ['#2f6fbd', '#c0582f', '#2e8b6e', '#7a4fb5', '#b8892a', '#b03a5b', '#4a6b8a'];

/** Initials for an avatar: the first letters of the first two words. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
}

function colorFor(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** Current time in Singapore, as an email client would show it. */
export function sgTime(d = new Date()): string {
  return d.toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' });
}

/**
 * The email a game event adds to the chain, if any: looked up in the run's story
 * (src/run/story.ts). On game over, `draft` is the email that was being written.
 */
function storyEmail(e: GameEvent, run: StoryRun, story: Story, draft: StoryEmail | null): StoryEmail | null {
  if (e.type === 'run') return story.manager;
  if (e.type === 'sent') return exchangeAt(story, e.id, e.part).you;
  if (e.type === 'reply') return exchangeAt(story, e.id, e.part).reply;
  if (e.type === 'gameover' && e.id) return givingUpEmail(e.id, run, draft?.subject ?? story.manager.subject);
  if (e.type === 'clear' && DEMO) return story.demoEnd;
  return null;
}

/** One email in a filler thread. */
function m(from: string, role: string, time: string, body: string): Email {
  return { from, role, time, body };
}

/**
 * Filler for the inbox, newest first, so it looks lived in: notices, reminders and
 * reply-all storms. Some are still unread, as in any corporate inbox.
 */
const FILLER: Thread[] = [
  {
    subject: 'RE: RE: RE: Who took the HDMI cable from Meeting Room 3?',
    unread: true,
    emails: [
      m('Jasmine Teo', 'Executive Assistant', '9:41 am', 'Hi all,\n\nThe HDMI cable in Meeting Room 3 is missing again. Kindly return it after use.\n\nThanks!'),
      m('Kelvin Ng', 'Sales', '9:44 am', 'Not me. I use the USB-C one.'),
      m('Farhan Ismail', 'IT Support', '9:52 am', 'Hi all,\n\nIT has ordered 2 more cables. Please do not take them home.\n\nRegards,\nIT Support'),
      m('Kelvin Ng', 'Sales', '9:58 am', 'Noted with thanks.'),
    ],
  },
  {
    subject: 'Action required: Complete your Cybersecurity Awareness module by Friday',
    unread: true,
    emails: [m('Learning & Development', 'Human Resources', '9:15 am', 'Dear colleague,\n\nOur records show you have not completed the mandatory Cybersecurity Awareness e-learning (est. 45 min). Please complete it by this Friday.\n\nThis is reminder 3 of 3.\n\nRegards,\nL&D Team')],
  },
  {
    subject: 'Reminder: Townhall this Friday, 3pm',
    unread: false,
    emails: [m('Corporate Comms', 'Communications', '9:02 am', 'Hi all,\n\nA gentle reminder that the quarterly townhall is this Friday at 3pm. Attendance is compulsory.\n\nThank you.')],
  },
  {
    subject: 'Happy Birthday Mei Ling! 🎂 Cake at the pantry at 3pm',
    unread: true,
    emails: [m('Social Committee', 'Staff Recreation Club', '8:50 am', 'Hi all,\n\nPlease join us at the level 12 pantry at 3pm to celebrate Mei Ling\'s birthday! There will be pandan cake.\n\nCheers,\nSocial Committee')],
  },
  {
    subject: 'FYI: Lift lobby B under maintenance this weekend',
    unread: false,
    emails: [m('Building Management', 'Facilities', '8:31 am', 'Dear tenants,\n\nLifts 5 to 8 will be under maintenance from Saturday 8am to Sunday 6pm. Please use lift lobby A.\n\nWe apologise for any inconvenience caused.')],
  },
  {
    subject: 'RE: Q3 budget variance – need your input by EOD',
    unread: true,
    emails: [
      m('Alvin Chua', 'Finance Business Partner', 'Yesterday', 'Hi team,\n\nPlease see attached. Kindly explain any variance above 5% by EOD.\n\nThanks,\nAlvin'),
      m('Grace Lim', 'Marketing', 'Yesterday', 'Hi Alvin,\n\nOur variance is due to the vendor invoice being received in Q3 instead of Q2. Will revert with details.\n\nBest,\nGrace'),
    ],
  },
  {
    subject: 'Pantry fridge will be cleared on Thursday',
    unread: false,
    emails: [m('Facilities', 'Office Management', 'Yesterday', 'Dear colleagues,\n\nPlease label your food. Unlabelled items will be disposed of on Thursday evening.\n\nThank you for your cooperation.')],
  },
  {
    subject: 'Your password will expire in 7 days',
    unread: false,
    emails: [m('IT Service Desk', 'Automated notification', 'Yesterday', 'Your network password will expire in 7 days. Please change it via the Staff Self-Service portal.\n\nThis is a system-generated email. Please do not reply.')],
  },
  {
    subject: 'Invitation: Weekly Sync (Updated)',
    unread: false,
    emails: [m('Sharon Wee', 'Operations Manager', 'Yesterday', 'Hi all,\n\nMoving this week\'s sync to 4.30pm as the room is taken. Same agenda.\n\nThanks!\nSharon')],
  },
  {
    subject: 'RE: RE: Please remove me from this mailing list',
    unread: false,
    emails: [
      m('Wei Jie Tan', 'Logistics', 'Tue', 'Please remove me from this mailing list.'),
      m('Siti Rahmah', 'Procurement', 'Tue', 'Please remove me also.'),
      m('Daniel Yeo', 'Legal', 'Tue', 'Everyone, please stop replying all.'),
      m('Wei Jie Tan', 'Logistics', 'Tue', 'Noted with thanks.'),
    ],
  },
  {
    subject: 'Updated claims submission deadline',
    unread: false,
    emails: [m('Finance Ops', 'Finance', 'Mon', 'Hi all,\n\nPlease submit all claims by the 25th, together with the original receipts.\n\nRegards,\nFinance')],
  },
  {
    subject: 'Fire drill on Wednesday, 10am',
    unread: false,
    emails: [m('Workplace Safety', 'Facilities', 'Mon', 'Dear all,\n\nA fire drill will be conducted on Wednesday at 10am. When the alarm sounds, please proceed to the assembly area via the nearest staircase. Do not use the lifts.\n\nYour fire wardens thank you for your cooperation.')],
  },
  {
    subject: 'Reminder: Submit your timesheet',
    unread: true,
    emails: [m('Timesheet System', 'Automated notification', 'Mon', 'You have 1 outstanding timesheet for the week ending Sunday. Please submit it as soon as possible.\n\nThis is a system-generated email. Please do not reply.')],
  },
  {
    subject: 'Lunch & Learn: Excel tips and tricks (pivot tables!)',
    unread: false,
    emails: [m('Learning & Development', 'Human Resources', '12 Dec', 'Hi all,\n\nJoin us on Thursday at 12.30pm in the Training Room. Lunch will be provided (vegetarian options available). Limited to 30 pax, first come first served.\n\nRegards,\nL&D Team')],
  },
  {
    subject: 'Kindly update your emergency contact details',
    unread: false,
    emails: [m('HR Shared Services', 'Human Resources', '11 Dec', 'Dear colleague,\n\nAs part of our annual records review, please verify your emergency contact details in the Staff Self-Service portal by end of the month.\n\nThank you.')],
  },
  {
    subject: 'FW: FW: FW: Office year-end party – save the date!',
    unread: false,
    emails: [m('Social Committee', 'Staff Recreation Club', '10 Dec', 'Hi all,\n\nOur year-end party will be held on 19 Dec at 6.30pm! Theme: "Retro Office". More details to follow.\n\nCheers,\nSocial Committee')],
  },
  {
    subject: 'Scheduled system downtime: Saturday 11pm – Sunday 6am',
    unread: false,
    emails: [m('IT Service Desk', 'IT', '9 Dec', 'Dear users,\n\nEmail, the intranet and the Staff Self-Service portal will be unavailable during scheduled maintenance this Saturday from 11pm to Sunday 6am.\n\nWe apologise for any inconvenience caused.')],
  },
  {
    subject: 'Printer on level 12 is out of order',
    unread: false,
    emails: [m('Facilities', 'Office Management', '8 Dec', 'Dear colleagues,\n\nThe printer on level 12 is out of order. The vendor has been informed. Please use the printer on level 11 in the meantime.\n\nThank you for your patience.')],
  },
  {
    subject: 'Recall: Q4 headcount plan',
    unread: false,
    emails: [m('Benjamin Ho', 'Strategy', '5 Dec', 'Benjamin Ho would like to recall the message, "Q4 headcount plan".')],
  },
  {
    subject: 'Welcome our new colleagues!',
    unread: false,
    emails: [m('HR Onboarding', 'Human Resources', '1 Dec', 'Hi all,\n\nPlease join us in welcoming our new colleagues who joined us this month. Do say hi when you see them around the office!\n\nRegards,\nHR')],
  },
];

/** Unread emails further down, not listed: the badge counts them too. Corporate inboxes are never empty. */
const OLDER_UNREAD = 1284;

/**
 * The mail window: a thread list and a reading pane. The run's approval chain is
 * the top thread; each game event adds the next email to it.
 */
export class MailClient {
  private chain: Thread = { subject: '', emails: [], unread: false };
  private run: StoryRun | null = null;
  /** The run's whole thread, written when the run starts. */
  private story: Story | null = null;
  /** The email you are writing, and how many characters of it are typed so far. */
  private draft: { mail: StoryEmail; typed: number } | null = null;
  private draftBody: HTMLElement | null = null;
  /** The Reply button under the newest email, while a choice waits for you. */
  private reply: { hint: string; onClick: () => void } | null = null;
  /** A filler thread you clicked to read; null shows the run's chain (or the top thread). */
  private reading: Thread | null = null;

  constructor(
    private list: HTMLElement,
    private reader: HTMLElement,
    private unreadBadge: HTMLElement,
  ) {
    this.render();
  }

  onGameEvent(e: GameEvent): void {
    // Anything from the game brings the run's chain back into view.
    this.reading = null;
    if (e.type === 'run') {
      this.run = { item: e.item, route: e.route, name: playerName() };
      this.story = writeStory(this.run);
      this.chain.emails = [];
      this.draft = null;
    }
    if (!this.run || !this.story) return;
    if (e.type === 'level') {
      this.draft = { mail: exchangeAt(this.story, e.id, e.part).you, typed: 0 };
      this.render();
      return;
    }
    if (e.type === 'typing') {
      this.type(e.progress);
      return;
    }
    const mail = storyEmail(e, this.run, this.story, this.draft?.mail ?? null);
    if (e.type === 'sent' || e.type === 'gameover') this.draft = null;
    if (!mail) return;
    // The thread goes by its latest email's subject.
    this.chain.subject = mail.subject;
    this.chain.emails.push({ ...mail, time: sgTime() });
    this.chain.unread = mail.from !== 'You';
    this.render();
  }

  /** The subject of the email being written (for the game window), or '' between drafts. */
  get draftSubject(): string {
    return this.draft?.mail.subject ?? '';
  }

  /** The subject of the run's first email (for the window title before any draft). */
  get runSubject(): string {
    return this.story?.manager.subject ?? '';
  }

  /** How many emails the run's chain holds. */
  get chainLength(): number {
    return this.chain.emails.length;
  }

  /** The chain's emails from index `from` on, and its subject (for the pop-up on phones). */
  since(from: number): { subject: string; mails: Email[] } {
    return { subject: this.subjectOf(this.chain), mails: this.chain.emails.slice(from) };
  }

  /** Shows a large Reply button under the newest email; `hint` says what comes next. */
  showReply(hint: string, onClick: () => void): void {
    this.reply = { hint, onClick };
    this.render();
  }

  hideReply(): void {
    if (!this.reply) return;
    this.reply = null;
    this.render();
  }

  private replyView(): HTMLElement {
    const r = this.reply!;
    const box = el('div', 'reply-bar');
    const btn = el('button', 'reply-button', 'Reply');
    btn.type = 'button';
    btn.addEventListener('click', r.onClick);
    box.append(btn, el('span', 'reply-hint', r.hint));
    return box;
  }

  /** Types the draft up to `progress` (0–1) of its length; only the draft's text changes. */
  private type(progress: number): void {
    const d = this.draft;
    if (!d) return;
    const n = Math.floor(progress * d.mail.body.length);
    if (n <= d.typed) return;
    d.typed = n;
    if (this.draftBody) this.draftBody.textContent = d.mail.body.slice(0, n);
  }

  /** The draft, as the top message of the thread. */
  private draftView(): HTMLElement {
    const d = this.draft!;
    const box = el('section', 'msg draft');
    const header = el('header', '');
    header.append(el('span', 'avatar draft-icon', '✎'));
    const who = el('div', 'who');
    who.append(el('b', '', 'Draft'), el('span', '', d.mail.role));
    header.append(who, el('time', '', 'typing…'));
    const body = el('div', 'body');
    this.draftBody = el('span', '', d.mail.body.slice(0, d.typed));
    body.append(this.draftBody, el('span', 'caret'));
    box.append(header, body);
    // Attached before you start typing, as people do.
    if (d.mail.attachments?.length) box.append(attachmentsView(d.mail.attachments));
    return box;
  }

  /** The chain's subject is its latest email's (RE: once you have replied to your manager). */
  private subjectOf(t: Thread): string {
    return t.subject;
  }

  /** Shows a thread in the reading pane; reading it marks it read. The chain shows as usual. */
  private open(t: Thread): void {
    this.reading = t === this.chain ? null : t;
    if (t !== this.chain) t.unread = false;
    this.render();
    this.reader.scrollTop = 0;
  }

  private threads(): Thread[] {
    return this.chain.emails.length ? [this.chain, ...FILLER] : FILLER;
  }

  private render(): void {
    const threads = this.threads();
    const unread = threads.filter((t) => t.unread).length + OLDER_UNREAD;
    this.unreadBadge.textContent = unread.toLocaleString('en-SG');
    const shown = this.reading ?? threads[0];
    const t = shown;

    this.list.replaceChildren(
      ...threads.map((t) => {
        const last = t.emails[t.emails.length - 1];
        const li = el('li', '');
        if (t === shown) li.classList.add('selected');
        li.addEventListener('click', () => this.open(t));
        if (t.unread) li.classList.add('unread');
        const from = el('div', 'from');
        from.append(el('span', '', last.from), el('time', '', last.time));
        li.append(from, el('div', 'subject', this.subjectOf(t)), el('div', 'preview', last.body.replace(/\s+/g, ' ')));
        return li;
      }),
    );

    const head = el('h1', '', this.subjectOf(t));
    // Newest first, like a reading pane.
    const msgs = t.emails
      .slice()
      .reverse()
      .map((m, i) => {
        const box = el('section', i === 0 && t.unread ? 'msg new' : 'msg');
        const header = el('header', '');
        const avatar = el('span', 'avatar', initials(m.from));
        avatar.style.background = colorFor(m.from);
        const who = el('div', 'who');
        who.append(el('b', '', m.from), el('span', '', m.role));
        header.append(avatar, who, el('time', '', m.time));
        box.append(header, el('div', 'body', m.body));
        if (m.attachments?.length) box.append(attachmentsView(m.attachments));
        return box;
      });
    this.draftBody = null;
    const draft = t === this.chain && this.draft ? [this.draftView()] : [];
    // The Reply button sits under the newest email.
    if (t === this.chain && this.reply) msgs.splice(1, 0, this.replyView());
    this.reader.replaceChildren(head, ...draft, ...msgs);
  }
}

/** File chips under an email: a type badge, the name and the size. */
function attachmentsView(files: Attachment[]): HTMLElement {
  const list = el('div', 'attachments');
  for (const f of files) {
    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
    const chip = el('div', 'attachment');
    chip.title = f.name;
    const badge = el('span', `file-badge file-${ext}`, ext.toUpperCase());
    const text = el('div', 'file-text');
    text.append(el('span', 'file-name', f.name), el('span', 'file-size', f.size));
    chip.append(badge, text);
    list.append(chip);
  }
  return list;
}

/** An element with a class and plain text (never HTML). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

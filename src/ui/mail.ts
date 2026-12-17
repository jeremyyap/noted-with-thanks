import { levelName, type LevelId } from '../run/run';

/** What the game tells the mail client about the run, so the chain can follow it. */
export type GameEvent =
  | { type: 'run' }
  | { type: 'level'; id: LevelId }
  | { type: 'clear' }
  | { type: 'gameover'; id: LevelId | null };

export interface Email {
  from: string;
  /** Short role or department line under the name. */
  role: string;
  body: string;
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
 * Placeholder chain until the story is written: who replies at each step of the run.
 * Kept here so the story can replace it in one place.
 */
function storyEmail(e: GameEvent): Email | null {
  const time = sgTime();
  switch (e.type) {
    case 'run':
      return {
        from: 'You',
        role: 'Executive, Operations',
        time,
        body: 'Hi all,\n\nSeeking your kind approval for the attached request. [Story TBC]\n\nThanks!',
      };
    case 'level':
      if (e.id === 'intro')
        return {
          from: 'HR Onboarding',
          role: 'Human Resources',
          time,
          body: 'Hi,\n\nWelcome onboard! Before any approvals, please complete your Induction first.\n\nRegards,\nHR',
        };
      if (e.id === 'boss')
        return {
          from: 'Office of the Director',
          role: 'Final approver',
          time,
          body: 'Will review. Please hold.',
        };
      return {
        from: levelName(e.id),
        role: 'Endorsement required',
        time,
        body: `Hi,\n\nNoted. Before we can endorse, please clear it with us first.\n\nBest regards,\n${levelName(e.id)}`,
      };
    case 'clear':
      return { from: 'Office of the Director', role: 'Final approver', time, body: 'Approved.\n\nNoted with thanks.' };
    case 'gameover':
      return {
        from: e.id ? levelName(e.id) : 'Approvals',
        role: 'Endorsement required',
        time,
        body: 'Hi,\n\nUnable to support at this juncture. Please resubmit.\n\nThanks.',
      };
  }
}

/** Filler for the inbox, so it looks lived in. Already read. */
const FILLER: Thread[] = [
  {
    subject: 'Reminder: Townhall this Friday, 3pm',
    unread: false,
    emails: [{ from: 'Corporate Comms', role: 'Communications', time: '9:02 am', body: 'Hi all,\n\nA gentle reminder that the quarterly townhall is this Friday at 3pm. Attendance is compulsory.\n\nThank you.' }],
  },
  {
    subject: 'Pantry fridge will be cleared on Thursday',
    unread: false,
    emails: [{ from: 'Facilities', role: 'Office Management', time: 'Yesterday', body: 'Dear colleagues,\n\nPlease label your food. Unlabelled items will be disposed of on Thursday evening.\n\nThank you for your cooperation.' }],
  },
  {
    subject: 'Updated claims submission deadline',
    unread: false,
    emails: [{ from: 'Finance Ops', role: 'Finance', time: 'Mon', body: 'Hi all,\n\nPlease submit all claims by the 25th, together with the original receipts.\n\nRegards,\nFinance' }],
  },
];

/**
 * The mail window: a thread list and a reading pane. The run's approval chain is
 * the top thread; each game event adds the next email to it.
 */
export class MailClient {
  private chain: Thread = { subject: 'Request for approval', emails: [], unread: false };

  constructor(
    private list: HTMLElement,
    private reader: HTMLElement,
    private unreadBadge: HTMLElement,
  ) {
    this.render();
  }

  onGameEvent(e: GameEvent): void {
    if (e.type === 'run') this.chain.emails = [];
    const mail = storyEmail(e);
    if (!mail) return;
    this.chain.emails.push(mail);
    this.chain.unread = mail.from !== 'You';
    this.render();
  }

  private threads(): Thread[] {
    return this.chain.emails.length ? [this.chain, ...FILLER] : FILLER;
  }

  private render(): void {
    const threads = this.threads();
    const unread = threads.filter((t) => t.unread).length;
    this.unreadBadge.textContent = unread ? String(unread) : '';

    this.list.replaceChildren(
      ...threads.map((t, i) => {
        const last = t.emails[t.emails.length - 1];
        const li = el('li', '');
        if (i === 0) li.classList.add('selected');
        if (t.unread) li.classList.add('unread');
        const from = el('div', 'from');
        from.append(el('span', '', last.from), el('time', '', last.time));
        const re = t === this.chain && t.emails.length > 1 ? `RE: ${t.subject}` : t.subject;
        li.append(from, el('div', 'subject', re), el('div', 'preview', last.body.replace(/\s+/g, ' ')));
        return li;
      }),
    );

    const t = threads[0];
    const head = el('h1', '', t === this.chain && t.emails.length > 1 ? `RE: ${t.subject}` : t.subject);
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
        return box;
      });
    this.reader.replaceChildren(head, ...msgs);
  }
}

/** An element with a class and plain text (never HTML). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

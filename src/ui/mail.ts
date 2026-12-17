import type { CardView, ItemId, LevelId } from '../run/run';
import {
  givingUpEmail,
  ITEM,
  managerEmail,
  replyEmail,
  replySubject,
  yourEmail,
  type Attachment,
  type Email as StoryEmail,
  type StoryRun,
} from '../run/story';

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

export interface Email extends StoryEmail {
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

/** The email a game event adds to the chain, if any (the text is in src/run/story.ts). */
function storyEmail(e: GameEvent, run: StoryRun): Email | null {
  const time = sgTime();
  if (e.type === 'run') return { ...managerEmail(run), time };
  if (e.type === 'sent') return { ...yourEmail(e.id, e.part, run), time };
  if (e.type === 'reply') return { ...replyEmail(e.id, e.part, run), time };
  if (e.type === 'gameover' && e.id) return { ...givingUpEmail(e.id), time };
  return null;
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
  private chain: Thread = { subject: '', emails: [], unread: false };
  private run: StoryRun | null = null;
  /** The email you are writing, and how many characters of it are typed so far. */
  private draft: { mail: Omit<Email, 'time'>; typed: number } | null = null;
  private draftBody: HTMLElement | null = null;
  /** The Reply button under the newest email, while a choice waits for you. */
  private reply: { hint: string; onClick: () => void } | null = null;

  constructor(
    private list: HTMLElement,
    private reader: HTMLElement,
    private unreadBadge: HTMLElement,
  ) {
    this.render();
  }

  onGameEvent(e: GameEvent): void {
    if (e.type === 'run') {
      this.run = { item: e.item, route: e.route };
      this.chain.subject = ITEM[e.item].subject;
      this.chain.emails = [];
    }
    if (!this.run) return;
    if (e.type === 'level') {
      this.draft = { mail: yourEmail(e.id, e.part, this.run), typed: 0 };
      this.render();
      return;
    }
    if (e.type === 'typing') {
      this.type(e.progress);
      return;
    }
    if (e.type === 'sent' || e.type === 'gameover') this.draft = null;
    const mail = storyEmail(e, this.run);
    if (!mail) return;
    this.chain.emails.push(mail);
    this.chain.unread = mail.from !== 'You';
    this.render();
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

  /** The chain shows RE: once you have replied to your manager. */
  private subjectOf(t: Thread): string {
    return t === this.chain && this.run && t.emails.length > 1 ? replySubject(this.run.item) : t.subject;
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
        li.append(from, el('div', 'subject', this.subjectOf(t)), el('div', 'preview', last.body.replace(/\s+/g, ' ')));
        return li;
      }),
    );

    const t = threads[0];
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

import { Rng } from '../core/rng';
import { pickInbox } from './inbox';
import { boldParts, plainText } from './bold';
import { playerName } from './playerName';
import type { Drill } from '../stage/drills';
import { DEMO, type CardView, type ItemId, type LevelId } from '../run/run';
import { exchangeAt, givingUpEmails, writeStory, type Attachment, type Email as StoryEmail, type Story, type StoryRun } from '../run/story';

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
  /** You have more or fewer bombs: one was used, or losing a life refilled them. */
  | { type: 'bombs' }
  /** Multitasking: which weapons are lit changed (see Game.litWeapons). */
  | { type: 'lit' }
  | { type: 'clear' }
  /** Practice has started (it sends no emails). */
  | { type: 'practice'; drill: Drill }
  | { type: 'pause'; on: boolean }
  /** Back to the main menu; `practice`: from practice. */
  | { type: 'menu'; practice: boolean }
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
function storyEmails(e: GameEvent, run: StoryRun, story: Story, draft: StoryEmail | null): StoryEmail[] {
  if (e.type === 'run') return [story.manager];
  if (e.type === 'sent') return [exchangeAt(story, e.id, e.part).you];
  if (e.type === 'reply') return [exchangeAt(story, e.id, e.part).reply];
  if (e.type === 'gameover' && e.id) return givingUpEmails(e.id, run, draft?.subject ?? story.manager.subject);
  if (e.type === 'clear' && DEMO) return [story.demoEnd];
  return [];
}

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
  /** The rest of the inbox (src/ui/inbox.ts): a new random subset each run. */
  private filler: Thread[] = MailClient.newInbox(playerName());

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
      this.filler = MailClient.newInbox(this.run.name);
      this.chain.emails = [];
      this.draft = null;
    }
    if (e.type === 'menu') {
      // The run is over: its emails go.
      this.run = this.story = this.draft = this.reply = null;
      this.chain.emails = [];
      this.render();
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
    const mails = storyEmails(e, this.run, this.story, this.draft?.mail ?? null);
    if (e.type === 'sent' || e.type === 'gameover') this.draft = null;
    if (!mails.length) return;
    for (const mail of mails) this.chain.emails.push({ ...mail, time: sgTime() });
    // The thread goes by its latest email's subject.
    const last = mails[mails.length - 1];
    this.chain.subject = last.subject;
    this.chain.unread = last.from !== 'You';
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

  /** A random inbox. */
  private static newInbox(name: string): Thread[] {
    return pickInbox(new Rng((Math.random() * 2 ** 32) >>> 0), name);
  }

  private threads(): Thread[] {
    return this.chain.emails.length ? [this.chain, ...this.filler] : this.filler;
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
        li.append(from, el('div', 'subject', this.subjectOf(t)), el('div', 'preview', plainText(last.body).replace(/\s+/g, ' ')));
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
        box.append(header, bodyView(m.body));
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

/** An email's text, with its bold words, and in small print any footer (what follows a line of --). */
function bodyView(text: string): HTMLElement {
  const [message, footer] = text.split('\n\n--\n');
  const body = el('div', 'body');
  body.append(...boldParts(message).map(({ text, bold }) => (bold ? el('b', '', text) : text)));
  if (footer) body.append(el('div', 'sig', `--\n${footer}`));
  return body;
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

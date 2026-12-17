import type { Email } from './mail';

/**
 * On narrow screens the mail window is hidden, so the story arrives as a pop-up: the
 * emails since the last pop-up (yours, then the reply), oldest first, in a window over
 * the game, with Reply (or Close at the end).
 */
export class MailPopup {
  private win: HTMLElement;
  private subject: HTMLElement;
  private body: HTMLElement;
  private button: HTMLButtonElement;
  private onClick: (() => void) | null = null;

  constructor(desktop: HTMLElement) {
    this.win = document.createElement('section');
    this.win.className = 'window mail-popup';
    this.win.setAttribute('role', 'dialog');
    this.win.setAttribute('aria-label', 'New email');
    this.win.hidden = true;
    this.win.innerHTML = `
      <header class="titlebar">
        <span class="app-icon app-icon--mail" aria-hidden="true"></span>
        <span class="title">New email · Mail</span>
      </header>
      <div class="mail-popup-body">
        <h2></h2>
        <div class="mail-popup-text"></div>
        <div class="mail-popup-actions"><button type="button"></button></div>
      </div>`;
    this.subject = this.win.querySelector('h2')!;
    this.body = this.win.querySelector('.mail-popup-text')!;
    this.button = this.win.querySelector('button')!;
    this.button.addEventListener('click', () => {
      const f = this.onClick;
      this.hide();
      f?.();
    });
    desktop.appendChild(this.win);
  }

  /** Shows `mails` (all text, never HTML), oldest first, with one button: `label`, then `onClick`. */
  show(subject: string, mails: Email[], label: string, onClick: () => void): void {
    this.subject.textContent = subject;
    this.body.replaceChildren(
      ...mails.map((m) => {
        const msg = document.createElement('article');
        msg.className = m.from === 'You' ? 'mail-popup-msg mail-popup-msg--you' : 'mail-popup-msg';
        const head = document.createElement('div');
        head.className = 'mail-popup-from';
        const from = document.createElement('b');
        from.textContent = m.from;
        const role = document.createElement('span');
        role.textContent = `${m.role} · ${m.time}`;
        head.append(from, role);
        const text = document.createElement('p');
        text.textContent = m.body;
        msg.append(head, text);
        return msg;
      }),
    );
    this.button.textContent = label;
    this.onClick = onClick;
    this.win.hidden = false;
    this.body.scrollTop = 0;
  }

  hide(): void {
    this.win.hidden = true;
    this.onClick = null;
  }

  get open(): boolean {
    return !this.win.hidden;
  }
}

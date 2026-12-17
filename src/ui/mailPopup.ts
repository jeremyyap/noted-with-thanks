import type { Email } from './mail';

/**
 * On narrow screens the mail window is hidden, so the story arrives as a pop-up: the
 * newest email in a window over the game, with Reply (or Close at the end).
 */
export class MailPopup {
  private win: HTMLElement;
  private subject: HTMLElement;
  private from: HTMLElement;
  private role: HTMLElement;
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
        <div class="mail-popup-from"><b></b><span></span></div>
        <div class="mail-popup-text"></div>
        <div class="mail-popup-actions"><button type="button"></button></div>
      </div>`;
    this.subject = this.win.querySelector('h2')!;
    this.from = this.win.querySelector('.mail-popup-from b')!;
    this.role = this.win.querySelector('.mail-popup-from span')!;
    this.body = this.win.querySelector('.mail-popup-text')!;
    this.button = this.win.querySelector('button')!;
    this.button.addEventListener('click', () => {
      const f = this.onClick;
      this.hide();
      f?.();
    });
    desktop.appendChild(this.win);
  }

  /** Shows `mail` (all text, never HTML) with one button: `label`, then `onClick`. */
  show(subject: string, mail: Email, label: string, onClick: () => void): void {
    this.subject.textContent = subject;
    this.from.textContent = mail.from;
    this.role.textContent = mail.role;
    this.body.textContent = mail.body;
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

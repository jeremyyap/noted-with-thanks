import { el } from './dom';
import { DEFAULT_NAME, MAX_NAME, playerName, setPlayerName } from './playerName';

/**
 * Asks for the player's name, as an HR onboarding form in a window over the desktop.
 * Enter or Submit saves it; a blank name means "Intern".
 */
export class NameDialog {
  private win: HTMLElement;
  private input: HTMLInputElement;

  constructor(desktop: HTMLElement, private onSaved: (name: string) => void) {
    this.win = el('section', 'window name-window');
    this.win.setAttribute('role', 'dialog');
    this.win.setAttribute('aria-label', 'Your name');
    this.win.hidden = true;
    this.win.innerHTML = `
      <header class="titlebar">
        <span class="app-icon app-icon--portal" aria-hidden="true"></span>
        <span class="title">HR Onboarding · New staff particulars</span>
        <span class="controls" aria-hidden="true"><i>✕</i></span>
      </header>
      <form class="name-body" autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other">
        <h2>Welcome onboard!</h2>
        <p>Please fill in your preferred name. It will be used in all official correspondence.</p>
        <label>Preferred name <input type="text" name="preferred-title" autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" spellcheck="false" maxlength="${MAX_NAME}" placeholder="${DEFAULT_NAME}"></label>
        <div class="name-actions"><button type="submit">Submit</button></div>
      </form>`;
    this.input = this.win.querySelector('input')!;
    this.win.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = setPlayerName(this.input.value);
      this.hide();
      this.onSaved(name);
    });
    desktop.appendChild(this.win);
  }

  show(): void {
    this.input.value = playerName() === DEFAULT_NAME ? '' : playerName();
    this.win.hidden = false;
    this.input.focus();
    this.input.select();
  }

  hide(): void {
    this.win.hidden = true;
    this.input.blur();
  }
}

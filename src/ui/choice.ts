import type { CardView } from '../run/run';
import { iconSvg } from './icons';

const KIND_LABEL: Record<CardView['kind'], string> = { weapon: 'Weapon', upgrade: 'Upgrade', life: 'Benefit' };

/**
 * The choice between levels, as a dialog window that pops up over the desktop, like
 * an internal request portal. Click Select or press 1–3 (the game handles the keys).
 */
export class ChoiceDialog {
  private win: HTMLElement;
  private heading: HTMLElement;
  private list: HTMLElement;
  private foot: HTMLElement;

  private task: HTMLElement;

  /**
   * @param anchors the windows to span (the game and the mail client)
   * @param taskbar where the dialog's taskbar button goes while it is open
   */
  constructor(
    desktop: HTMLElement,
    private anchors: HTMLElement[],
    taskbar: HTMLElement,
    private choose: (i: number) => void,
  ) {
    this.win = el('section', 'window choice-window');
    this.win.setAttribute('role', 'dialog');
    this.win.setAttribute('aria-label', 'Choose one');
    this.win.hidden = true;

    const bar = el('header', 'titlebar');
    const icon = el('span', 'app-icon app-icon--portal');
    icon.setAttribute('aria-hidden', 'true');
    const controls = el('span', 'controls');
    controls.setAttribute('aria-hidden', 'true');
    controls.append(el('i', '', '✕'));
    bar.append(icon, el('span', 'title', 'Staff Self-Service · Request form'), controls);

    const body = el('div', 'choice-body');
    this.heading = el('h2', 'choice-heading');
    this.list = el('ol', 'choice-list');
    this.foot = el('p', 'choice-foot');
    body.append(this.heading, el('p', 'choice-sub', 'Please select one option. Selections are final.'), this.list, this.foot);

    this.win.append(bar, body);
    desktop.appendChild(this.win);

    this.task = el('span', 'task task--active');
    const taskIcon = el('span', 'app-icon app-icon--portal');
    taskIcon.setAttribute('aria-hidden', 'true');
    this.task.append(taskIcon, 'Staff Self-Service');
    this.task.hidden = true;
    taskbar.querySelector('.tray')!.before(this.task);
    window.addEventListener('resize', () => this.place());
  }

  show(cards: CardView[], heading: string, next: string): void {
    this.heading.textContent = heading;
    this.list.replaceChildren(
      ...cards.map((c, i) => {
        const li = el('li', `choice choice--${c.kind}`);
        const icon = el('div', 'choice-icon');
        icon.innerHTML = iconSvg(c.icon); // our own static SVG, no user text
        const text = el('div', 'choice-text');
        text.append(el('span', 'choice-kind', KIND_LABEL[c.kind]), el('b', '', c.title));
        if (c.pros || c.cons) {
          // A new weapon: its pros and cons instead of the one-line blurb.
          const ul = el('ul', 'choice-points');
          for (const p of c.pros ?? []) ul.append(el('li', 'pro', p));
          for (const p of c.cons ?? []) ul.append(el('li', 'con', p));
          text.append(ul);
        } else {
          text.append(el('span', 'choice-detail', c.detail));
        }
        const btn = el('button', 'choice-select', 'Select');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.addEventListener('click', () => this.choose(i));
        li.addEventListener('click', () => this.choose(i));
        li.append(el('span', 'choice-key', String(i + 1)), icon, text, btn);
        return li;
      }),
    );
    this.foot.textContent = `Next: ${next} · press 1–${cards.length} or click`;
    this.win.hidden = false;
    this.task.hidden = false;
    this.place();
  }

  hide(): void {
    this.win.hidden = true;
    this.task.hidden = true;
  }

  /** Spans the windows it pops up over (inset a little), centred on their height. */
  private place(): void {
    if (this.win.hidden) return;
    const rects = this.anchors.map((a) => a.getBoundingClientRect()).filter((r) => r.width > 0);
    const left = Math.min(...rects.map((r) => r.left));
    const right = Math.max(...rects.map((r) => r.right));
    const top = Math.min(...rects.map((r) => r.top));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    const inset = Math.min(40, (right - left) * 0.04);
    this.win.style.left = `${left + inset}px`;
    this.win.style.width = `${right - left - 2 * inset}px`;
    this.win.style.top = `${(top + bottom) / 2}px`;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

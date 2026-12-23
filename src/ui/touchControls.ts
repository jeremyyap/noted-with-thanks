import { WEAPONS } from '../weapons/weapons';
import { TAP_SLOP } from '../core/touch';
import { BOMB_SVG, iconSvg } from './icons';

/**
 * The control strip under the playfield on touch screens. On the left, a 2 × 2 square of
 * buttons: up to three weapons (press and hold one to fire it) and the bomb, always in the
 * bottom right corner. The rest is the move pad, with the pause button in its top right
 * corner, by the right thumb. A drag anywhere outside the weapons and the bomb moves the
 * ship (core/touch.ts), even one that starts on the pause button; only the weapon buttons fire.
 */
export class TouchControls {
  readonly el: HTMLElement;
  private buttons: HTMLElement;
  private weapons: HTMLElement;
  private bomb: HTMLButtonElement;
  private pause: HTMLButtonElement;
  /** The weapon (index into WEAPONS) whose button is held, by pointer. */
  private held = new Map<number, number>();

  constructor(
    host: HTMLElement,
    /** Called with the held weapon, or null when no button is held. */
    private onFire: (weapon: number | null) => void,
    /** Called when the bomb button is pressed. */
    onBomb: () => void,
    /** Called when the pause button is tapped. */
    onPause: () => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'touch-controls';
    this.el.innerHTML = `
      <div class="touch-buttons" hidden>
        <div class="touch-weapons" aria-label="Weapons: press and hold to fire"></div>
        <button type="button" class="touch-bomb" hidden>${BOMB_SVG}<span></span></button>
      </div>
      <div class="touch-pad" aria-hidden="true"><span>drag to move</span></div>
      <button type="button" class="touch-pause" data-drag aria-label="Pause" hidden>II</button>`;
    this.buttons = this.el.querySelector('.touch-buttons')!;
    this.weapons = this.el.querySelector('.touch-weapons')!;
    this.bomb = this.el.querySelector('.touch-bomb')!;
    this.bomb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onBomb();
    });
    this.bomb.addEventListener('contextmenu', (e) => e.preventDefault());
    this.pause = this.el.querySelector('.touch-pause')!;
    // Not `click`, which browsers may leave out while another finger holds a weapon. A touch
    // that moves is a drag that happened to start here, so it doesn't pause.
    let from: { id: number; x: number; y: number } | null = null;
    this.pause.addEventListener('pointerdown', (e) => (from = { id: e.pointerId, x: e.clientX, y: e.clientY }));
    this.pause.addEventListener('pointermove', (e) => {
      if (from?.id === e.pointerId && Math.hypot(e.clientX - from.x, e.clientY - from.y) >= TAP_SLOP) from = null;
    });
    this.pause.addEventListener('pointercancel', () => (from = null));
    this.pause.addEventListener('pointerup', (e) => {
      if (from?.id !== e.pointerId) return;
      from = null;
      onPause();
    });
    // A keyboard or a screen reader clicks without a pointer.
    this.pause.addEventListener('click', (e) => {
      if (e.detail === 0) onPause();
    });
    this.pause.addEventListener('contextmenu', (e) => e.preventDefault());
    host.appendChild(this.el);
  }

  /** Shows the pause button (during a level), or hides it. */
  setPause(on: boolean): void {
    this.pause.hidden = !on;
  }

  /** Shows the bomb button with the number left (greyed out at 0), or hides it (null). */
  setBombs(left: number | null): void {
    this.bomb.hidden = left === null;
    this.bomb.disabled = !left;
    this.bomb.querySelector('span')!.textContent = `×${left ?? 0}`;
    this.bomb.setAttribute('aria-label', `Bomb, ${left ?? 0} left`);
  }

  /** Shows one button per weapon you own (indices into WEAPONS), or none. `levels` is by the same index. */
  setWeapons(own: number[], levels: number[] = []): void {
    this.release();
    // With no buttons, the pad takes the whole strip.
    this.buttons.hidden = own.length === 0;
    this.weapons.replaceChildren(
      ...own.map((w) => {
        const def = WEAPONS[w];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'touch-weapon';
        b.dataset.weapon = String(w);
        b.style.setProperty('--weapon', `#${def.color.toString(16).padStart(6, '0')}`);
        b.innerHTML = `${iconSvg(def.id)}<span></span>${levels[w] > 1 ? `<b>Lv${levels[w]}</b>` : ''}`;
        b.querySelector('span')!.textContent = def.name;
        b.setAttribute('aria-label', `Fire ${def.name}${levels[w] > 1 ? `, level ${levels[w]}` : ''}`);
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          b.setPointerCapture(e.pointerId);
          this.held.set(e.pointerId, w);
          b.classList.add('touch-weapon--held');
          this.update();
        });
        const up = (e: PointerEvent) => {
          if (!this.held.delete(e.pointerId)) return;
          if (![...this.held.values()].includes(w)) b.classList.remove('touch-weapon--held');
          this.update();
        };
        b.addEventListener('pointerup', up);
        b.addEventListener('pointercancel', up);
        b.addEventListener('lostpointercapture', up);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        return b;
      }),
    );
  }

  /** Multitasking: lights the weapons that have its bonus, or would if you switched to them, and dims the rest. Null without it. */
  setLit(lit: number[] | null): void {
    this.weapons.querySelectorAll<HTMLElement>('.touch-weapon').forEach((b) => {
      const on = lit?.includes(Number(b.dataset.weapon));
      b.classList.toggle('touch-weapon--lit', on === true);
      b.classList.toggle('touch-weapon--resting', on === false);
    });
  }

  /** Lets go of every button (a level ended, the page lost focus). */
  release(): void {
    this.held.clear();
    this.weapons.querySelectorAll('.touch-weapon--held').forEach((b) => b.classList.remove('touch-weapon--held'));
    this.update();
  }

  /** The most recently pressed button that is still held fires. */
  private update(): void {
    const all = [...this.held.values()];
    this.onFire(all.length ? all[all.length - 1] : null);
  }
}

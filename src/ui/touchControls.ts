import { WEAPONS } from '../weapons/weapons';
import { BOMB_SVG, iconSvg } from './icons';

/**
 * The control strip under the playfield on touch screens: weapon buttons on the left
 * (press and hold one to fire it), then the bomb button, and a move pad on the right. A drag anywhere outside
 * the buttons moves the ship (core/touch.ts); only the weapon buttons fire.
 */
export class TouchControls {
  readonly el: HTMLElement;
  private weapons: HTMLElement;
  private bomb: HTMLButtonElement;
  /** The weapon (index into WEAPONS) whose button is held, by pointer. */
  private held = new Map<number, number>();

  constructor(
    host: HTMLElement,
    /** Called with the held weapon, or null when no button is held. */
    private onFire: (weapon: number | null) => void,
    /** Called when the bomb button is pressed. */
    onBomb: () => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'touch-controls';
    this.el.innerHTML = `
      <div class="touch-weapons" aria-label="Weapons: press and hold to fire"></div>
      <button type="button" class="touch-bomb" hidden>${BOMB_SVG}<span></span></button>
      <div class="touch-pad" aria-hidden="true"><span>drag to move</span></div>`;
    this.weapons = this.el.querySelector('.touch-weapons')!;
    this.bomb = this.el.querySelector('.touch-bomb')!;
    this.bomb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onBomb();
    });
    this.bomb.addEventListener('contextmenu', (e) => e.preventDefault());
    host.appendChild(this.el);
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
    this.weapons.replaceChildren(
      ...own.map((w) => {
        const def = WEAPONS[w];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'touch-weapon';
        b.style.setProperty('--weapon', `#${def.color.toString(16).padStart(6, '0')}`);
        b.innerHTML = `${iconSvg(def.id)}<span></span>`;
        b.querySelector('span')!.textContent = levels[w] > 1 ? `${def.name} Lv${levels[w]}` : def.name;
        b.setAttribute('aria-label', `Fire ${def.name}`);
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

import { cleanSeed, seedText } from '../core/seed';
import { load, save } from '../core/storage';
import type { Setup } from '../game';
import { dailyDate, dailyMode, dailyRecord, dateLabel } from '../run/daily';
import { isMode, MODE_IDS, MODES, type ModeId } from '../run/modes';
import { BEGINNER_WEAPONS, levelFromUrl, MAX_WEAPONS } from '../run/run';
import { chooseSkin, chosenSkin, SKINS, unlockedSkins, type SkinId } from '../run/skins';
import { SHIELDS } from '../shields/shields';
import { drillGroups, SHIELD_IDS, type Drill, type DrillKind, type DrillShield } from '../stage/drills';
import { trialFromUrl, trialLabel } from '../stage/trial';
import { WEAPONS, type WeaponId } from '../weapons/weapons';
import { CONTROLS, TOUCH_CONTROLS } from './controls';
import { nearest } from './spatial';

export type MenuScreen = 'main' | 'run' | 'practice';

const TABS: { kind: DrillKind; label: string }[] = [
  { kind: 'swarm', label: 'Swarms' },
  { kind: 'escort', label: 'Escorts' },
  { kind: 'boss', label: 'Bosses' },
];

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/**
 * The main menu, over the playfield: start a run (difficulty and seed), the daily
 * challenge, or practice. It works by mouse, touch, or the game's own keys: arrows
 * move between buttons, Z presses one, Escape goes back.
 */
export class MainMenu {
  private root = el('nav', 'menu');
  private screen: MenuScreen = 'main';
  private mode: ModeId;
  /** As typed, with its spaces. */
  private seed = '';
  private tab: DrillKind = 'swarm';
  private shield: DrillShield;
  private weapons: WeaponId[];
  /** The practice last played: focused again on coming back. */
  private lastDrill = '';

  constructor(
    host: HTMLElement,
    private touch: boolean,
    private begin: (s: Setup) => void,
  ) {
    const mode = load('mode');
    this.mode = isMode(mode) ? mode : 'office';
    const shield = load('practice.shield') as DrillShield | null;
    this.shield = shield && SHIELD_IDS.includes(shield as never) ? shield : 'random';
    const saved = (load('practice.weapons') ?? '').split(',');
    this.weapons = WEAPONS.map((w) => w.id).filter((id) => saved.includes(id)).slice(0, MAX_WEAPONS);
    if (!this.weapons.length) this.weapons = [...BEGINNER_WEAPONS];

    this.root.setAttribute('aria-label', 'Main menu');
    this.root.hidden = true;
    // The playfield under it takes every touch as steering: keep these for buttons and scrolling.
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    host.appendChild(this.root);
    // Before the game reads its keys, so the press that starts a run doesn't also act in it.
    window.addEventListener('keydown', (e) => this.key(e), { capture: true });
  }

  show(screen: MenuScreen = 'main'): void {
    this.screen = screen;
    this.root.hidden = false;
    this.render();
  }

  hide(): void {
    this.root.hidden = true;
  }

  private start(s: Setup): void {
    this.hide();
    this.begin(s);
  }

  // ---------------------------------------------------------------- keys

  private key(e: KeyboardEvent): void {
    if (this.root.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const at = document.activeElement as HTMLElement | null;
    const typing = at?.tagName === 'INPUT';
    // Another window's text field, such as your name.
    if (typing && !this.root.contains(at)) return;
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (dir) {
      if (typing && dir[0]) return;
      this.move(dir[0], dir[1]);
    } else if (e.code === 'Escape') {
      if (this.screen !== 'main') this.show();
    } else if (e.code === 'Enter' || (!typing && (e.code === 'KeyZ' || e.code === 'Space'))) {
      if (e.repeat) return;
      if (typing) this.startRun();
      else if (at && this.root.contains(at)) at.click();
      else this.focusFirst();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  private stops(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('button, input')];
  }

  /** Focuses the nearest button in a direction. */
  private move(dx: number, dy: number): void {
    const at = document.activeElement as HTMLElement | null;
    if (!at || !this.root.contains(at)) return this.focusFirst();
    const others = this.stops().filter((s) => s !== at);
    const i = nearest(at.getBoundingClientRect(), others.map((s) => s.getBoundingClientRect()), dx, dy);
    if (i >= 0) this.focus(others[i]);
  }

  private focus(target: HTMLElement): void {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }

  private focusFirst(): void {
    const first = this.root.querySelector<HTMLElement>('[data-first]') ?? this.stops()[0];
    if (first) this.focus(first);
  }

  // ---------------------------------------------------------------- screens

  /** Draws the screen; `keep` is the data-id of the button to focus instead of the first. */
  private render(keep?: string): void {
    const scroll = keep ? (this.root.querySelector('.menu-scroll')?.scrollTop ?? 0) : 0;
    this.root.className = `menu menu--${this.screen}`;
    this.root.replaceChildren(...{ main: () => this.mainScreen(), run: () => this.runScreen(), practice: () => this.practiceScreen() }[this.screen]());
    const list = this.root.querySelector('.menu-scroll');
    if (list) list.scrollTop = scroll;
    // A name being typed in its window keeps the keyboard.
    if (document.activeElement?.tagName === 'INPUT') return;
    const kept = keep && this.root.querySelector<HTMLElement>(`[data-id="${CSS.escape(keep)}"]`);
    if (kept) this.focus(kept);
    else this.focusFirst();
  }

  private mainScreen(): HTMLElement[] {
    const date = dailyDate();
    const record = dailyRecord(date);
    // Each line under a name is short enough for one line on a small phone. A tick: today's was cleared.
    const mode = MODES[dailyMode(date)].name;
    const daily = record ? `${mode} · best ${record.best.toLocaleString('en-SG')}${record.cleared ? ' ✓' : ''}` : `${dateLabel(date)} · ${mode}`;
    const start = item('New run', 'Get your purchase approved', () => this.show('run'));
    start.dataset.first = '';
    const list = el('div', 'menu-items');
    list.append(
      start,
      item('Daily challenge', daily, () => this.start({ kind: 'daily' })),
      item('Practice', 'Swarms, escorts and bosses', () => this.show('practice')),
    );
    const keys = el('dl', 'menu-controls');
    for (const [k, what] of this.touch ? TOUCH_CONTROLS : CONTROLS) {
      const pair = el('div', '');
      pair.append(el('dt', '', k), el('dd', '', what));
      keys.append(pair);
    }
    const title = el('h1', 'menu-title', 'Noted with Thanks');
    const out = [title, el('p', 'menu-tagline', 'a corporate bullet hell game')];
    const trial = trialFromUrl(location.search);
    const level = levelFromUrl(location.search);
    const notes = [trial && trialLabel(trial), level > 1 && `new runs start at level ${level}`].filter(Boolean).join('\n');
    if (notes) out.push(el('p', 'menu-note', notes));
    // Only once there is a choice: until then, that skins exist is a secret.
    const skins = unlockedSkins();
    if (skins.length > 1) {
      const chosen = chosenSkin();
      list.append(
        this.chips('Skin', skins.map((id) => ({ id, label: SKINS[id].name, color: '#dfe6ff', on: id === chosen })), (id) => chooseSkin(id as SkinId)),
      );
    }
    return [...out, list, keys];
  }

  private head(title: string): HTMLElement {
    const bar = el('header', 'menu-head');
    bar.append(button('menu-back', '‹ Back', () => this.show()), el('h2', '', title));
    return bar;
  }

  private startRun(): void {
    this.start({ kind: 'run', mode: this.mode, seed: cleanSeed(this.seed) });
  }

  private runScreen(): HTMLElement[] {
    const modes = el('div', 'menu-modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'Difficulty');
    for (const id of MODE_IDS) {
      const b = item(MODES[id].name, MODES[id].blurb, () => {
        this.mode = id;
        save('mode', id);
        this.render(id);
      });
      b.classList.add(`menu-mode--${id}`);
      b.dataset.id = id;
      b.setAttribute('aria-pressed', String(id === this.mode));
      modes.append(b);
    }
    const label = el('label', 'menu-seed');
    const input = el('input', '');
    input.type = 'text';
    input.placeholder = 'random';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = this.seed;
    input.addEventListener('input', () => {
      const caret = input.selectionStart ?? 0;
      const kept = seedText(input.value.slice(0, caret)).length;
      this.seed = seedText(input.value);
      input.value = this.seed;
      input.setSelectionRange(kept, kept);
    });
    label.append(el('span', '', 'Seed'), input);
    const start = button('menu-start', 'Start run', () => this.startRun());
    start.dataset.first = '';
    return [
      this.head('New run'),
      modes,
      label,
      el('p', 'menu-help', 'Leave it empty for a new run. Spaces in a seed are ignored. The same seed and difficulty bring back the same departments, waves, bosses and card offers.'),
      start,
    ];
  }

  private practiceScreen(): HTMLElement[] {
    const tabs = el('div', 'menu-tabs');
    for (const { kind, label } of TABS) {
      const b = button('menu-tab', label, () => {
        this.tab = kind;
        this.render(kind);
        this.root.querySelector('.menu-scroll')!.scrollTop = 0;
      });
      b.dataset.id = kind;
      b.setAttribute('aria-pressed', String(kind === this.tab));
      tabs.append(b);
    }

    const weapons = this.chips(`Weapons (up to ${MAX_WEAPONS})`, WEAPONS.map((w) => ({ id: w.id, label: w.name, color: css(w.color), on: this.weapons.includes(w.id) })), (id) => {
      this.toggleWeapon(id as WeaponId);
    });
    const shields = this.chips(
      'Shield',
      [
        { id: 'random', label: 'Random', color: '#dfe6ff', on: this.shield === 'random' },
        ...SHIELD_IDS.map((id) => ({ id, label: SHIELDS[id].name, color: css(SHIELDS[id].color), on: this.shield === id })),
      ],
      (id) => {
        this.shield = id as DrillShield;
        save('practice.shield', id);
      },
    );

    const list = el('div', 'menu-scroll');
    for (const g of drillGroups(this.tab)) {
      const row = el('div', 'menu-grid');
      for (const { label, drill } of g.drills) {
        const id = JSON.stringify(drill);
        const b = button('menu-drill', label, () => this.practise(id, drill));
        b.dataset.id = id;
        if (id === this.lastDrill) b.dataset.first = '';
        row.append(b);
      }
      list.append(el('h3', '', g.title), row);
    }
    if (!list.querySelector('[data-first]')) list.querySelector<HTMLElement>('button')!.dataset.first = '';
    // A boss has a shield of its own.
    return [this.head('Practice'), weapons, ...(this.tab === 'boss' ? [] : [shields]), tabs, list];
  }

  private practise(id: string, drill: Drill): void {
    this.lastDrill = id;
    this.start({ kind: 'practice', drill, shield: this.shield, weapons: [...this.weapons] });
  }

  /** Puts a weapon in or takes it out: at least one, and one too many replaces the one picked first. */
  private toggleWeapon(id: WeaponId): void {
    if (!this.weapons.includes(id)) this.weapons = [...this.weapons, id].slice(-MAX_WEAPONS);
    else if (this.weapons.length > 1) this.weapons = this.weapons.filter((w) => w !== id);
    save('practice.weapons', this.weapons.join());
  }

  /** A labelled row of small buttons, each on or off. */
  private chips(title: string, chips: { id: string; label: string; color: string; on: boolean }[], pick: (id: string) => void): HTMLElement {
    const box = el('div', 'menu-chips');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', title);
    box.append(el('span', 'menu-label', title));
    for (const c of chips) {
      const b = button('menu-chip', c.label, () => {
        pick(c.id);
        this.render(c.id);
      });
      b.dataset.id = c.id;
      b.style.setProperty('--chip', c.color);
      b.setAttribute('aria-pressed', String(c.on));
      box.append(b);
    }
    return box;
  }
}

/**
 * The way back to the menu, at the bottom of the paused or finished game: click it, or press its key.
 * With a run under way it asks once more.
 */
export class ExitButton {
  private button: HTMLButtonElement;
  private key = 'KeyQ';
  private sure = false;

  constructor(
    host: HTMLElement,
    private touch: boolean,
    /** Whether leaving now would lose a run. */
    private atStake: () => boolean,
    private leave: () => void,
  ) {
    this.button = button('menu-exit', '', () => this.press());
    this.button.hidden = true;
    host.appendChild(this.button);
    window.addEventListener('keydown', (e) => {
      if (!this.button.hidden && e.code === this.key && !e.repeat && document.activeElement?.tagName !== 'INPUT') this.press();
    });
  }

  /** `to`: where it leads. Paused, Escape resumes, so the key is Q; at the end it is Escape, which nobody presses while dodging. */
  show(paused: boolean, to: string): void {
    this.key = paused ? 'KeyQ' : 'Escape';
    this.sure = false;
    this.button.textContent = this.touch ? to : `${to} (${paused ? 'Q' : 'Esc'})`;
    this.button.hidden = false;
  }

  hide(): void {
    this.button.hidden = true;
  }

  private press(): void {
    if (this.atStake() && !this.sure) {
      this.sure = true;
      this.button.textContent = 'Leave this run? Press again';
      return;
    }
    this.leave();
  }
}

/** A large menu button: a name, and a line about it. */
function item(name: string, about: string, onClick: () => void): HTMLButtonElement {
  const b = button('menu-item', '', onClick);
  b.append(el('b', '', name), el('span', '', about));
  return b;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

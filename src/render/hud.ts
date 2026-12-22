import { Container, Graphics, Text } from 'pixi.js';
import { H, PLAYER, W } from '../config';
import type { WeaponDef } from '../weapons/weapons';
import { HEADER_H } from './gridView';
import { FONT, heartPath, mix, neon } from './shapes';

/** For the title screen's key list, whose columns line up only in a monospace font. */
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

const SCORE = 0xc5d0ff;
const HEART = 0xff5f93;
/** Hearts sit this far apart (px). */
const HEART_GAP = 19;

export const BOMB_COLOR = 0xffd76a;

export interface HudState {
  score: number;
  lives: number;
  bombs: number;
  weapon: number;
  /** Indices of the weapons you can use, in key order (all of them outside a run). */
  loadout: number[];
  /** Level of each weapon, by index (1 = base). */
  levels: number[];
  /** Multitasking: how much of the current weapon's turn is left (0–1); 0 without it. */
  turnLeft: number;
  windX: number;
  windY: number;
  banner: string;
  caption: string;
  /** Small status line under the wind gauge (the sandbox's settings). */
  status: string;
}

const SLOT_H = 20;
const SLOT_GAP = 4;
/** Weapons a run lets you carry. */
const RUN_SLOTS = 3;

/**
 * Where n weapon slots go: at the top, so the bottom, where you dodge, stays clear. The 3 of
 * a run fit between the score and the wind gauge; the sandbox's 7 get a row under them.
 */
function slotRow(n: number, large: boolean): { x: number; y: number; w: number } {
  if (n > RUN_SLOTS) return { x: 8, y: HEADER_H + 51, w: Math.floor((W - 16 - (n - 1) * SLOT_GAP) / n) };
  // The score is wider when its text is larger.
  const x = large ? 112 : 90;
  return { x, y: HEADER_H + 5, w: Math.floor((W - 98 - x - (RUN_SLOTS - 1) * SLOT_GAP) / RUN_SLOTS) };
}

/** Score, lives, bombs, weapon slots and a wind gauge. Text is only rebuilt when it changes. */
export class Hud {
  readonly view = new Container();
  private score = new Text({ text: '', style: { fontFamily: FONT, fontSize: 16, fill: SCORE } });
  private lives = new Graphics();
  private bombs = new Graphics();
  private slots: { box: Graphics; label: Text }[] = [];
  /** A bar along the bottom of the current weapon's slot, running out with its turn (Multitasking). */
  private turn = new Graphics();
  private wind = new Graphics();
  private windLabel = new Text({ text: 'WIND', style: { fontFamily: FONT, fontSize: 10, fill: 0x8fa0c8 } });
  private banner = new Text({
    text: '',
    style: { fontFamily: MONO, fontSize: 16, fill: 0xdfe6ff, align: 'center' },
  });
  /** Dark backing for the banner and caption, so the grid doesn't run through the text. */
  private panel = new Graphics();
  private caption = new Text({
    text: '',
    style: { fontFamily: FONT, fontSize: 13, fill: 0xdfe8ff, align: 'center', lineHeight: 18 },
  });
  private status = new Text({
    text: '',
    style: { fontFamily: FONT, fontSize: 10, fill: 0xb8c4e0, align: 'center', lineHeight: 14 },
  });
  private last: Partial<HudState> = {};
  private lastLoadout = '';
  /** Larger text, for when the playfield is drawn small (phones); see setLarge. */
  private large = false;
  private touch = false;

  constructor(private weapons: WeaponDef[]) {
    this.score.position.set(8, HEADER_H + 4);
    this.placeLives();
    this.windLabel.position.set(W - 86, HEADER_H + 14);
    this.wind.position.set(W - 26, HEADER_H + 22);
    this.banner.anchor.set(0.5);
    this.banner.position.set(W / 2, H * 0.4);
    this.caption.anchor.set(0.5, 0);
    this.caption.position.set(W / 2, 250);
    this.caption.alpha = 0.9;
    this.status.anchor.set(0.5, 0);
    this.status.position.set(W / 2, 92);
    this.view.addChild(this.score, this.lives, this.bombs, this.wind, this.windLabel, this.panel, this.banner, this.caption, this.status);
    // One slot per weapon; only those in the loadout are shown (see layout).
    weapons.forEach((w) => {
      const box = new Graphics();
      const label = new Text({ text: w.name, style: { fontFamily: FONT, fontSize: 12, fill: w.color } });
      label.anchor.set(0.5);
      this.slots.push({ box, label });
      this.view.addChild(box, label);
    });
    this.view.addChild(this.turn);
  }

  /** Shows the loadout's slots, numbered by key; none with touch controls, whose buttons name the weapons. */
  private layout(s: HudState): void {
    const { x, y, w } = slotRow(s.loadout.length, this.large);
    this.slots.forEach(({ box, label }, i) => {
      const k = s.loadout.indexOf(i);
      box.visible = label.visible = k >= 0 && !this.touch;
      if (k < 0) return;
      box.position.set(x + k * (w + SLOT_GAP), y);
      label.position.set(box.x + w / 2, box.y + SLOT_H / 2);
      const lv = s.levels[i] ?? 1;
      label.text = `${k + 1} ${this.weapons[i].name}${lv > 1 ? ` Lv${lv}` : ''}`;
      label.style.fontSize = w < 80 ? 9 : this.large ? 14 : 12;
      // A long name with a level is squeezed to fit.
      label.scale.set(1);
      label.scale.set(Math.min(1, (w - 8) / label.width));
    });
  }

  /**
   * Larger text when the playfield is drawn small (a phone shows it at about 80%), so
   * every label is still 12px or more on screen. Long lines of the banner wrap.
   */
  setLarge(on: boolean): void {
    if (on === this.large) return;
    this.large = on;
    const k = (n: number) => (on ? Math.round(n * 1.35) : n);
    this.score.style.fontSize = k(16);
    this.placeLives();
    this.windLabel.style.fontSize = k(10);
    // Left of the gauge.
    this.windLabel.position.set(on ? W - 92 : W - 86, HEADER_H + (on ? 13 : 14));
    this.banner.style.fontSize = on ? 20 : 16;
    this.banner.style.wordWrap = on;
    this.banner.style.wordWrapWidth = W - 32;
    this.caption.style.fontSize = k(13);
    this.caption.style.lineHeight = on ? 23 : 18;
    this.status.style.fontSize = k(10);
    this.status.style.lineHeight = on ? 18 : 14;
    this.placeBombs();
    this.drawPanel();
    this.lastLoadout = ''; // relayout the slots with the new size
  }

  /** With touch controls, the weapon slots are left out: the buttons under the playfield show the same. */
  setTouch(): void {
    this.touch = true;
    this.lastLoadout = '';
  }

  sync(s: HudState): void {
    const l = this.last;
    if (l.score !== s.score) this.score.text = s.score.toString().padStart(7, '0');
    if (l.lives !== s.lives) this.drawLives(s.lives);
    if (l.bombs !== s.bombs) this.drawBombs(s.bombs);
    if (l.lives !== s.lives) this.placeBombs(s.lives);
    const loadout = `${s.loadout.join(',')}|${s.levels.join(',')}`;
    const relayout = loadout !== this.lastLoadout;
    if (relayout) {
      this.lastLoadout = loadout;
      this.layout(s);
    }
    if (l.weapon !== s.weapon || relayout) {
      const { w } = slotRow(s.loadout.length, this.large);
      this.slots.forEach(({ box, label }, i) => {
        const on = i === s.weapon;
        const c = this.weapons[i].color;
        // Solid behind the name, so the grid doesn't run through it.
        box.clear().roundRect(0, 0, w, SLOT_H, 4).fill({ color: mix(0x04050c, c, on ? 0.18 : 0.03), alpha: 0.9 });
        if (on) {
          // A halo of its own: the HUD is drawn above the bloom.
          for (const [width, alpha] of [[9, 0.1], [5, 0.18]]) box.roundRect(0, 0, w, SLOT_H, 4).stroke({ width, color: c, alpha });
          neon(box, (p) => p.roundRect(0, 0, w, SLOT_H, 4), c);
        } else box.roundRect(0, 0, w, SLOT_H, 4).stroke({ width: 1, color: c, alpha: 0.35 });
        label.style.fill = on ? mix(c, 0xffffff, 0.4) : c;
        label.alpha = on ? 1 : 0.65;
      });
    }
    if (l.turnLeft !== s.turnLeft || l.weapon !== s.weapon || relayout) this.drawTurn(s);
    if (l.windX !== s.windX || l.windY !== s.windY) this.drawWind(s.windX, s.windY);
    if (l.banner !== s.banner) this.banner.text = s.banner;
    if (l.caption !== s.caption) this.caption.text = s.caption;
    if (l.banner !== s.banner || l.caption !== s.caption) this.drawPanel();
    if (l.status !== s.status) this.status.text = s.status;
    Object.assign(this.last, s);
  }

  private drawTurn(s: HudState): void {
    const g = this.turn.clear();
    const { box } = this.slots[s.weapon];
    if (!s.turnLeft || !box.visible) return;
    const { w } = slotRow(s.loadout.length, this.large);
    g.rect(box.x + 4, box.y + SLOT_H - 3, (w - 8) * s.turnLeft, 2).fill(0xffffff);
  }

  /** A dark panel behind the banner or the caption, whichever is showing. */
  private drawPanel(): void {
    const g = this.panel.clear();
    for (const t of [this.banner, this.caption]) {
      if (!t.text) continue;
      const w = Math.min(W - 8, t.width + 36);
      const x = W / 2 - w / 2;
      const y = t.y - t.anchor.y * t.height - 14;
      g.rect(x, y, w, t.height + 28).fill({ color: 0x04060f, alpha: 0.86 }).stroke({ width: 1, color: 0x5f74e0, alpha: 0.7 });
    }
  }

  /** A heart per life left; lives lost from the starting ones stay as dim outlines. */
  private drawLives(n: number): void {
    const g = this.lives.clear();
    for (let i = 0; i < Math.max(n, PLAYER.lives); i++) {
      const path = (p: Graphics) => heartPath(p, 9 + i * HEART_GAP, 0);
      if (i >= n) {
        path(g);
        g.stroke({ width: 1.2, color: 0x9a90a8, alpha: 0.4 });
        continue;
      }
      path(g);
      g.stroke({ width: 5, color: HEART, alpha: 0.18 });
      neon(g, path, HEART);
    }
  }

  private placeLives(): void {
    this.lives.position.set(8, HEADER_H + (this.large ? 44 : 36));
    this.lives.scale.set(this.large ? 1.35 : 1);
  }

  /** One small bomb (a ball with a lit fuse) per bomb left. */
  private drawBombs(n: number): void {
    const g = this.bombs.clear();
    for (let i = 0; i < n; i++) {
      const x = 5 + i * 16;
      g.circle(x, 0, 5).stroke({ width: 5, color: BOMB_COLOR, alpha: 0.16 });
      neon(g, (p) => p.circle(x, 0, 5), BOMB_COLOR, 1, 1.6);
      neon(g, (p) => p.moveTo(x + 3.5, -4).lineTo(x + 6, -7), BOMB_COLOR, 1, 1.4);
      g.circle(x + 6.5, -7.5, 1.5).fill(0xffffff);
    }
  }

  /** The bombs sit just right of the lives. */
  private placeBombs(lives = this.last.lives ?? PLAYER.lives): void {
    const k = this.large ? 1.35 : 1;
    this.bombs.position.set(8 + (Math.max(lives, PLAYER.lives) * HEART_GAP + 14) * k, this.lives.y);
    this.bombs.scale.set(k);
  }

  private drawWind(x: number, y: number): void {
    const g = this.wind.clear();
    g.circle(0, 0, 16).stroke({ width: 1, color: 0x8fa0c8, alpha: 0.5 });
    const mag = Math.hypot(x, y);
    if (mag < 0.02) {
      g.circle(0, 0, 2).fill(0x8fa0c8);
      return;
    }
    const len = Math.min(16, 5 + mag * 7);
    const a = Math.atan2(y, x);
    const ex = Math.cos(a) * len;
    const ey = Math.sin(a) * len;
    g.moveTo(-ex, -ey).lineTo(ex, ey).stroke({ width: 2, color: 0xcfe0ff });
    const hx = Math.cos(a + 2.6) * 6;
    const hy = Math.sin(a + 2.6) * 6;
    const kx = Math.cos(a - 2.6) * 6;
    const ky = Math.sin(a - 2.6) * 6;
    g.poly([ex, ey, ex + hx, ey + hy, ex + kx, ey + ky]).fill(0xcfe0ff);
  }
}

import { Container, Graphics, Text } from 'pixi.js';
import { H, W } from '../config';
import type { WeaponDef } from '../weapons/weapons';

const FONT = 'ui-monospace, Menlo, Consolas, monospace';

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
  windX: number;
  windY: number;
  banner: string;
  caption: string;
  /** Small status line under the wind gauge (the sandbox's settings). */
  status: string;
}

/** Width of each weapon slot when n share the bottom of the screen. */
function slotWidth(n: number): number {
  const share = Math.floor((W - 16 - (Math.max(1, n) - 1) * 4) / Math.max(1, n));
  // No wider than with a full loadout of 3: one weapon doesn't span the screen.
  return Math.min(share, MAX_SLOT);
}

/** A slot's width when you carry 3 weapons, the most a run allows. */
const MAX_SLOT = Math.floor((W - 16 - 2 * 4) / 3);

/** Score, lives, weapon slots and a wind gauge. Text is only rebuilt when it changes. */
export class Hud {
  readonly view = new Container();
  private score = new Text({ text: '', style: { fontFamily: FONT, fontSize: 14, fill: 0xffffff } });
  private lives = new Text({ text: '', style: { fontFamily: FONT, fontSize: 14, fill: 0xff8fb0 } });
  private bombs = new Graphics();
  private slots: { box: Graphics; label: Text }[] = [];
  private wind = new Graphics();
  private windLabel = new Text({ text: 'WIND', style: { fontFamily: FONT, fontSize: 10, fill: 0x8fa0c8 } });
  private banner = new Text({
    text: '',
    style: { fontFamily: FONT, fontSize: 16, fill: 0xffe58a, align: 'center' },
  });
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
  private fontSize: number;
  /** Larger text, for when the playfield is drawn small (phones); see setLarge. */
  private large = false;

  constructor(private weapons: WeaponDef[]) {
    this.score.position.set(8, 8);
    this.lives.position.set(8, 26);
    this.windLabel.position.set(W - 60, 8);
    this.wind.position.set(W - 34, 30);
    this.banner.anchor.set(0.5);
    this.banner.position.set(W / 2, H * 0.4);
    this.caption.anchor.set(0.5, 0);
    this.caption.position.set(W / 2, 250);
    this.caption.alpha = 0.9;
    this.status.anchor.set(0.5, 0);
    this.status.position.set(W / 2, 48);
    this.view.addChild(this.score, this.lives, this.bombs, this.wind, this.windLabel, this.banner, this.caption, this.status);
    // One slot per weapon; only those in the loadout are shown (see layout).
    this.fontSize = slotWidth(weapons.length) < 80 ? 9 : 12;
    weapons.forEach((w) => {
      const box = new Graphics();
      const label = new Text({ text: w.name, style: { fontFamily: FONT, fontSize: this.fontSize, fill: w.color } });
      label.anchor.set(0.5);
      this.slots.push({ box, label });
      this.view.addChild(box, label);
    });
  }

  /** Shows the loadout's slots, sharing the screen's width, numbered by key. */
  private layout(s: HudState): void {
    const w = slotWidth(s.loadout.length);
    this.slots.forEach(({ box, label }, i) => {
      const k = s.loadout.indexOf(i);
      box.visible = label.visible = k >= 0;
      if (k < 0) return;
      box.position.set(8 + k * (w + 4), H - 32);
      label.position.set(box.x + w / 2, box.y + 12);
      const lv = s.levels[i] ?? 1;
      label.text = `${k + 1} ${this.weapons[i].name}${lv > 1 ? ` Lv${lv}` : ''}`;
      label.style.fontSize = w < 80 ? 9 : this.large ? 15 : 12;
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
    this.score.style.fontSize = k(14);
    this.lives.style.fontSize = k(14);
    this.lives.position.set(8, on ? 30 : 26);
    this.windLabel.style.fontSize = k(10);
    // Larger, it sits left of the gauge instead of above it.
    this.windLabel.position.set(on ? W - 92 : W - 60, on ? 21 : 8);
    this.banner.style.fontSize = on ? 20 : 16;
    this.banner.style.wordWrap = on;
    this.banner.style.wordWrapWidth = W - 32;
    this.caption.style.fontSize = k(13);
    this.caption.style.lineHeight = on ? 23 : 18;
    this.status.style.fontSize = k(10);
    this.status.style.lineHeight = on ? 18 : 14;
    this.placeBombs();
    this.lastLoadout = ''; // relayout the slots with the new size
  }

  sync(s: HudState): void {
    const l = this.last;
    if (l.score !== s.score) this.score.text = `SCORE ${s.score.toString().padStart(7, '0')}`;
    if (l.lives !== s.lives) this.lives.text = '♥ '.repeat(Math.max(0, s.lives)).trim() || '—';
    if (l.bombs !== s.bombs) this.drawBombs(s.bombs);
    if (l.lives !== s.lives) this.placeBombs();
    const loadout = `${s.loadout.join(',')}|${s.levels.join(',')}`;
    const relayout = loadout !== this.lastLoadout;
    if (relayout) {
      this.lastLoadout = loadout;
      this.layout(s);
    }
    if (l.weapon !== s.weapon || relayout) {
      const w = slotWidth(s.loadout.length);
      this.slots.forEach(({ box, label }, i) => {
        const on = i === s.weapon;
        const c = this.weapons[i].color;
        box.clear().roundRect(0, 0, w, 24, 4).fill({ color: c, alpha: on ? 0.22 : 0.05 }).stroke({
          width: on ? 2 : 1,
          color: c,
          alpha: on ? 1 : 0.35,
        });
        label.alpha = on ? 1 : 0.5;
      });
    }
    if (l.windX !== s.windX || l.windY !== s.windY) this.drawWind(s.windX, s.windY);
    if (l.banner !== s.banner) this.banner.text = s.banner;
    if (l.caption !== s.caption) this.caption.text = s.caption;
    if (l.status !== s.status) this.status.text = s.status;
    Object.assign(this.last, s);
  }

  /** One small bomb (a ball with a lit fuse) per bomb left. */
  private drawBombs(n: number): void {
    const g = this.bombs.clear();
    for (let i = 0; i < n; i++) {
      const x = 5 + i * 16;
      g.circle(x, 0, 5).fill(BOMB_COLOR);
      g.moveTo(x + 3, -4).lineTo(x + 6, -7).stroke({ width: 1.5, color: BOMB_COLOR });
      g.circle(x + 6.5, -7.5, 1.5).fill(0xffffff);
    }
  }

  /** The bombs sit just right of the lives. */
  private placeBombs(): void {
    const { x, y, width, height } = this.lives;
    this.bombs.position.set(x + width + 14, y + height / 2 + 1);
    this.bombs.scale.set(this.large ? 1.35 : 1);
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

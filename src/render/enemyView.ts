import { Container, Graphics } from 'pixi.js';
import type { Enemy } from '../enemies/enemy';
import { BURST_THRESHOLD, SHIELDS } from '../shields/shields';

interface Sprite {
  root: Container;
  body: Graphics;
  ring: Graphics;
  bar: Graphics;
  type: string;
}

/** One small container per enemy: body, shield ring (style per shield type), shield bar. */
export class EnemyView {
  readonly view = new Container();
  private sprites = new Map<number, Sprite>();

  sync(enemies: Enemy[], tick: number): void {
    const seen = new Set<number>();
    for (const e of enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let sp = this.sprites.get(e.id);
      if (!sp) {
        sp = this.make(e);
        this.sprites.set(e.id, sp);
      }
      sp.root.position.set(e.x, e.y);
      this.drawShield(sp, e, tick);
    }
    for (const [id, sp] of this.sprites) {
      if (!seen.has(id)) {
        sp.root.destroy({ children: true });
        this.sprites.delete(id);
      }
    }
  }

  private make(e: Enemy): Sprite {
    const root = new Container();
    const body = new Graphics();
    const ring = new Graphics();
    const bar = new Graphics();
    const r = e.shield.radius;
    if (e.kind === 'boss') {
      body.poly([0, 26, 30, 4, 22, -18, 0, -10, -22, -18, -30, 4]).fill(0x3a2a4a).stroke({ width: 2, color: 0xe8d5ff });
      body.circle(0, 2, 8).fill(0xff6b8a);
    } else {
      body.poly([0, 14, 13, 0, 8, -11, -8, -11, -13, 0]).fill(0x2b2f45).stroke({ width: 1.5, color: 0xc9d2f0 });
      body.circle(0, 0, 4).fill(0xff6b8a);
    }
    bar.position.set(-r, -r - 10);
    root.addChild(body, ring, bar);
    this.view.addChild(root);
    return { root, body, ring, bar, type: '' };
  }

  private drawShield(sp: Sprite, e: Enemy, tick: number): void {
    const s = e.shield;
    const def = SHIELDS[s.type];
    const c = def.color;
    const r = s.radius;
    const frac = s.max > 0 ? s.value / s.max : 0;
    const flash = e.flash > 0 ? 0.5 : 0;
    const locked = s.locked > 0;
    const alpha = locked ? 0.25 + 0.25 * Math.sin(tick * 0.5) : 0.35 + 0.5 * frac + flash;

    const g = sp.ring.clear();
    g.circle(0, 0, r).fill({ color: c, alpha: 0.06 + flash * 0.3 });
    if (s.type === 'normal') {
      g.circle(0, 0, r).stroke({ width: 2.5, color: c, alpha });
    } else if (s.type === 'amplify') {
      g.circle(0, 0, r).stroke({ width: 2, color: c, alpha });
      g.circle(0, 0, r - 5).stroke({ width: 1, color: c, alpha: alpha * 0.7 });
    } else {
      // Burst: dashed ring that slowly turns, plus an inner arc showing stored charge.
      const dashes = 12;
      const rot = tick * 0.01;
      for (let i = 0; i < dashes; i++) {
        const a0 = rot + (i / dashes) * Math.PI * 2;
        g.moveTo(Math.cos(a0) * r, Math.sin(a0) * r)
          .arc(0, 0, r, a0, a0 + (Math.PI * 2) / dashes / 2)
          .stroke({ width: 2.5, color: c, alpha });
      }
      const ch = s.charge / BURST_THRESHOLD;
      if (ch > 0) {
        g.moveTo(0, -(r - 5)).arc(0, 0, r - 5, -Math.PI / 2, -Math.PI / 2 + ch * Math.PI * 2).stroke({
          width: 3,
          color: 0xffffff,
          alpha: 0.4 + 0.5 * ch,
        });
      }
    }
    const w = r * 2;
    sp.bar.clear().rect(0, 0, w, 3).fill({ color: 0x000000, alpha: 0.5 }).rect(0, 0, w * frac, 3).fill(c);
  }
}

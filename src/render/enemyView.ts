import { Container, Graphics } from 'pixi.js';
import type { Enemy } from '../enemies/enemy';
import { SHIELDS } from '../shields/shields';
import { drawEnvelope } from './shapes';

interface Sprite {
  root: Container;
  body: Graphics;
  ring: Graphics;
  bar: Graphics;
  type: string;
}

/** One small container per enemy: envelope icon, shield ring (style per shield type), shield bar. */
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
    // Enemies are emails: an envelope icon inside a circular shield.
    if (e.kind === 'boss') drawEnvelope(body, 60, 40);
    else {
      // Small (swarm) enemies get a smaller envelope so it stays inside the shield.
      const w = Math.min(26, r * 1.2);
      drawEnvelope(body, w, w * 0.7);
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
    if (s.type === 'plain') {
      g.circle(0, 0, r).stroke({ width: 2.5, color: c, alpha });
    } else if (s.type === 'alignment') {
      // Alignment: a double ring, an echo of an echo.
      g.circle(0, 0, r).stroke({ width: 2, color: c, alpha });
      g.circle(0, 0, r * 0.78).stroke({ width: 1.5, color: c, alpha: alpha * 0.7 });
    } else if (s.type === 'granularity') {
      // Granularity: a heavy ring that breathes slowly.
      g.circle(0, 0, r).stroke({ width: 4 + Math.sin(tick * 0.03), color: c, alpha });
    } else if (s.type === 'resilience') {
      // Resilience: a ring, plus a pulsing inner ring while it is regenerating.
      g.circle(0, 0, r).stroke({ width: 2.5, color: c, alpha });
      const regen = SHIELDS.resilience.regen!;
      if (s.sinceHit > regen.delay && s.value < s.max) {
        const k = (tick % 30) / 30;
        g.circle(0, 0, r * (0.4 + 0.55 * k)).stroke({ width: 2, color: c, alpha: 0.7 * (1 - k) });
      }
    } else if (s.type === 'disruption') {
      // Disruption: a ring with a little crown of three points on top.
      g.circle(0, 0, r).stroke({ width: 2.5, color: c, alpha });
      for (const dx of [-0.45, 0, 0.45]) {
        const x = dx * r;
        const y = -Math.sqrt(r * r - x * x);
        g.poly([x - 3, y + 1, x, y - (dx === 0 ? 8 : 6), x + 3, y + 1]).fill({ color: c, alpha });
      }
    } else if (s.type === 'synergy') {
      // Synergy: two rings, the outer one slowly pulsing outward.
      g.circle(0, 0, r).stroke({ width: 2.5, color: c, alpha });
      const k = (tick % 60) / 60;
      g.circle(0, 0, r + 2 + 8 * k).stroke({ width: 1.5, color: c, alpha: alpha * (1 - k) });
    } else if (s.type === 'leverage') {
      g.circle(0, 0, r).stroke({ width: 2, color: c, alpha });
      g.circle(0, 0, r - 5).stroke({ width: 1, color: c, alpha: alpha * 0.7 });
    } else {
      // Blitz: dashed ring that slowly turns, plus an inner arc showing stored charge.
      const dashes = 12;
      const rot = tick * 0.01;
      for (let i = 0; i < dashes; i++) {
        const a0 = rot + (i / dashes) * Math.PI * 2;
        g.moveTo(Math.cos(a0) * r, Math.sin(a0) * r)
          .arc(0, 0, r, a0, a0 + (Math.PI * 2) / dashes / 2)
          .stroke({ width: 2.5, color: c, alpha });
      }
      const ch = s.charge / s.burstThreshold;
      if (ch > 0) {
        g.moveTo(0, -(r - 5)).arc(0, 0, r - 5, -Math.PI / 2, -Math.PI / 2 + ch * Math.PI * 2).stroke({
          width: 3,
          color: 0xffffff,
          alpha: 0.4 + 0.5 * ch,
        });
      }
    }
    const w = r * 2;
    const bar = sp.bar.clear().rect(0, 0, w, 3).fill({ color: 0x000000, alpha: 0.5 }).rect(0, 0, w * frac, 3).fill(c);
    // More than one shield bar (a boss): a pip per bar above it, centred. Cleared bars
    // are hollow; the current one and those to come are filled in their shield's colour.
    const n = e.phases.length;
    if (n > 1) {
      const pw = 16;
      const gap = 5;
      const x0 = (w - (n * pw + (n - 1) * gap)) / 2;
      for (let i = 0; i < n; i++) {
        const pc = SHIELDS[e.phases[i].shield].color;
        const x = x0 + i * (pw + gap);
        if (i < e.phase) bar.rect(x, -11, pw, 6).stroke({ width: 1.5, color: pc, alpha: 0.5 });
        else bar.rect(x, -11, pw, 6).fill({ color: pc, alpha: i === e.phase ? 1 : 0.75 });
      }
    }
  }
}

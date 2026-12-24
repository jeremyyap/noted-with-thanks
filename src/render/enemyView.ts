import { Container, Graphics } from 'pixi.js';
import { INVULNERABLE_TICKS, type Enemy } from '../enemies/enemy';
import { regenOf, SHIELDS } from '../shields/shields';
import type { Skin } from '../run/skins';
import { drawCup, drawEnvelope, drawSheet, mix, NEON_LINE, neon } from './shapes';

interface Sprite {
  root: Container;
  body: Graphics;
  ring: Graphics;
  bar: Graphics;
  /** The shield and skin it was last drawn for. */
  drawn: string;
}

/** One small container per enemy: envelope in its shield's colour, shield ring (style per shield type), shield bar. */
export class EnemyView {
  readonly view = new Container();
  /** Set by the game when one starts. */
  icon: Skin['enemy'] = 'envelope';
  private sprites = new Map<number, Sprite>();

  sync(enemies: Enemy[], tick: number): void {
    const seen = new Set<number>();
    for (const e of enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let sp = this.sprites.get(e.id);
      if (!sp) {
        sp = this.make();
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

  private make(): Sprite {
    const root = new Container();
    const body = new Graphics();
    const ring = new Graphics();
    const bar = new Graphics();
    // Enemies are emails: an envelope (or a skin's own icon) inside a circular shield (drawn in drawShield).
    root.addChild(body, ring, bar);
    this.view.addChild(root);
    return { root, body, ring, bar, drawn: '' };
  }

  private drawShield(sp: Sprite, e: Enemy, tick: number): void {
    const s = e.shield;
    const def = SHIELDS[s.type];
    const c = def.color;
    const r = s.radius;
    const locked = Math.min(1, s.locked / INVULNERABLE_TICKS);
    // While a boss can't be hurt, its bar fills up.
    const frac = s.max > 0 ? (s.value / s.max) * (1 - locked) : 0;
    const flash = e.flash > 0 ? 0.5 : 0;
    const alpha = locked ? 0.25 : Math.min(1, 0.5 + 0.45 * frac + flash);

    const look = `${this.icon} ${s.type}`;
    if (sp.drawn !== look) {
      // A new sprite, or a boss changing shields: the envelope takes the shield's colour.
      sp.drawn = look;
      // Small (swarm) enemies get a smaller envelope so it stays inside the shield.
      const w = e.kind === 'boss' ? 58 : Math.min(26, r * 1.2);
      const color = mix(c, 0xffffff, 0.3);
      if (this.icon === 'cup') drawCup(sp.body, w * 1.25, color);
      else if (this.icon === 'sheet') drawSheet(sp.body, w, color);
      else drawEnvelope(sp.body, w, w * 0.68, color);
      sp.bar.position.set(-r, -r - 10);
    }
    sp.body.alpha = Math.min(1, alpha + 0.15);

    const g = sp.ring.clear();
    const line = r < 18 ? NEON_LINE * 0.8 : e.kind === 'boss' ? NEON_LINE * 1.3 : NEON_LINE;
    /** A neon circle: radius, share of the shield's alpha, width. */
    const ring = (radius: number, k = 1, width = line, color = c) => neon(g, (p) => p.circle(0, 0, radius), color, alpha * k, width);
    /** A pulsing inner ring in Resilience's green, on any shield while it is healing. */
    const healing = () => {
      const k = (tick % 30) / 30;
      ring(r * (0.4 + 0.55 * k), 1 - k, line, SHIELDS.resilience.color);
    };
    g.circle(0, 0, r).fill({ color: c, alpha: 0.07 + flash * 0.4 });
    if (s.type === 'plain' || s.type === 'disruption') {
      // Disruption: told from Plain by its orange.
      ring(r);
    } else if (s.type === 'alignment') {
      // Alignment: a double ring, an echo of an echo.
      ring(r);
      ring(r * 0.78, 0.7, line * 0.7);
    } else if (s.type === 'granularity') {
      // Granularity: a heavy ring that breathes slowly.
      ring(r, 1, line * 2 + 0.6 * Math.sin(tick * 0.03));
    } else if (s.type === 'resilience') {
      // Resilience: a ring, plus a pulsing inner ring while it is regenerating.
      ring(r);
      if (s.sinceHit > regenOf(s)!.delay && s.value < s.max) healing();
    } else if (s.type === 'synergy') {
      // Synergy: two rings, the outer one slowly pulsing outward.
      ring(r);
      const k = (tick % 60) / 60;
      ring(r + 2 + 8 * k, 1 - k, line * 0.6);
    } else if (s.type === 'leverage') {
      ring(r);
      ring(r - 5, 0.7, line * 0.6);
    } else {
      // Blitz: dashed ring that slowly turns, plus an inner arc showing stored charge.
      const dashes = 12;
      const rot = tick * 0.01;
      const path = (p: Graphics) => {
        for (let i = 0; i < dashes; i++) {
          const a0 = rot + (i / dashes) * Math.PI * 2;
          p.moveTo(Math.cos(a0) * r, Math.sin(a0) * r).arc(0, 0, r, a0, a0 + (Math.PI * 2) / dashes / 2);
        }
      };
      neon(g, path, c, alpha, line);
      const ch = s.charge / s.burstThreshold;
      if (ch > 0) {
        neon(g, (p) => p.moveTo(0, -(r - 5)).arc(0, 0, r - 5, -Math.PI / 2, -Math.PI / 2 + ch * Math.PI * 2), 0xdfe4ff, 0.4 + 0.5 * ch, line);
      }
    }
    if (e.healer) healing();
    // A boss that can't be hurt yet is faint, inside an arc that runs down until it can.
    if (locked) neon(g, (p) => p.moveTo(0, -(r + 8)).arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + locked * Math.PI * 2), c, 0.8, line);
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

import { Particle, ParticleContainer, Rectangle } from 'pixi.js';
import type { Rng } from '../core/rng';
import { H, W } from '../config';
import type { Wind } from '../stage/wind';
import type { Textures } from './textures';

const N = 90;

/** Faint streaks drifting with the wind, so the player can see which way it blows. */
export class WindView {
  readonly view: ParticleContainer;
  private parts: Particle[] = [];
  private speeds: number[] = [];

  constructor(tex: Textures, private rng: Rng) {
    this.view = new ParticleContainer({
      texture: tex.streak,
      dynamicProperties: { position: true, color: true, vertex: true, rotation: true },
    });
    this.view.boundsArea = new Rectangle(0, 0, W, H);
    for (let i = 0; i < N; i++) {
      const p = new Particle({ texture: tex.streak, x: rng.range(0, W), y: rng.range(0, H), alpha: 0 });
      this.parts.push(p);
      this.speeds.push(rng.range(4, 9));
    }
    this.view.addParticle(...this.parts);
  }

  sync(wind: Wind): void {
    const mag = Math.hypot(wind.x, wind.y);
    const alpha = Math.min(0.35, mag * 0.25);
    const ang = Math.atan2(wind.y, wind.x);
    for (let i = 0; i < N; i++) {
      const p = this.parts[i];
      p.alpha = alpha;
      if (mag < 0.02) continue;
      p.rotation = ang;
      p.scaleX = 0.6 + mag * 0.8;
      p.x += wind.x * this.speeds[i];
      p.y += wind.y * this.speeds[i] + 0.6;
      if (p.x < -12) p.x += W + 24;
      if (p.x > W + 12) p.x -= W + 24;
      if (p.y > H + 4) {
        p.y = -4;
        p.x = this.rng.range(0, W);
      }
      if (p.y < -6) p.y = H;
    }
  }
}

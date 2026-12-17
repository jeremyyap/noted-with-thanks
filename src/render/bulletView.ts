import { Container, Particle, ParticleContainer, Rectangle } from 'pixi.js';
import type { BulletPool } from '../bullets/pool';
import { H, W } from '../config';
import { TEX_R, type Textures } from './textures';

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/**
 * Draws the bullet pool with two batched particle layers: a tinted core and an
 * optional outline ring. Each pool slot owns one particle in each layer, so the
 * GPU-side data never needs adding or removing; dead slots are just hidden.
 */
export class BulletView {
  readonly view = new Container();
  private cores: Particle[] = [];
  private rings: Particle[] = [];
  private wasAlive: Uint8Array;

  constructor(private pool: BulletPool, tex: Textures) {
    const dyn = { position: true, vertex: true, color: true, rotation: false, uvs: false };
    const coreLayer = new ParticleContainer({ texture: tex.core, dynamicProperties: dyn });
    const ringLayer = new ParticleContainer({ texture: tex.ring, dynamicProperties: dyn });
    coreLayer.boundsArea = BOUNDS;
    ringLayer.boundsArea = BOUNDS;
    for (let i = 0; i < pool.capacity; i++) {
      const c = new Particle({ texture: tex.core, anchorX: 0.5, anchorY: 0.5, alpha: 0 });
      const r = new Particle({ texture: tex.ring, anchorX: 0.5, anchorY: 0.5, alpha: 0 });
      this.cores.push(c);
      this.rings.push(r);
    }
    coreLayer.addParticle(...this.cores);
    ringLayer.addParticle(...this.rings);
    this.wasAlive = new Uint8Array(pool.capacity);
    this.view.addChild(coreLayer, ringLayer);
  }

  sync(tick: number): void {
    const { slots } = this.pool;
    const pulse = 0.6 + 0.4 * Math.sin(tick * 0.3);
    for (let i = 0; i < slots.length; i++) {
      const b = slots[i];
      const c = this.cores[i];
      const r = this.rings[i];
      if (!b.alive) {
        if (this.wasAlive[i]) {
          c.alpha = 0;
          r.alpha = 0;
          this.wasAlive[i] = 0;
        }
        continue;
      }
      this.wasAlive[i] = 1;
      const s = b.radius / TEX_R;
      c.x = r.x = b.x;
      c.y = r.y = b.y;
      c.scaleX = c.scaleY = s;
      c.tint = b.tint;
      c.alpha = b.faction === 'player' ? 0.75 : 1;
      if (b.outline) {
        // Amplified bullets get a fatter, pulsing ring so they read as "more dangerous".
        const rs = b.amplified ? s * 1.25 : s;
        r.scaleX = r.scaleY = rs;
        r.tint = b.outline;
        r.alpha = b.amplified ? pulse : 1;
      } else {
        r.alpha = 0;
      }
    }
  }
}

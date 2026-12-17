import { Container, Particle, ParticleContainer, Rectangle } from 'pixi.js';
import type { BulletPool } from '../bullets/pool';
import { lookOf, ORB_LOOKS } from '../bullets/shots';
import { H, W } from '../config';
import { TEX_R, type Textures } from './textures';

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/**
 * Your own shots are faint (playtest): they can't hurt you, so the eye should go to
 * the enemy shots and echoes, which are drawn at full strength.
 */
export const PLAYER_SHOT_ALPHA = 0.35;

/**
 * Draws the bullet pool as plain orbs in one batched particle layer. Colour alone
 * says what a bullet is. Each pool slot owns one particle, so the GPU-side data never
 * needs adding or removing; dead slots are just hidden.
 */
export class BulletView {
  readonly view = new Container();
  private orbs: Particle[] = [];
  private wasAlive: Uint8Array;

  constructor(private pool: BulletPool, tex: Textures) {
    const layer = new ParticleContainer({
      texture: tex.orb,
      dynamicProperties: { position: true, vertex: true, color: true, rotation: false, uvs: false },
    });
    layer.boundsArea = BOUNDS;
    for (let i = 0; i < pool.capacity; i++) {
      this.orbs.push(new Particle({ texture: tex.orb, anchorX: 0.5, anchorY: 0.5, alpha: 0 }));
    }
    layer.addParticle(...this.orbs);
    this.wasAlive = new Uint8Array(pool.capacity);
    this.view.addChild(layer);
  }

  sync(): void {
    const { slots } = this.pool;
    for (let i = 0; i < slots.length; i++) {
      const b = slots[i];
      const o = this.orbs[i];
      if (!b.alive) {
        if (this.wasAlive[i]) {
          o.alpha = 0;
          this.wasAlive[i] = 0;
        }
        continue;
      }
      this.wasAlive[i] = 1;
      // Lances are drawn as lines by LanceView; ring, rim and mine shots by ShotLookView.
      const look = lookOf(b);
      if (b.length > 0 || (look && ORB_LOOKS.has(look))) {
        o.alpha = 0;
        continue;
      }
      o.x = b.x;
      o.y = b.y;
      o.scaleX = o.scaleY = b.radius / TEX_R;
      o.tint = b.tint;
      o.alpha = b.faction === 'player' ? PLAYER_SHOT_ALPHA : 1;
    }
  }
}

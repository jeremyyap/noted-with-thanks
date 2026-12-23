import { Container, Particle, ParticleContainer, Rectangle, type Texture } from 'pixi.js';
import type { BulletPool } from '../bullets/pool';
import { isPale, lookOf, ORB_LOOKS } from '../bullets/shots';
import { H, W } from '../config';
import { GLOW_R, TEX_R, type Textures } from './textures';

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/**
 * Your own shots are faint (playtest): they can't hurt you, so the eye should go to
 * the enemy shots and echoes, which are drawn at full strength.
 */
export const PLAYER_SHOT_ALPHA = 0.28;
/** Drain-only shots (Spam's fragments, Broadcast's side pellets) are fainter still (playtest): there are many, and they never come back at you. */
const DRAIN_ONLY_ALPHA = 0.14;

/** The glow behind a bullet: how far it reaches (its radius times this, plus GLOW_PAD px), and how bright. */
const GLOW_SCALE = 2.5;
const GLOW_PAD = 3;
const GLOW_ALPHA = 0.7;
/** White and cream bullets glow less: such pale light would spread furthest and hide the shapes. */
const PALE_GLOW_ALPHA = 0.42;

/**
 * Draws the bullet pool as plain orbs in one batched particle layer, over a second one
 * of soft glows (every round bullet that can hurt you has one). Colour alone
 * says what a bullet is. Each pool slot owns one particle in each layer, so the GPU-side data never
 * needs adding or removing; dead slots are just hidden.
 */
export class BulletView {
  readonly view = new Container();
  /** Goes behind every bullet, including those ShotLookView draws. */
  readonly glowView: ParticleContainer;
  private orbs: Particle[] = [];
  private glows: Particle[] = [];
  private wasAlive: Uint8Array;

  constructor(private pool: BulletPool, tex: Textures) {
    const makeLayer = (texture: Texture) => {
      const l = new ParticleContainer({
        texture,
        dynamicProperties: { position: true, vertex: true, color: true, rotation: false, uvs: false },
      });
      l.boundsArea = BOUNDS;
      return l;
    };
    const layer = makeLayer(tex.orb);
    this.glowView = makeLayer(tex.glow);
    this.glowView.blendMode = 'add';
    for (let i = 0; i < pool.capacity; i++) {
      this.orbs.push(new Particle({ texture: tex.orb, anchorX: 0.5, anchorY: 0.5, alpha: 0 }));
      this.glows.push(new Particle({ texture: tex.glow, anchorX: 0.5, anchorY: 0.5, alpha: 0 }));
    }
    layer.addParticle(...this.orbs);
    this.glowView.addParticle(...this.glows);
    this.wasAlive = new Uint8Array(pool.capacity);
    this.view.addChild(layer);
  }

  sync(): void {
    const { slots } = this.pool;
    for (let i = 0; i < slots.length; i++) {
      const b = slots[i];
      const o = this.orbs[i];
      const glow = this.glows[i];
      if (!b.alive) {
        if (this.wasAlive[i]) {
          o.alpha = glow.alpha = 0;
          this.wasAlive[i] = 0;
        }
        continue;
      }
      this.wasAlive[i] = 1;
      const own = b.faction === 'player';
      // Your shots don't glow; a lance has its own halo (LanceView).
      glow.alpha = own || b.length > 0 ? 0 : isPale(b.tint) ? PALE_GLOW_ALPHA : GLOW_ALPHA;
      glow.x = b.x;
      glow.y = b.y;
      glow.scaleX = glow.scaleY = (b.radius * GLOW_SCALE + GLOW_PAD) / GLOW_R;
      glow.tint = b.tint;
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
      o.alpha = !own ? 1 : b.drainOnly ? DRAIN_ONLY_ALPHA : PLAYER_SHOT_ALPHA;
    }
  }
}

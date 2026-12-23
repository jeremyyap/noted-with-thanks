import { Container, Rectangle, type ParticleContainer, type Texture } from 'pixi.js';
import type { BulletPool } from '../bullets/pool';
import { isPale, lookOf, ORB_LOOKS } from '../bullets/shots';
import { H, W } from '../config';
import type { Skin } from '../run/skins';
import { LiveParticles } from './liveParticles';
import { GLOW_R, TEX_R, type Textures } from './textures';

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/**
 * Your own shots are faint (playtest): they can't hurt you, so the eye should go to
 * the enemy shots and echoes, which are drawn at full strength.
 */
export const PLAYER_SHOT_ALPHA = 0.28;
/** Drain-only shots (Spam's fragments) are fainter still (playtest): there are many, and they never come back at you. */
const DRAIN_ONLY_ALPHA = 0.14;

/** The glow behind a bullet: how far it reaches (its radius times this, plus GLOW_PAD px), and how bright. */
const GLOW_SCALE = 2.5;
const GLOW_PAD = 3;
const GLOW_ALPHA = 0.7;
/** Ticks over which a bullet that is about to vanish fades out. */
const FADE = 10;
/** White and cream bullets glow less: such pale light would spread furthest and hide the shapes. */
const PALE_GLOW_ALPHA = 0.42;

/**
 * Draws the bullet pool as plain orbs in one batched particle layer, over a second one
 * of soft glows (every round bullet that can hurt you has one). Colour alone
 * says what a bullet is.
 */
export class BulletView {
  readonly view = new Container();
  /** Set by the game when one starts. */
  bullet: Skin['bullet'] = 'orb';
  /** Goes behind every bullet, including those ShotLookView draws. */
  readonly glowView: ParticleContainer;
  /** What each skin's plain bullets are drawn with; only the one in use has any. */
  private plain: Record<Skin['bullet'], LiveParticles>;
  private glows: LiveParticles;

  constructor(private pool: BulletPool, tex: Textures) {
    const makeLayer = (texture: Texture) =>
      new LiveParticles(texture, {
        dynamicProperties: { position: true, vertex: true, color: true, rotation: false, uvs: false },
        boundsArea: BOUNDS,
      });
    this.plain = { orb: makeLayer(tex.orb), bubble: makeLayer(tex.bubble), pie: makeLayer(tex.pie) };
    this.glows = makeLayer(tex.glow);
    this.view.addChild(...Object.values(this.plain).map((layer) => layer.view));
    this.glowView = this.glows.view;
    this.glowView.blendMode = 'add';
  }

  sync(): void {
    const { slots } = this.pool;
    for (const layer of Object.values(this.plain)) layer.begin();
    const orbs = this.plain[this.bullet];
    this.glows.begin();
    // In slot order, which stays put while a bullet lives, so overlapping bullets don't swap places.
    for (const b of slots) {
      if (!b.alive) continue;
      const own = b.faction === 'player';
      const fade = b.life > 0 && !b.emit ? Math.min(1, b.life / FADE) : 1;
      // Your shots don't glow; a lance has its own halo (LanceView).
      if (!own && b.length <= 0) {
        const glow = this.glows.next();
        glow.alpha = fade * (isPale(b.tint) ? PALE_GLOW_ALPHA : GLOW_ALPHA);
        glow.x = b.x;
        glow.y = b.y;
        glow.scaleX = glow.scaleY = (b.radius * GLOW_SCALE + GLOW_PAD) / GLOW_R;
        glow.tint = b.tint;
      }
      // Lances are drawn as lines by LanceView; ring, rim and mine shots by ShotLookView.
      const look = lookOf(b);
      if (b.length > 0 || (look && ORB_LOOKS.has(look))) continue;
      const o = orbs.next();
      o.x = b.x;
      o.y = b.y;
      o.scaleX = o.scaleY = b.radius / TEX_R;
      o.tint = b.tint;
      o.alpha = fade * (!own ? 1 : b.drainOnly ? DRAIN_ONLY_ALPHA : PLAYER_SHOT_ALPHA);
    }
    for (const layer of Object.values(this.plain)) layer.end();
    this.glows.end();
  }
}

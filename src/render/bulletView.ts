import { Rectangle, type ParticleContainer, type Renderer } from 'pixi.js';
import type { Bullet } from '../bullets/bullet';
import { drawOrder } from '../bullets/drawOrder';
import type { BulletPool } from '../bullets/pool';
import { isPale, lookOf, ORB_LOOKS } from '../bullets/shots';
import { H, W } from '../config';
import type { Skin } from '../run/skins';
import { LiveParticles } from './liveParticles';
import { mix } from './shapes';
import { makeStamps, PLAYER_SHOT_ALPHA, STAMP_R, turnOf, type Stamps } from './lookStamps';
import { GLOW_R, type Textures } from './textures';

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/** Drain-only shots (Spam's fragments) are fainter still (playtest): there are many, and they never come back at you. */
const DRAIN_ONLY_ALPHA = 0.14;

/** The glow behind a bullet: how far it reaches (its radius times this, plus GLOW_PAD px), and how bright. */
const GLOW_SCALE = 2.5;
const GLOW_PAD = 3;
const GLOW_ALPHA = 0.7;
/** Ticks over which a bullet that is about to vanish fades out. */
const FADE = 10;
/** How bright a bullet is that can't hurt you yet, and the ticks it takes to get that bright, and then from there to full as it becomes able to. */
const UNLIT = 0.4;
const LIGHTING = 20;
/** White and cream bullets glow less: such pale light would spread furthest and hide the shapes. */
const PALE_GLOW_ALPHA = 0.42;

/**
 * Draws the bullet pool in one batched particle layer, over a second one of soft glows (every
 * round bullet that can hurt you has one). Most bullets are plain orbs, and colour alone says
 * what they are. Those with a look (see lookOf: weapons' shots, their echoes, and enemy bullets
 * that behave like one) are drawn as that instead, a shape the size of the hitbox: Broadcast's
 * pellets a hollow ring, Payload a thick dark rim, Spam a studded mine, Draft an envelope,
 * bouncing bullets a spinning spot. Squads' and bosses' own looks are solid shapes. They are all
 * painted beforehand (see lookStamps.ts), and look the same in every skin.
 */
export class BulletView {
  readonly view: ParticleContainer;
  /** Set by the game when one starts. */
  bullet: Skin['bullet'] = 'orb';
  /** Goes behind every bullet, and their tails. */
  readonly glowView: ParticleContainer;
  private stamps: Stamps;
  private shown: LiveParticles;
  private glows: LiveParticles;
  /** The live bullets, in the order they are drawn. */
  private order: Bullet[] = [];

  constructor(private pool: BulletPool, tex: Textures, renderer: Renderer) {
    this.stamps = makeStamps(renderer);
    this.shown = new LiveParticles(this.stamps.plain.orb, {
      dynamicProperties: { position: true, vertex: true, color: true, rotation: true, uvs: true },
      boundsArea: BOUNDS,
    });
    this.glows = new LiveParticles(tex.glow, {
      dynamicProperties: { position: true, vertex: true, color: true, rotation: false, uvs: false },
      boundsArea: BOUNDS,
    });
    this.view = this.shown.view;
    this.glowView = this.glows.view;
    this.glowView.blendMode = 'add';
  }

  sync(): void {
    const { order, stamps, shown, glows } = this;
    const { active, count } = this.pool;
    order.length = 0;
    // Lances are drawn as lines, with halos of their own, by LanceView.
    for (let i = 0; i < count; i++) if (active[i].length <= 0) order.push(active[i]);
    order.sort(drawOrder);
    shown.begin();
    glows.begin();
    for (const b of order) {
      const own = b.faction === 'player';
      const fade = b.life > 0 && !b.emit ? Math.min(1, b.life / FADE) : 1;
      // Your shots don't glow, nor does what can't hurt you yet, unless with a warning.
      const warning = b.arming > 0 && b.warnReach > 0;
      // How far in it has faded, and then how far on from there to how it will be.
      const seen = Math.min(1, b.age / LIGHTING);
      const lit = Math.max(0, 1 - b.arming / LIGHTING);
      const strength = seen * (UNLIT + (1 - UNLIT) * lit);
      if (!own && (b.arming === 0 || warning)) {
        const glow = glows.next();
        const usual = isPale(b.tint) ? PALE_GLOW_ALPHA : GLOW_ALPHA;
        glow.alpha = fade * (warning ? seen * (1 + (usual - 1) * lit) : usual);
        glow.x = b.x;
        glow.y = b.y;
        glow.scaleX = glow.scaleY = (b.radius * (warning ? b.warnReach + (GLOW_SCALE - b.warnReach) * lit : GLOW_SCALE) + GLOW_PAD) / GLOW_R;
        glow.tint = warning ? mix(b.warnTint, b.tint, lit) : b.tint;
      }
      const look = lookOf(b);
      const stamp = look && ORB_LOOKS.has(look) ? (own ? ((b.hold > 0 && stamps.saved.get(look)) || stamps.own.get(look)) : stamps.enemy.get(look)) : undefined;
      const p = shown.next();
      p.x = b.x;
      p.y = b.y;
      p.scaleX = p.scaleY = b.radius / STAMP_R;
      p.tint = b.tint;
      if (stamp) {
        const turn = turnOf(look!);
        p.texture = stamp;
        p.rotation = turn === 'facing' ? Math.atan2(b.vy, b.vx) - Math.PI / 2 : b.age * turn;
        // The player's own are painted see-through.
        p.alpha = b.arming > 0 ? strength : 1;
      } else {
        p.texture = stamps.plain[this.bullet];
        p.rotation = 0;
        p.alpha = fade * (b.arming > 0 ? strength : !own ? 1 : b.drainOnly ? DRAIN_ONLY_ALPHA : PLAYER_SHOT_ALPHA);
      }
    }
    shown.end();
    glows.end();
  }
}

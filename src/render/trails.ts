import { Container, Graphics, Matrix, Particle, ParticleContainer, Rectangle, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import type { BulletPool } from '../bullets/pool';
import { isPale } from '../bullets/shots';
import { H, W } from '../config';
import type { Enemy } from '../enemies/enemy';
import { SHIELDS } from '../shields/shields';
import { mix } from './shapes';
import { TEX_R, type Textures } from './textures';

/** Drawn at half size: the trails are soft anyway. */
const SCALE = 0.5;
/** How bright the trails are as a whole. Faint, so the bullets themselves stay easy to read. */
const BRIGHTNESS = 0.24;
/**
 * Every FADE_EVERY ticks the picture loses this share of itself. Fading by less each
 * tick would round to nothing at the dark end, and leave ghosts that never go.
 */
const FADE = 0.32;
const FADE_EVERY = 3;

/** Width of a trail, as a share of what leaves it, and how strongly each tick adds to it. */
const WIDTH = 0.6;
const BULLET_ALPHA = 0.4;
const ENEMY_ALPHA = 0.2;
/** White and cream bullets leave a violet trail, so little but the bullets themselves is ever that pale. */
const PALE_TRAIL = 0x5a4bd6;

/**
 * Fading light trails behind enemies and their bullets. Each tick stamps where everything
 * is onto a picture that is never cleared, only faded, so it costs the same however long
 * the trails are. Your ship and shots leave none: they can't hurt you, and a steady stream
 * of trails from the ship would draw the eye to it.
 */
export class Trails {
  readonly view: Sprite;
  private picture = RenderTexture.create({ width: W * SCALE, height: H * SCALE });
  private transform = new Matrix().scale(SCALE, SCALE);
  private stamp = new Container();
  private fade = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  private rings = new Graphics();
  private dots: Particle[] = [];
  /** How many dots the last stamp used. */
  private used = 0;
  private ticks = 0;

  constructor(
    private renderer: Renderer,
    private pool: BulletPool,
    tex: Textures,
  ) {
    const layer = new ParticleContainer({
      texture: tex.dot,
      dynamicProperties: { position: true, vertex: true, rotation: true, color: true, uvs: false },
    });
    layer.boundsArea = new Rectangle(0, 0, W, H);
    for (let i = 0; i < pool.capacity; i++) this.dots.push(new Particle({ texture: tex.dot, anchorX: 0.5, anchorY: 0.5, alpha: 0 }));
    layer.addParticle(...this.dots);
    this.fade.blendMode = 'erase';
    this.fade.alpha = FADE;
    this.stamp.addChild(this.fade, this.rings, layer);
    this.view = new Sprite(this.picture);
    this.view.scale.set(1 / SCALE);
    this.view.alpha = BRIGHTNESS;
    this.view.blendMode = 'add';
  }

  reset(): void {
    this.renderer.render({ container: new Container(), target: this.picture, clear: true, clearColor: [0, 0, 0, 0] });
  }

  step(enemies: readonly Enemy[]): void {
    this.fade.visible = this.ticks++ % FADE_EVERY === 0;

    const g = this.rings.clear();
    for (const e of enemies) {
      if (e.alive) g.circle(e.x, e.y, e.shield.radius).stroke({ width: 1.5, color: SHIELDS[e.shield.type].color, alpha: ENEMY_ALPHA });
    }

    const { active, count } = this.pool;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const b = active[i];
      // Lances are streaks already.
      if (b.faction === 'player' || b.length > 0) continue;
      const d = this.dots[n++];
      const width = (b.radius * WIDTH) / TEX_R;
      d.x = b.x;
      d.y = b.y;
      // Stretched to cover a tick's movement, so a fast bullet's trail has no gaps.
      const vx = b.vx + b.dx;
      const vy = b.vy + b.dy;
      d.rotation = Math.atan2(vy, vx);
      d.scaleX = Math.max(width, Math.hypot(vx, vy) / TEX_R / 1.4);
      d.scaleY = width;
      d.tint = isPale(b.tint) ? PALE_TRAIL : mix(b.tint, 0, 0.3);
      d.alpha = BULLET_ALPHA;
    }
    for (let i = n; i < this.used; i++) this.dots[i].alpha = 0;
    this.used = n;
    this.renderer.render({ container: this.stamp, target: this.picture, transform: this.transform, clear: false });
  }
}

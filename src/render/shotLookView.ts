import { Container, Graphics, Rectangle, type Renderer } from 'pixi.js';
import { TRAIL_LEN, type Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { hasTail, lookOf } from '../bullets/shots';
import { H, W } from '../config';
import { PLAYER_SHOT_ALPHA } from './bulletView';
import { LiveParticles } from './liveParticles';
import { makeStamps, STAMP_R, turnOf, type Stamps } from './lookStamps';

/** Length of a comet tail, in multiples of the bullet's radius. */
const COMET_LENGTH = 2.5;

const BOUNDS = new Rectangle(-50, -50, W + 100, H + 100);

/**
 * Drawing for bullets with a look (see lookOf: weapons' shots, their echoes, and enemy
 * bullets that behave like one). Behind the orb: Chaser's comet tail (along
 * the path it really flew, so you can see it turn). In place of the orb, each a
 * circle the size of the hitbox: Broadcast's pellets a hollow ring, Payload a
 * thick dark rim, Spam a studded mine, Draft an envelope, bouncing bullets a spinning spot. The squads' own looks are
 * solid shapes of the same size with marks on them (see bulletMarks.ts). All but the
 * tails are painted beforehand (see lookStamps.ts). They look the same in every skin.
 */
export class ShotLookView {
  readonly view = new Container();
  private tails = new Graphics();
  private stamps: Stamps;
  private shown: LiveParticles;

  constructor(private pool: BulletPool, renderer: Renderer) {
    this.stamps = makeStamps(renderer);
    // Any of them will do to start with: they are all pieces of one picture.
    this.shown = new LiveParticles([...this.stamps.enemy.values()][0], {
      dynamicProperties: { position: true, vertex: true, color: true, rotation: true, uvs: true },
      boundsArea: BOUNDS,
    });
    this.view.addChild(this.tails, this.shown.view);
  }

  sync(): void {
    const g = this.tails.clear();
    const { stamps, shown } = this;
    const { active, count } = this.pool;
    shown.begin();
    for (let i = 0; i < count; i++) {
      const b = active[i];
      const look = lookOf(b);
      if (!look || b.length > 0) continue;
      const own = b.faction === 'player';
      if (hasTail(b)) this.comet(g, b, own ? PLAYER_SHOT_ALPHA * 0.8 : 0.85);
      // Comets are an orb and a tail.
      if (look === 'comet') continue;
      const stamp = own ? ((b.hold > 0 && stamps.saved.get(look)) || stamps.own.get(look)) : stamps.enemy.get(look);
      if (!stamp) continue;
      const turn = turnOf(look);
      const p = shown.next();
      p.texture = stamp;
      p.x = b.x;
      p.y = b.y;
      p.scaleX = p.scaleY = b.radius / STAMP_R;
      p.rotation = turn === 'facing' ? Math.atan2(b.vy, b.vx) - Math.PI / 2 : b.age * turn;
      p.tint = b.tint;
    }
    shown.end();
  }

  /**
   * A filled tail along the recent path, as wide as the orb where it leaves it and
   * tapering to a point, so turns show while the shot still reads as round. Its
   * length is a multiple of the orb's radius (so an amplified shot gets a bigger
   * tail), measured along the path it actually flew.
   */
  private comet(g: Graphics, b: Bullet, alpha: number): void {
    const want = b.radius * COMET_LENGTH;
    // Walk back from the newest point until the path is `want` long.
    const xs: number[] = [b.x];
    const ys: number[] = [b.y];
    let len = 0;
    for (let k = 1; k < b.trailN && len < want; k++) {
      const j = (b.trailI - 1 - k + TRAIL_LEN * 2) % TRAIL_LEN;
      const px = xs[xs.length - 1];
      const py = ys[ys.length - 1];
      let x = b.trailX[j];
      let y = b.trailY[j];
      const d = Math.hypot(x - px, y - py);
      if (d === 0) continue;
      if (len + d > want) {
        // Cut the last step short so the tail is exactly `want` long.
        const t = (want - len) / d;
        x = px + (x - px) * t;
        y = py + (y - py) * t;
      }
      len += Math.min(d, want - len);
      xs.push(x);
      ys.push(y);
    }
    const n = xs.length;
    if (n < 2 || len <= 0) return;
    const left: number[] = [];
    const right: number[] = [];
    let along = 0;
    for (let k = 0; k < n; k++) {
      // Direction of travel here: from the older neighbour toward the newer one.
      const ok = Math.min(n - 1, k + 1);
      const nk = Math.max(0, k - 1);
      let dx = xs[nk] - xs[ok];
      let dy = ys[nk] - ys[ok];
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      if (k > 0) along += Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1]);
      const w = b.radius * (1 - along / len);
      left.push(xs[k] - dy * w, ys[k] + dx * w);
      right.push(xs[k] + dy * w, ys[k] - dx * w);
    }
    for (let k = right.length - 2; k >= 0; k -= 2) left.push(right[k], right[k + 1]);
    g.poly(left).fill({ color: b.tint, alpha: alpha * 0.6 });
  }
}

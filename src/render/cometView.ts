import { Graphics } from 'pixi.js';
import { TRAIL_LEN, type Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { hasTail, lookOf } from '../bullets/shots';
import { PLAYER_SHOT_ALPHA } from './lookStamps';

/** Length of a comet tail, in multiples of the bullet's radius. */
const COMET_LENGTH = 2.5;

/** Comet tails, for Chaser's shots and whatever homes: along the path the bullet really flew, so you can see it turn. Goes behind every bullet. */
export class CometView {
  readonly view = new Graphics();

  constructor(private pool: BulletPool) {}

  sync(): void {
    const g = this.view.clear();
    const { active, count } = this.pool;
    for (let i = 0; i < count; i++) {
      const b = active[i];
      if (!lookOf(b) || b.length > 0 || !hasTail(b)) continue;
      this.comet(g, b, b.faction === 'player' ? PLAYER_SHOT_ALPHA * 0.8 : 0.85);
    }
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

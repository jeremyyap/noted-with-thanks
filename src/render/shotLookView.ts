import { Graphics } from 'pixi.js';
import { TRAIL_LEN, type Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { lookOf } from '../bullets/shots';
import { PLAYER_SHOT_ALPHA } from './bulletView';

/** Length of a comet tail, in multiples of the bullet's radius. */
const COMET_LENGTH = 2.5;
/** Width of Broadcast's hollow ring, and of Payload's dark rim, in radii. */
const RING_WIDTH = 0.42;
const RIM_WIDTH = 0.33;
/** How dark Payload's rim is: its tint times this. */
const RIM_SHADE = 0.4;
/** A mine's studs: how many, how big (radii) and how far out (radii). */
const MINE_STUDS = 8;
const STUD_R = 0.2;
const STUD_AT = 0.86;
const MINE_LIGHT = 0xff3b3b;
/** Ticks per blink of a mine's light; an echo's speeds up as its fuse runs down. */
const BLINK_SLOW = 16;
const BLINK_FAST = 3;
/** Bounce: body shade, the spot's size and distance from the centre (radii), its alpha, and spin (radians a tick). */
const SPIN_BODY = 0.45;
const SPOT_R = 0.52;
const SPOT_AT = 0.4;
const SPOT_ALPHA = 0.8;
const SPIN_RATE = 0.12;
/** A dark edge outside the hitbox, as orbs have, so the shape stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/** The colour `c` darkened: each channel times k. */
function shade(c: number, k: number): number {
  const r = Math.round(((c >> 16) & 255) * k);
  const g = Math.round(((c >> 8) & 255) * k);
  const b = Math.round((c & 255) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * Drawing for shot types with a look. Behind the orb: Chaser's comet tail (along
 * the path it really flew, so you can see it turn). In place of the orb, each a
 * circle the size of the hitbox: Broadcast's centre pellet a hollow ring, Payload a
 * thick dark rim, Spam a studded mine with a red light, Bounce a spinning spot.
 */
export class ShotLookView {
  readonly view = new Graphics();

  constructor(private pool: BulletPool) {}

  sync(): void {
    const g = this.view.clear();
    const { active, count } = this.pool;
    for (let i = 0; i < count; i++) {
      const b = active[i];
      const look = lookOf(b);
      if (!look || b.length > 0) continue;
      const own = b.faction === 'player';
      const alpha = own ? PLAYER_SHOT_ALPHA * 0.8 : 0.85;
      // Drawn in place of the orb, so as bright as an orb would be.
      const solid = own ? PLAYER_SHOT_ALPHA : 1;
      const r = b.radius;
      if (look !== 'comet' && !own) {
        // Broadcast's ring stays see-through in the middle.
        if (look === 'ring') g.circle(b.x, b.y, r * (1 - RING_WIDTH / 2)).stroke({ width: r * (RING_WIDTH + 2 * EDGE_WIDTH), color: EDGE });
        else g.circle(b.x, b.y, r * (1 + EDGE_WIDTH)).fill(EDGE);
      }
      if (look === 'comet') {
        this.comet(g, b, alpha);
      } else if (look === 'ring') {
        const w = Math.max(1.5, r * RING_WIDTH);
        g.circle(b.x, b.y, r - w / 2).stroke({ width: w, color: b.tint, alpha: solid });
      } else if (look === 'rim') {
        const w = r * RIM_WIDTH;
        g.circle(b.x, b.y, r).fill({ color: b.tint, alpha: solid });
        g.circle(b.x, b.y, r - w / 2).stroke({ width: w, color: shade(b.tint, RIM_SHADE), alpha: solid });
      } else if (look === 'mine') {
        this.mine(g, b, solid);
      } else if (look === 'spin') {
        // A dark body with a lighter spot going round it: Bounce spins as it flies.
        g.circle(b.x, b.y, r).fill({ color: shade(b.tint, SPIN_BODY), alpha: solid });
        const a = b.age * SPIN_RATE;
        g.circle(b.x + Math.cos(a) * r * SPOT_AT, b.y + Math.sin(a) * r * SPOT_AT, r * SPOT_R).fill({
          color: b.tint,
          alpha: solid * SPOT_ALPHA,
        });
      }
    }
  }

  /** A studded mine: a body, studs round the rim (all inside the hitbox) and a red light. */
  private mine(g: Graphics, b: Bullet, alpha: number): void {
    const r = b.radius;
    g.circle(b.x, b.y, r * (STUD_AT - STUD_R * 0.3)).fill({ color: b.tint, alpha });
    for (let k = 0; k < MINE_STUDS; k++) {
      const a = (k / MINE_STUDS) * Math.PI * 2;
      g.circle(b.x + Math.cos(a) * r * STUD_AT, b.y + Math.sin(a) * r * STUD_AT, r * STUD_R).fill({ color: b.tint, alpha });
    }
    // A fused echo blinks faster and faster until it bursts.
    const every = b.fuse > 0 ? Math.max(BLINK_FAST, Math.min(BLINK_SLOW, Math.round(b.fuse / 4))) : BLINK_SLOW;
    const on = Math.floor(b.age / every) % 2 === 0;
    g.circle(b.x, b.y, r * 0.32).fill({ color: on ? MINE_LIGHT : shade(MINE_LIGHT, 0.35), alpha });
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

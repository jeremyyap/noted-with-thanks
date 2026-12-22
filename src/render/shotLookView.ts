import { Graphics } from 'pixi.js';
import { TRAIL_LEN, type Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import { lookOf, type ShotLook } from '../bullets/shots';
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
/** Bounce: body shade, the spot's size and distance from the centre (radii), its alpha, and spin (radians a tick). */
const SPIN_BODY = 0.45;
const SPOT_R = 0.52;
const SPOT_AT = 0.4;
const SPOT_ALPHA = 0.8;
const SPIN_RATE = 0.12;
/** A dark edge outside the hitbox, as orbs have, so the shape stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/** Half the side of a square bullet, in radii: as big as its hitbox, give or take the corners. */
const SQUARE_SIDE = 0.9;
/** How dark the marks on escorts' bullets are. */
const MARK_SHADE = 0.3;

/** The colour `c` darkened: each channel times k. */
function shade(c: number, k: number): number {
  const r = Math.round(((c >> 16) & 255) * k);
  const g = Math.round(((c >> 8) & 255) * k);
  const b = Math.round((c & 255) * k);
  return (r << 16) | (g << 8) | b;
}

/** A square facing the way the bullet flies, `half` px from its centre to a side. */
function square(g: Graphics, b: Bullet, half: number, color: number, alpha: number): void {
  const s = Math.hypot(b.vx, b.vy) || 1;
  const [c, n] = [(b.vx / s) * half, (b.vy / s) * half];
  const { x, y } = b;
  g.poly([x + c - n, y + n + c, x - c - n, y - n + c, x - c + n, y - n - c, x + c + n, y + n - c]).fill({ color, alpha });
}

function hexagon(g: Graphics, b: Bullet, r: number, color: number, alpha: number): void {
  const pts: number[] = [];
  for (let k = 0; k < 6; k++) {
    const a = b.age * 0.03 + (k / 6) * Math.PI * 2;
    pts.push(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
  }
  g.poly(pts).fill({ color, alpha });
}

/**
 * Drawing for bullets with a look (see lookOf: weapons' shots, their echoes, and enemy
 * bullets that behave like one). Behind the orb: Chaser's comet tail (along
 * the path it really flew, so you can see it turn). In place of the orb, each a
 * circle the size of the hitbox: Broadcast's centre pellet a hollow ring, Payload a
 * thick dark rim, Spam a studded mine, Bounce a spinning spot. The escorts' own looks are
 * solid shapes of the same size with dark marks on them.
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
        else if (look === 'square') square(g, b, r * (SQUARE_SIDE + EDGE_WIDTH), EDGE, 1);
        else if (look === 'hexagon') hexagon(g, b, r * (1 + EDGE_WIDTH), EDGE, 1);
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
      } else if (look === 'square') {
        square(g, b, r * SQUARE_SIDE, b.tint, solid);
      } else if (look === 'hexagon') {
        // A nut that turns as it goes.
        hexagon(g, b, r, b.tint, solid);
        hexagon(g, b, r * 0.5, shade(b.tint, MARK_SHADE), solid);
      } else {
        g.circle(b.x, b.y, r).fill({ color: b.tint, alpha: solid });
        this.marks(g, b, look, { color: shade(b.tint, MARK_SHADE), alpha: solid });
      }
    }
  }

  /** The dark marks on a round escort bullet. */
  private marks(g: Graphics, b: Bullet, look: ShotLook, fill: { color: number; alpha: number }): void {
    const { x, y, radius: r } = b;
    const line = { width: r * 0.24, ...fill };
    if (look === 'target') {
      g.circle(x, y, r * 0.62).stroke({ width: r * 0.2, ...fill });
      g.circle(x, y, r * 0.24).fill(fill);
    } else if (look === 'arrow') {
      // A chevron pointing the way it flies.
      const s = Math.hypot(b.vx, b.vy) || 1;
      const [c, n] = [b.vx / s, b.vy / s];
      const at = (f: number, w: number) => [x + (c * f - n * w) * r, y + (n * f + c * w) * r] as const;
      g.moveTo(...at(-0.2, -0.55)).lineTo(...at(0.45, 0)).lineTo(...at(-0.2, 0.55)).stroke(line);
    } else if (look === 'ball') {
      // A beach ball, rolling: white panels between coloured ones, meeting at a cap that is off to one side.
      const roll = b.age * 0.05;
      const [px, py] = [x + Math.cos(roll) * r * 0.3, y + Math.sin(roll) * r * 0.3];
      const rim = r * 0.94;
      const n = 6;
      for (let k = 0; k < n; k += 2) {
        const from = roll + (k / n) * Math.PI * 2;
        const to = roll + ((k + 1) / n) * Math.PI * 2;
        // Seams bulge the way the ball does.
        const seam = (t: number) => [(px + x) / 2 + Math.cos(t - 0.5) * r * 0.55, (py + y) / 2 + Math.sin(t - 0.5) * r * 0.55] as const;
        g.moveTo(px, py)
          .quadraticCurveTo(...seam(from), x + Math.cos(from) * rim, y + Math.sin(from) * rim)
          .arc(x, y, rim, from, to)
          .quadraticCurveTo(...seam(to), px, py)
          .fill({ color: 0xffffff, alpha: fill.alpha });
      }
      g.circle(px, py, r * 0.17).fill({ color: b.tint, alpha: fill.alpha }).stroke({ width: 1, ...fill });
    }
  }

  /** A studded mine: a body and studs round the rim (all inside the hitbox). */
  private mine(g: Graphics, b: Bullet, alpha: number): void {
    const r = b.radius;
    g.circle(b.x, b.y, r * (STUD_AT - STUD_R * 0.3)).fill({ color: b.tint, alpha });
    for (let k = 0; k < MINE_STUDS; k++) {
      const a = (k / MINE_STUDS) * Math.PI * 2;
      g.circle(b.x + Math.cos(a) * r * STUD_AT, b.y + Math.sin(a) * r * STUD_AT, r * STUD_R).fill({ color: b.tint, alpha });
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

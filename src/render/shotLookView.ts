import { Graphics } from 'pixi.js';
import { TRAIL_LEN, type Bullet } from '../bullets/bullet';
import type { BulletPool } from '../bullets/pool';
import type { Skin } from '../run/skins';
import { hasTail, lookOf, type ShotLook, type Silhouette, type SquareMark } from '../bullets/shots';
import { ROUND_MARKS, SQUARE_MARKS, type Mark } from './bulletMarks';
import { drawShape, SHAPES } from './bulletShapes';
import { BULLET_SKINS, type BulletSkin } from './bulletSkins';
import { PLAYER_SHOT_ALPHA } from './bulletView';
import { shade } from './shapes';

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
/** Bouncing bullets: body shade, the spot's size and distance from the centre (radii), its alpha, and spin (radians a tick). */
const SPIN_BODY = 0.45;
const SPOT_R = 0.52;
const SPOT_AT = 0.4;
const SPOT_ALPHA = 0.8;
const SPIN_RATE = 0.12;
/** A dark edge outside the hitbox, as orbs have, so the shape stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/** How bright a saved draft is: fainter than a shot in flight (playtest), as up to 12 sit around the ship. */
const SAVED_ALPHA = 0.14;

/** Half the side of a square bullet, in radii: as big as its hitbox, give or take the corners. */
const SQUARE_SIDE = 0.9;
/** How dark a bullet's marks are, against its own colour: only a little, so that they don't distract. */
const MARK_SHADE = 0.68;
/** In another skin's bullet, a mark is this much smaller, to stay clear of the rim. */
const MARK_INSIDE = 0.62;
/** How fast marks that roll do so (radians a tick). */
const MARK_ROLL = 0.05;

/** A square facing the way the bullet flies, `half` px from its centre to a side. */
function square(g: Graphics, b: Bullet, half: number, color: number, alpha: number): void {
  const s = Math.hypot(b.vx, b.vy) || 1;
  const [c, n] = [(b.vx / s) * half, (b.vy / s) * half];
  const { x, y } = b;
  g.poly([x + c - n, y + n + c, x - c - n, y - n + c, x - c + n, y - n - c, x + c + n, y + n - c]).fill({ color, alpha });
}

const isSquareMark = (look: ShotLook): look is SquareMark => look in SQUARE_MARKS;

const isSilhouette = (look: ShotLook): look is Silhouette => look in SHAPES;

/** Round marks that point the way the bullet flies; the rest stay upright, or roll. */
const turns = (look: ShotLook) => look === 'arrow' || look === 'pie';

/** The turn that points a mark's foot the way the bullet flies. */
const facing = (b: Bullet) => Math.atan2(b.vy, b.vx) - Math.PI / 2;

const markOf = (g: Graphics, b: Bullet, turn: number): Mark => ({ g, x: b.x, y: b.y, r: b.radius, tint: b.tint, dark: shade(b.tint, MARK_SHADE), roll: b.age * MARK_ROLL, turn });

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
 * thick dark rim, Spam a studded mine, Draft an envelope, bouncing bullets a spinning spot. The escorts' own looks are
 * solid shapes of the same size with marks on them (see bulletMarks.ts).
 */
export class ShotLookView {
  readonly view = new Graphics();
  /** Set by the game when one starts. */
  bullet: Skin['bullet'] = 'orb';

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
      if (look !== 'comet' && hasTail(b)) this.comet(g, b, alpha);
      // Comets are an orb and a tail, and waiting bullets are hollow, in every skin.
      if (this.bullet !== 'orb' && look !== 'comet' && look !== 'ring') {
        this.skinned(g, b, BULLET_SKINS[this.bullet], look, b.hold > 0 && own ? SAVED_ALPHA : solid);
        continue;
      }
      if (isSilhouette(look)) {
        drawShape(markOf(g, b, facing(b)), look, 1 + EDGE_WIDTH, EDGE);
        continue;
      }
      if (isSquareMark(look)) {
        if (!own) square(g, b, r * (SQUARE_SIDE + EDGE_WIDTH), EDGE, 1);
        square(g, b, r * SQUARE_SIDE, b.tint, b.hold > 0 && own ? SAVED_ALPHA : solid);
        const mark = markOf(g, b, facing(b));
        // The player's own are see-through, so they need a darker mark for it to show.
        if (own) mark.dark = shade(b.tint, RIM_SHADE);
        SQUARE_MARKS[look](mark);
        continue;
      }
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
        // A dark body with a lighter spot going round it: a bouncing bullet spins as it flies.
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
        ROUND_MARKS[look](markOf(g, b, turns(look) ? facing(b) : 0));
      }
    }
  }

  /** A bullet of another skin, with its mark inside so that each kind can still be told apart. */
  private skinned(g: Graphics, b: Bullet, skin: BulletSkin, look: ShotLook, alpha: number): void {
    const { x, y, radius: r, tint } = b;
    if (look === skin.same) return skin.plain(g, x, y, r, tint, alpha);
    skin.frame(g, x, y, r, tint, alpha);
    const fill = { color: tint, alpha };
    if (look === 'rim') {
      g.circle(x, y, r * 0.45).stroke({ width: r * 0.16, ...fill });
    } else if (look === 'mine') {
      // Small bullets, about to get out.
      for (let k = 0; k < 3; k++) {
        const a = b.age * MARK_ROLL + (k / 3) * Math.PI * 2;
        g.circle(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36, r * 0.24).fill(fill);
      }
    } else if (look === 'spin') {
      const a = b.age * SPIN_RATE;
      g.circle(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32, r * 0.34).fill(fill);
    } else if (look === 'square') {
      square(g, b, r * 0.4, tint, alpha);
    } else if (look === 'hexagon') {
      hexagon(g, b, r * 0.5, tint, alpha);
    } else if (look !== 'comet' && look !== 'ring') {
      // The mark is light on dark here, the other way round from on a disc. The player's own stay dark, to be faint.
      const turn = isSilhouette(look) || isSquareMark(look) || turns(look) ? facing(b) : 0;
      const mark: Mark = { ...markOf(g, b, turn), r: r * MARK_INSIDE, dark: b.faction === 'player' ? shade(tint, RIM_SHADE) : tint, tint: shade(tint, skin.inside) };
      if (isSilhouette(look)) drawShape({ ...mark, tint: mark.dark, dark: mark.tint }, look);
      else if (isSquareMark(look)) SQUARE_MARKS[look](mark);
      else ROUND_MARKS[look](mark);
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

import { Graphics, Rectangle, Texture, type Renderer } from 'pixi.js';
import { ORB_LOOKS, SHOTS, type ShotLook, type Silhouette, type SquareMark } from '../bullets/shots';
import { ROUND_MARKS, SQUARE_MARKS, type Mark } from './bulletMarks';
import { drawShape, SHAPES } from './bulletShapes';
import { BULLET_SKINS } from './bulletSkins';
import type { Skin } from '../run/skins';
import { shade } from './shapes';

/** Width of Broadcast's hollow ring, and of Payload's dark rim, in radii. */
const RING_WIDTH = 0.42;
const RIM_WIDTH = 0.33;
/** How dark Payload's rim is: its tint times this. */
const RIM_SHADE = 0.4;
/** A mine's studs: how many, how big (radii) and how far out (radii). */
const MINE_STUDS = 8;
const STUD_R = 0.2;
const STUD_AT = 0.86;
/** Bouncing bullets: body shade, the spot's size and distance from the centre (radii), and its alpha. */
const SPIN_BODY = 0.45;
const SPOT_R = 0.52;
const SPOT_AT = 0.4;
const SPOT_ALPHA = 0.8;
/** A dark edge outside the hitbox, as orbs have, so the shape stands clear of the glow behind. */
const EDGE = 0x05060c;
const EDGE_WIDTH = 0.2;

/**
 * Your own shots are faint (playtest): they can't hurt you, so the eye should go to
 * the enemy shots and echoes, which are drawn at full strength.
 */
export const PLAYER_SHOT_ALPHA = 0.28;
/** How bright a saved draft is: fainter than a shot in flight (playtest), as up to 18 sit around the ship. */
const SAVED_ALPHA = 0.14;

/** Half the side of a square bullet, in radii: as big as its hitbox, give or take the corners. */
const SQUARE_SIDE = 0.9;
/** How dark a bullet's marks are, against its own colour: only a little, so that they don't distract. */
const MARK_SHADE = 0.68;
/** How fast bullets that roll turn (radians a tick). */
const ROLL = 0.05;
const HEXAGON_ROLL = 0.03;
const SPIN_ROLL = 0.12;

/** Radius the bullets are painted at: about the biggest they get on the screen. */
export const STAMP_R = 32;
/** Room for each in the picture, from its centre (radii); with a gap, as smaller copies of the picture blur neighbours together. */
const CELL = 2.25;
/** The part of that round and square bullets take up. The less empty space is drawn, the better. */
const ROUND_REACH = 1.35;
const SILHOUETTE_REACH = 2;
const COLUMNS = 8;

/** Everything is painted in white and greys, and takes the bullet's colour when it is drawn. */
const TINT = 0xffffff;

/** Whose bullet it is: an enemy's, the player's own (see-through, without a dark edge), or a draft still being saved. */
export type Owner = 'enemy' | 'own' | 'saved';
const ALPHA: Record<Owner, number> = { enemy: 1, own: PLAYER_SHOT_ALPHA, saved: SAVED_ALPHA };

/** Every look's picture, for each owner, and what each skin draws plain bullets with. */
export type Stamps = Record<Owner, Map<ShotLook, Texture>> & { plain: Record<Skin['bullet'], Texture> };

/** How a look turns: it points its foot (+y) the way the bullet flies, it rolls (radians a tick), or neither (0). */
export type Turn = 'facing' | number;

const isSquareMark = (look: ShotLook): look is SquareMark => look in SQUARE_MARKS;
const isSilhouette = (look: ShotLook): look is Silhouette => look in SHAPES;

export function turnOf(look: ShotLook): Turn {
  if (isSilhouette(look)) return SHAPES[look].rolls ? ROLL : 'facing';
  if (isSquareMark(look) || look === 'square' || look === 'arrow' || look === 'pie') return 'facing';
  if (look === 'hexagon') return HEXAGON_ROLL;
  if (look === 'spin') return SPIN_ROLL;
  return look === 'screw' || look === 'recycle' || look === 'ball' ? ROLL : 0;
}

const R = STAMP_R;

/** A square, `half` radii from its centre to a side. */
const square = (g: Graphics, x: number, y: number, half: number) => g.rect(x - half * R, y - half * R, 2 * half * R, 2 * half * R);

const hexagon = (g: Graphics, x: number, y: number, r: number) =>
  g.poly(Array.from({ length: 6 }, (_, k) => [x + Math.cos((k / 6) * Math.PI * 2) * r * R, y + Math.sin((k / 6) * Math.PI * 2) * r * R]).flat());

const markAt = (g: Graphics, x: number, y: number, dark: number): Mark => ({ g, x, y, r: R, tint: TINT, dark: shade(TINT, dark), roll: 0, turn: 0 });

/** Paints one bullet, its foot pointing down. */
function paint(g: Graphics, x: number, y: number, look: ShotLook, owner: Owner): void {
  const enemy = owner === 'enemy';
  const alpha = ALPHA[owner];
  const body = { color: TINT, alpha };
  if (isSilhouette(look)) {
    drawShape(markAt(g, x, y, MARK_SHADE), look, 1 + EDGE_WIDTH, EDGE);
  } else if (look === 'square' || isSquareMark(look)) {
    if (enemy) square(g, x, y, SQUARE_SIDE + EDGE_WIDTH).fill(EDGE);
    square(g, x, y, SQUARE_SIDE).fill(body);
    // The player's own are see-through, so they need a darker mark for it to show.
    if (look !== 'square') SQUARE_MARKS[look](markAt(g, x, y, enemy ? MARK_SHADE : RIM_SHADE));
  } else if (look === 'hexagon') {
    // A nut that turns as it goes.
    if (enemy) hexagon(g, x, y, 1 + EDGE_WIDTH).fill(EDGE);
    hexagon(g, x, y, 1).fill(body);
    hexagon(g, x, y, 0.5).fill({ color: shade(TINT, MARK_SHADE), alpha });
  } else if (look === 'ring') {
    // See-through in the middle.
    const middle = R * (1 - RING_WIDTH / 2);
    if (enemy) g.circle(x, y, middle).stroke({ width: R * (RING_WIDTH + 2 * EDGE_WIDTH), color: EDGE });
    g.circle(x, y, middle).stroke({ width: R * RING_WIDTH, ...body });
  } else {
    if (enemy) g.circle(x, y, R * (1 + EDGE_WIDTH)).fill(EDGE);
    if (look === 'rim') {
      g.circle(x, y, R).fill(body);
      g.circle(x, y, R * (1 - RIM_WIDTH / 2)).stroke({ width: R * RIM_WIDTH, color: shade(TINT, RIM_SHADE), alpha });
    } else if (look === 'mine') {
      // A body and studs round the rim (all inside the hitbox).
      g.circle(x, y, R * (STUD_AT - STUD_R * 0.3)).fill(body);
      for (let k = 0; k < MINE_STUDS; k++) {
        const a = (k / MINE_STUDS) * Math.PI * 2;
        g.circle(x + Math.cos(a) * R * STUD_AT, y + Math.sin(a) * R * STUD_AT, R * STUD_R).fill(body);
      }
    } else if (look === 'spin') {
      // A dark body with a lighter spot going round it: a bouncing bullet spins as it flies.
      g.circle(x, y, R).fill({ color: shade(TINT, SPIN_BODY), alpha });
      g.circle(x + R * SPOT_AT, y, R * SPOT_R).fill({ color: TINT, alpha: alpha * SPOT_ALPHA });
    } else if (look !== 'comet' && look !== 'plain') {
      g.circle(x, y, R).fill(body);
      ROUND_MARKS[look](markAt(g, x, y, MARK_SHADE));
    }
  }
}

/** The looks each owner's bullets can have, other than the plain orb and the comet (an orb with a tail). */
const OWN_LOOKS = Object.values(SHOTS).flatMap(({ look }) => (look && ORB_LOOKS.has(look) ? [look] : []));
const LOOKS: Record<Owner, readonly ShotLook[]> = {
  enemy: [...ORB_LOOKS],
  own: OWN_LOOKS,
  // Only drafts are saved.
  saved: SHOTS.draft.look ? [SHOTS.draft.look] : [],
};

/**
 * Paints every look a bullet can have, and the plain ones, into one picture, once, so that all
 * bullets can be drawn in one layer, in any order. Drawing a bullet is then
 * only placing a piece of it: painting each bullet again for every frame made the game lag.
 */
export function makeStamps(renderer: Renderer): Stamps {
  const all = new Graphics();
  const cell = 2 * CELL * STAMP_R;
  let n = 0;
  /** Paints one more, and says which part of the picture shows it. */
  const add = (reach: number, draw: (x: number, y: number) => void): Rectangle => {
    const [x, y] = [((n % COLUMNS) + 0.5) * cell, (Math.floor(n / COLUMNS) + 0.5) * cell];
    n++;
    draw(x, y);
    const half = reach * STAMP_R;
    return new Rectangle(x - half, y - half, 2 * half, 2 * half);
  };
  const plain = {
    // A disc the size of the hitbox, on a dark edge that keeps it clear of the glow behind.
    orb: add(ROUND_REACH, (x, y) => all.circle(x, y, R * (1 + EDGE_WIDTH)).fill(EDGE).circle(x, y, R).fill(TINT)),
    bubble: add(ROUND_REACH, (x, y) => BULLET_SKINS.bubble(all, x, y, R)),
    pie: add(ROUND_REACH, (x, y) => BULLET_SKINS.pie(all, x, y, R)),
  };
  const pieces: { owner: Owner; look: ShotLook; frame: Rectangle }[] = [];
  for (const owner of Object.keys(LOOKS) as Owner[]) {
    for (const look of LOOKS[owner]) {
      pieces.push({ owner, look, frame: add(isSilhouette(look) ? SILHOUETTE_REACH : ROUND_REACH, (x, y) => paint(all, x, y, look, owner)) });
    }
  }
  const { source } = renderer.generateTexture({
    target: all,
    frame: new Rectangle(0, 0, COLUMNS * cell, Math.ceil(n / COLUMNS) * cell),
    resolution: 1,
    antialias: true,
    // Most bullets are a good deal smaller than their picture; without these their marks would shimmer.
    textureSourceOptions: { autoGenerateMipmaps: true },
  });
  all.destroy();
  const piece = (frame: Rectangle) => new Texture({ source, frame });
  const stamps: Stamps = {
    enemy: new Map(),
    own: new Map(),
    saved: new Map(),
    plain: { orb: piece(plain.orb), bubble: piece(plain.bubble), pie: piece(plain.pie) },
  };
  for (const { owner, look, frame } of pieces) stamps[owner].set(look, piece(frame));
  return stamps;
}

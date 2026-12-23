import { Graphics, Rectangle, Texture, type Renderer } from 'pixi.js';
import { ORB_LOOKS, SHOTS, type ShotLook, type Silhouette, type SquareMark } from '../bullets/shots';
import type { Skin } from '../run/skins';
import { ROUND_MARKS, SQUARE_MARKS, type Mark } from './bulletMarks';
import { drawShape, SHAPES } from './bulletShapes';
import { BULLET_SKINS, type BulletSkin } from './bulletSkins';
import { PLAYER_SHOT_ALPHA } from './bulletView';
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

/** How bright a saved draft is: fainter than a shot in flight (playtest), as up to 18 sit around the ship. */
const SAVED_ALPHA = 0.14;

/** Half the side of a square bullet, in radii: as big as its hitbox, give or take the corners. */
const SQUARE_SIDE = 0.9;
/** How dark a bullet's marks are, against its own colour: only a little, so that they don't distract. */
const MARK_SHADE = 0.68;
/** In another skin's bullet, a mark is this much smaller, to stay clear of the rim. */
const MARK_INSIDE = 0.62;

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

/** A bullet's picture: the part that stays upright, then the part that turns. */
export interface Stamp {
  upright?: Texture;
  turning?: Texture;
}
export type Stamps = Record<Owner, Map<ShotLook, Stamp>>;

/** How a look turns: it points its foot (+y) the way the bullet flies, it rolls (radians a tick), or neither (0). */
export type Turn = 'facing' | number;

const isSquareMark = (look: ShotLook): look is SquareMark => look in SQUARE_MARKS;
const isSilhouette = (look: ShotLook): look is Silhouette => look in SHAPES;

export function turnOf(look: ShotLook, skin: Skin['bullet']): Turn {
  if (isSilhouette(look)) return SHAPES[look].rolls ? ROLL : 'facing';
  if (isSquareMark(look) || look === 'square' || look === 'arrow' || look === 'pie') return 'facing';
  if (look === 'hexagon') return HEXAGON_ROLL;
  if (look === 'spin') return SPIN_ROLL;
  if (look === 'screw' || look === 'recycle' || look === 'ball') return ROLL;
  // In a skin, a mine is a few small bullets going round.
  return look === 'mine' && skin !== 'orb' ? ROLL : 0;
}

type Paint = (g: Graphics, x: number, y: number) => void;

const R = STAMP_R;

/** A square, `half` radii from its centre to a side. */
const square = (g: Graphics, x: number, y: number, half: number) => g.rect(x - half * R, y - half * R, 2 * half * R, 2 * half * R);

const hexagon = (g: Graphics, x: number, y: number, r: number) =>
  g.poly(Array.from({ length: 6 }, (_, k) => [x + Math.cos((k / 6) * Math.PI * 2) * r * R, y + Math.sin((k / 6) * Math.PI * 2) * r * R]).flat());

const markAt = (g: Graphics, x: number, y: number, dark: number): Mark => ({ g, x, y, r: R, tint: TINT, dark: shade(TINT, dark), roll: 0, turn: 0 });

/** A bullet as the ordinary skin has it. */
function paintPlain(g: Graphics, x: number, y: number, look: ShotLook, owner: Owner): void {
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
    } else if (look !== 'comet') {
      g.circle(x, y, R).fill(body);
      ROUND_MARKS[look](markAt(g, x, y, MARK_SHADE));
    }
  }
}

/** The mark inside another skin's bullet, so that each kind can still be told apart. */
function paintInside(g: Graphics, x: number, y: number, look: ShotLook, owner: Owner, skin: BulletSkin): void {
  const fill = { color: TINT, alpha: ALPHA[owner] };
  if (look === 'rim') {
    g.circle(x, y, R * 0.45).stroke({ width: R * 0.16, ...fill });
  } else if (look === 'mine') {
    // Small bullets, about to get out.
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      g.circle(x + Math.cos(a) * R * 0.36, y + Math.sin(a) * R * 0.36, R * 0.24).fill(fill);
    }
  } else if (look === 'spin') {
    g.circle(x + R * 0.32, y, R * 0.34).fill(fill);
  } else if (look === 'square') {
    square(g, x, y, 0.4).fill(fill);
  } else if (look === 'hexagon') {
    hexagon(g, x, y, 0.5).fill(fill);
  } else if (look !== 'comet' && look !== 'ring') {
    // The mark is light on dark here, the other way round from on a disc. The player's own stay dark, to be faint.
    const mark: Mark = { ...markAt(g, x, y, owner === 'enemy' ? 1 : RIM_SHADE), r: R * MARK_INSIDE, tint: shade(TINT, skin.inside) };
    if (isSilhouette(look)) drawShape({ ...mark, tint: mark.dark, dark: mark.tint }, look);
    else if (isSquareMark(look)) SQUARE_MARKS[look](mark);
    else ROUND_MARKS[look](mark);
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
 * Paints every look a skin's bullets can have into one picture, once. Drawing a bullet is then
 * only placing a piece of it: painting each bullet again for every frame made the game lag,
 * most of all in the skins whose bullets take more strokes.
 */
export function makeStamps(renderer: Renderer, bullet: Skin['bullet']): Stamps {
  const all = new Graphics();
  const cell = 2 * CELL * STAMP_R;
  /** Which part of the picture each texture shows; they are made once it is painted. */
  const frames: Rectangle[] = [];
  const paint = (reach: number, draw: Paint): number => {
    const n = frames.length;
    const [x, y] = [((n % COLUMNS) + 0.5) * cell, (Math.floor(n / COLUMNS) + 0.5) * cell];
    draw(all, x, y);
    const half = reach * STAMP_R;
    return frames.push(new Rectangle(x - half, y - half, 2 * half, 2 * half)) - 1;
  };

  const skin = bullet === 'orb' ? null : BULLET_SKINS[bullet];
  const cells: { owner: Owner; look: ShotLook; upright?: number; turning?: number }[] = [];
  for (const owner of Object.keys(LOOKS) as Owner[]) {
    const alpha = ALPHA[owner];
    const frame = skin && paint(ROUND_REACH, (g, x, y) => skin.frame(g, x, y, R, TINT, alpha));
    for (const look of LOOKS[owner]) {
      // Waiting bullets are hollow in every skin.
      if (!skin || frame === null || look === 'ring') {
        cells.push({ owner, look, turning: paint(isSilhouette(look) ? SILHOUETTE_REACH : ROUND_REACH, (g, x, y) => paintPlain(g, x, y, look, owner)) });
      } else if (look === skin.same) {
        cells.push({ owner, look, upright: paint(ROUND_REACH, (g, x, y) => skin.plain(g, x, y, R, TINT, alpha)) });
      } else {
        cells.push({ owner, look, upright: frame, turning: paint(1, (g, x, y) => paintInside(g, x, y, look, owner, skin)) });
      }
    }
  }

  const { source } = renderer.generateTexture({
    target: all,
    frame: new Rectangle(0, 0, COLUMNS * cell, Math.ceil(frames.length / COLUMNS) * cell),
    resolution: 1,
    antialias: true,
    // Most bullets are a good deal smaller than their picture; without these their marks would shimmer.
    textureSourceOptions: { autoGenerateMipmaps: true },
  });
  all.destroy();
  const textures = frames.map((frame) => new Texture({ source, frame }));
  const stamps: Stamps = { enemy: new Map(), own: new Map(), saved: new Map() };
  for (const { owner, look, upright, turning } of cells) {
    stamps[owner].set(look, {
      upright: upright === undefined ? undefined : textures[upright],
      turning: turning === undefined ? undefined : textures[turning],
    });
  }
  return stamps;
}

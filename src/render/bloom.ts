import { BlurFilter, Container, Matrix, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import { H, W } from '../config';

/** The glow is made at half size: it is blurred anyway, and costs a quarter as much. */
const SCALE = 0.5;
/** A tight glow round the lines and a wide, softer one: blur (px at half size) and brightness. */
const LAYERS = [
  { blur: 3, alpha: 0.9 },
  { blur: 11, alpha: 0.75 },
];

/** Makes a container's drawing glow: a blurred copy of it, added underneath. */
export class Bloom {
  /** Put this behind the container that glows. */
  readonly view = new Container();
  private copy = RenderTexture.create({ width: W * SCALE, height: H * SCALE, antialias: true });
  private transform = new Matrix().scale(SCALE, SCALE);

  constructor(
    private renderer: Renderer,
    private source: Container,
  ) {
    for (const { blur, alpha } of LAYERS) {
      const s = new Sprite(this.copy);
      s.scale.set(1 / SCALE);
      s.alpha = alpha;
      s.filters = [new BlurFilter({ strength: blur, quality: 3, resolution: SCALE, blendMode: 'add' })];
      this.view.addChild(s);
    }
  }

  /** Copies the source as it is now; call before each frame is drawn. */
  update(): void {
    this.renderer.render({ container: this.source, target: this.copy, transform: this.transform, clear: true, clearColor: [0, 0, 0, 0] });
  }
}

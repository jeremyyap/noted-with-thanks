import { Particle, ParticleContainer, type ParticleContainerOptions, type Texture } from 'pixi.js';

/**
 * A layer of particles that is filled again for every picture: call begin(), then next() for
 * each particle wanted, then end(). Only those are drawn. (Hiding spare ones with alpha 0 isn't
 * enough: the GPU still blends every pixel of them, which made phones lag.)
 *
 * All particles share one texture (or pieces of one picture, with dynamic uvs), so whatever the layer treats as static must be the same for all.
 */
export class LiveParticles {
  readonly view: ParticleContainer;
  /** Every particle made so far; the first ones are those in use. */
  private made: Particle[] = [];
  private used = 0;
  /** The most ever drawn at once: static properties have reached the GPU for that many. */
  private peak = 0;

  constructor(
    private texture: Texture,
    options: Omit<ParticleContainerOptions, 'texture' | 'particles'>,
  ) {
    this.view = new ParticleContainer({ ...options, texture });
  }

  begin(): void {
    this.used = 0;
  }

  /** The next particle, still as it was last used: set everything that varies. */
  next(): Particle {
    const p = (this.made[this.used] ??= new Particle({ texture: this.texture, anchorX: 0.5, anchorY: 0.5 }));
    this.used++;
    return p;
  }

  end(): void {
    const shown = this.view.particleChildren;
    while (shown.length < this.used) shown.push(this.made[shown.length]);
    shown.length = this.used;
    if (this.used > this.peak) {
      this.peak = this.used;
      this.view.update();
    }
  }
}

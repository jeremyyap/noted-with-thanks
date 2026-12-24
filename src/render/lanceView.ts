import { Graphics } from 'pixi.js';
import { LASER_RADIUS, laserStrength } from '../bullets/laser';
import type { BulletPool } from '../bullets/pool';

/** How strongly a patch that warns you off is coloured: enough to stand out, and still see the grid through it. */
const PATCH_ALPHA = 0.4;

/**
 * Draws lances (lasers and laser echoes): pool bullets with a length, which the orb layer skips.
 * There are only ever a few, so one Graphics redrawn each frame is enough.
 */
export class LanceView {
  readonly view = new Graphics();
  /** Patches that warn you off. Goes behind every bullet. */
  readonly patchView = new Graphics();

  constructor(private pool: BulletPool) {}

  sync(): void {
    const g = this.view.clear();
    const patches = this.patchView.clear();
    const { active, count } = this.pool;
    for (let i = 0; i < count; i++) {
      const b = active[i];
      if (b.length <= 0) continue;
      const s = Math.hypot(b.vx, b.vy) || 1;
      const tx = b.x - (b.vx / s) * b.length;
      const ty = b.y - (b.vy / s) * b.length;
      if (b.arming === Infinity && b.radius > LASER_RADIUS) {
        // Not a laser but a patch of the screen to stay out of (see warningPatch).
        patches.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: b.radius * 2, color: b.tint, alpha: PATCH_ALPHA, cap: 'butt' });
        continue;
      }
      const strength = laserStrength(b);
      if (strength < 1) {
        // A laser about to fire is a thin, faint line. As it fades in or out it is wider, but see-through until it can hit.
        // One that will never fire is an outline to go by, so it is plainer to see.
        if (b.arming > 0) g.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: b.arming === Infinity ? 3 : 2, color: b.tint, alpha: b.arming === Infinity ? 1 : 0.35 });
        g.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: b.radius * 2 * strength, color: b.tint, alpha: 0.45 * strength, cap: 'round' });
        continue;
      }
      g.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: b.radius * 2, color: b.tint, cap: 'round' });
      g.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: Math.max(1, b.radius * 0.7), color: 0xffffff, alpha: 0.7, cap: 'round' });
      // A faint halo.
      g.moveTo(tx, ty).lineTo(b.x, b.y).stroke({ width: b.radius * 2 + 7, color: b.tint, alpha: 0.18, cap: 'round' });
    }
  }
}

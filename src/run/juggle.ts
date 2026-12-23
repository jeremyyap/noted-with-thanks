import type { WeaponId } from '../weapons/weapons';
import { MULTITASKING } from './run';

/**
 * Multitasking: a weapon you switch to does extra damage for a while, if it has been put
 * away long enough. Staying on one weapon earns nothing.
 */
export class Juggle {
  /** Ticks each weapon has been put away. One not listed has rested all it needs. */
  private rest = new Map<WeaponId, number>();
  private left = 0;

  /** You switched weapons. */
  switched(from: WeaponId, to: WeaponId): void {
    this.left = this.rested(to) === 1 ? MULTITASKING.ticks : 0;
    this.rest.delete(to);
    this.rest.set(from, 0);
  }

  /** One tick of play. */
  step(): void {
    if (this.left > 0) this.left--;
    for (const [w, t] of this.rest) this.rest.set(w, t + 1);
  }

  /** Whether the weapon in hand has the bonus now. */
  get active(): boolean {
    return this.left > 0;
  }

  /** How much of the bonus is left (0–1). */
  get share(): number {
    return this.left / MULTITASKING.ticks;
  }

  /** How rested a weapon is that you have put away (0–1); at 1, switching to it earns the bonus. */
  rested(w: WeaponId): number {
    return Math.min(1, (this.rest.get(w) ?? MULTITASKING.rest) / MULTITASKING.rest);
  }
}

import type { BulletPool } from '../bullets/pool';
import type { Rng } from '../core/rng';
import type { Enemy } from '../enemies/enemy';
import type { Wind } from './wind';

/** What patterns and the stage script can see and do. Implemented by Game. */
export interface Arena {
  readonly pool: BulletPool;
  readonly rng: Rng;
  readonly wind: Wind;
  readonly player: { x: number; y: number };
  enemyCount(): number;
  spawn(e: Enemy): Enemy;
  /** Sends every enemy still on screen away (wave timed out). */
  retreatAll(): void;
  caption(text: string, ticks?: number): void;
  /** Wave `i` of the `n` in this section is starting (your email types out across them). */
  wave(i: number, n: number): void;
  /** A section of the level is done: in a run, sends that section's email, then offers a choice. */
  sectionClear(): void;
  stageClear(): void;
}

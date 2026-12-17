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
  stageClear(): void;
}

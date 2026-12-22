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
  /** Whether a destroyed Blitz shield's final burst is still playing out. */
  finalBursting(): boolean;
  spawn(e: Enemy): Enemy;
  /** Sends every enemy still on screen away (wave timed out). */
  retreatAll(): void;
  caption(text: string, ticks?: number): void;
  /** Runs `spawnWave`, collecting what it spawns instead of putting it on screen. */
  build(spawnWave: () => void): Enemy[];
  /** The section's whole shield, so your email types out as that much is drained. */
  beginSection(shield: number): void;
  /** A section of the level is done: in a run, sends that section's email, then offers a choice. */
  sectionClear(): void;
  stageClear(): void;
}

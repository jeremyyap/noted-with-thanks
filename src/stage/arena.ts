import type { BulletPool } from '../bullets/pool';
import type { Rng } from '../core/rng';
import type { Enemy } from '../enemies/enemy';

/** What patterns and the stage script can see and do. Implemented by Game. */
export interface Arena {
  readonly pool: BulletPool;
  readonly rng: Rng;
  readonly player: { x: number; y: number };
  enemyCount(): number;
  /** Whether a destroyed Blitz shield's final burst is still playing out. */
  finalBursting(): boolean;
  spawn(e: Enemy): Enemy;
  /** Sends every enemy still on screen away (wave timed out). */
  retreatAll(): void;
  /** Leaves every shield on screen this share of its size (0-1); at 0 they break. */
  runDown(left: number): void;
  caption(text: string, ticks?: number): void;
  /** Runs `spawnWave`, collecting what it spawns instead of putting it on screen. */
  build(spawnWave: () => void): Enemy[];
  /** The section's whole shield, so your email types out as that much is drained. */
  beginSection(shield: number): void;
  /** A wave (or a boss) has just been spawned, with `limit` ticks on its clock for the speed bonus. */
  beginWave(limit: number, boss?: boolean): void;
  /** That wave is over: pays its bonuses (run/scoring.ts). */
  waveClear(): void;
  /** A section of the level is done: in a run, sends that section's email, then offers a choice. */
  sectionClear(): void;
  stageClear(): void;
}

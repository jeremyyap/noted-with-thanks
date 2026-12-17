import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover } from '../enemies/enemy';
import { BLITZ_THRESHOLD, burstRings, type ShieldId, SHIELDS } from '../shields/shields';
import type { Arena } from './arena';

export type Formation = 'single' | 'swarm';
export type WindMode = 'off' | 'left' | 'right' | 'gusting';

const FORMATIONS: Formation[] = ['single', 'swarm'];
const WIND_MODES: WindMode[] = ['off', 'left', 'right', 'gusting'];
/** Steady wind strength for the left/right modes. */
const SANDBOX_WIND = 1.5;
/** Shield of one swarm enemy: a few Spread pellets or 3 Needle shots. */
export const SWARM_SHIELD = 3;
const SWARM_RADIUS = 14;

/** Reads `?sandbox` from the page URL. */
export function sandboxFromUrl(search: string): boolean {
  return new URLSearchParams(search).has('sandbox');
}

/**
 * Sandbox settings: which shield the targets wear, single target or swarm, and the
 * wind. The game calls the change methods from key presses and then restarts the
 * script, so a change takes effect at once.
 */
/** Blitz thresholds the sandbox steps through. */
const THRESHOLDS = [4, 8, 12, 16, 20, 24];

export class Sandbox {
  shieldIdx = 0;
  formation: Formation = 'single';
  wind: WindMode = 'off';

  constructor(readonly shields: ShieldId[] = Object.keys(SHIELDS) as ShieldId[]) {}

  get shield(): ShieldId {
    return this.shields[this.shieldIdx];
  }

  cycleShield(dir: 1 | -1): void {
    this.shieldIdx = (this.shieldIdx + dir + this.shields.length) % this.shields.length;
  }

  toggleFormation(): void {
    this.formation = FORMATIONS[(FORMATIONS.indexOf(this.formation) + 1) % FORMATIONS.length];
  }

  /** Blitz shields' threshold (- and = keys); it also sets their rings and lance length. */
  burstThreshold = BLITZ_THRESHOLD;

  stepThreshold(dir: number): void {
    const i = THRESHOLDS.indexOf(this.burstThreshold);
    this.burstThreshold = THRESHOLDS[Math.max(0, Math.min(THRESHOLDS.length - 1, (i < 0 ? 2 : i) + dir))];
  }

  cycleWind(): void {
    this.wind = WIND_MODES[(WIND_MODES.indexOf(this.wind) + 1) % WIND_MODES.length];
  }

  /** Top-of-screen status line. */
  label(shotName: string): string {
    const shield = SHIELDS[this.shield].name.toUpperCase();
    const burst =
      this.shield === 'blitz'
        ? `\nbursts at ${this.burstThreshold} damage: ${burstRings(this.burstThreshold)} rings`
        : '';
    return `SANDBOX  ${shield} × ${shotName.toUpperCase()}  ·  ${this.formation}  ·  wind ${this.wind}${burst}`;
  }

  /** Positions of a swarm: a tight 4 × 3 block, so wide shots hit several at once. */
  static swarmSlots(): { x: number; y: number }[] {
    const slots: { x: number; y: number }[] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) slots.push({ x: W / 2 + (col - 1.5) * 40, y: 110 + row * 38 });
    }
    return slots;
  }

  /** The sandbox script: sets the wind, spawns attack-free targets, respawns them when cleared. */
  *script(a: Arena): ScriptGen {
    a.wind.set(this.wind === 'left' ? -SANDBOX_WIND : this.wind === 'right' ? SANDBOX_WIND : 0, 0, 30);
    let gustIn = 60;
    for (;;) {
      if (a.enemyCount() === 0) this.spawn(a);
      if (this.wind === 'gusting' && --gustIn <= 0) {
        a.wind.gust(a.rng.range(-3, 3), 90);
        gustIn = 120 + a.rng.int(0, 60);
      }
      yield 1;
    }
  }

  private spawn(a: Arena): void {
    // Synergy only matters next to others, so it gets Alignment-shielded company to protect.
    const synergy = this.shield === 'synergy';
    if (this.formation === 'single') {
      a.spawn(createEnemy({ phases: [{ shield: this.shield, max: 200, burstThreshold: this.burstThreshold }], move: enterHover(W / 2, 160, 70, 360) }));
      if (synergy) {
        for (const dx of [-70, 70]) {
          a.spawn(createEnemy({ phases: [{ shield: 'alignment', max: 60 }], move: enterHover(W / 2 + dx, 190, 70, 360) }));
        }
      }
      return;
    }
    Sandbox.swarmSlots().forEach((s, i) => {
      // In a Synergy swarm, only the middle two are Synergy; the rest are what they protect.
      const shield = synergy && i !== 5 && i !== 6 ? 'alignment' : this.shield;
      a.spawn(
        createEnemy({
          phases: [{ shield, max: SWARM_SHIELD, burstThreshold: this.burstThreshold }],
          radius: SWARM_RADIUS,
          move: enterHover(s.x, s.y, 30, 300),
          score: 50,
        }),
      );
    });
  }
}

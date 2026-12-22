import { W } from '../config';
import type { ScriptGen } from '../core/script';
import { createEnemy, enterHover } from '../enemies/enemy';
import { FORMATION_IDS, FORMATION_NAMES, spawnFormation, swarmAttack, type FormationId } from '../enemies/formations';
import { BLITZ_THRESHOLD, burstRings, type ShieldId, SHIELDS } from '../shields/shields';
import type { Arena } from './arena';

export type Formation = 'single' | FormationId;
export type WindMode = 'off' | 'left' | 'right' | 'gusting';

const FORMATIONS: Formation[] = ['single', ...FORMATION_IDS];
const WIND_MODES: WindMode[] = ['off', 'left', 'right', 'gusting'];
/** Steady wind strength for the left/right modes. */
const SANDBOX_WIND = 1.5;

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
const THRESHOLDS = [2, 4, 8, 12, 16, 20, 24];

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
    const shape = this.formation === 'single' ? 'single' : FORMATION_NAMES[this.formation];
    return `SANDBOX  ${shield} × ${shotName.toUpperCase()}  ·  ${shape}  ·  wind ${this.wind}${burst}`;
  }

  /** The sandbox script: sets the wind, spawns targets (single ones attack-free, swarms firing back), respawns them when cleared. */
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
          a.spawn(createEnemy({ phases: [{ shield: 'plain', max: 60 }], move: enterHover(W / 2 + dx, 190, 70, 360) }));
        }
      }
      return;
    }
    const shape = this.formation;
    // In a Synergy swarm, only the members on the inside are Synergy; the rest are
    // what they protect.
    spawnFormation(a, shape, {
      shieldFor: (m) => (synergy && m.group > 0 ? 'plain' : this.shield),
      burstThreshold: this.burstThreshold,
      // Swarms fire back, so it pays to clear them quickly.
      pattern: (m) => swarmAttack(a, shape, m),
    });
  }
}

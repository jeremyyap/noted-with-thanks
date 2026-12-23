/**
 * Bonuses in a run, on top of the points for draining shields and destroying enemies.
 * They are paid as each wave ends, as each of a boss's shield bars breaks, and at the end
 * for the lives left. All but the last grow with the stage (Procurement is 1), as the waves themselves do.
 */

/** For a wave without losing a life or using a bomb, times the stage. */
const PERFECT_WAVE = 500;
/** The same for each of a boss's shield bars, instead of for the whole fight. */
const PERFECT_BAR = 500;
/** For each second left on the clock when the last enemy is destroyed, times the stage. */
const SPEED = 25;
/** For each life left once the run is approved. */
export const LIFE_BONUS = 5000;

/** What a wave earned. A boss's perfect bonuses are paid bar by bar. */
export interface WaveBonus {
  perfect: number;
  speed: number;
}

/** What a run's bonuses add up to, for the last screen. */
export interface BonusTotals extends WaveBonus {
  /** Without the bosses. */
  waves: number;
  perfectWaves: number;
  /** Bosses' shield bars broken. */
  bars: number;
  perfectBars: number;
}

export class Scoring {
  readonly totals: BonusTotals = { waves: 0, perfectWaves: 0, bars: 0, perfectBars: 0, perfect: 0, speed: 0 };
  private limit = 0;
  private boss = false;
  private ticks = 0;
  /** A life was lost or a bomb used since the last wave ended or bar broke, so those in between count against the next. */
  private flawed = false;
  /** An enemy flew off instead of being destroyed. */
  private escaped = false;

  /** A wave is on screen, with `limit` ticks on its clock. */
  begin(limit: number, boss: boolean): void {
    this.limit = limit;
    this.boss = boss;
    this.ticks = 0;
    this.escaped = false;
  }

  /** One tick with enemies on screen: the clock stops as the last one goes. */
  tick(): void {
    this.ticks++;
  }

  /** A life was lost or a bomb used. */
  flaw(): void {
    this.flawed = true;
  }

  /** An enemy left alive: no speed bonus, as waiting a wave out isn't clearing it. */
  escape(): void {
    this.escaped = true;
  }

  /** A boss's shield bar broke in stage `stage`: what that earned. */
  bar(stage: number): number {
    const perfect = this.flawed ? 0 : PERFECT_BAR * stage;
    const t = this.totals;
    t.bars++;
    if (perfect) t.perfectBars++;
    t.perfect += perfect;
    this.flawed = false;
    return perfect;
  }

  /** The wave is over: what it earned, in stage `stage` (from 1). */
  end(stage: number): WaveBonus {
    const secondsLeft = Math.max(0, Math.floor((this.limit - this.ticks) / 60));
    const bonus = {
      perfect: this.boss || this.flawed ? 0 : PERFECT_WAVE * stage,
      speed: this.escaped ? 0 : secondsLeft * SPEED * stage,
    };
    const t = this.totals;
    if (!this.boss) t.waves++;
    if (bonus.perfect) t.perfectWaves++;
    t.perfect += bonus.perfect;
    t.speed += bonus.speed;
    this.flawed = false;
    return bonus;
  }
}

/** The lines shown as a wave ends: none if it earned nothing. */
export function bonusLines({ perfect, speed }: WaveBonus): string[] {
  return [...(perfect ? [`PERFECT WAVE +${perfect}`] : []), ...(speed ? [`SPEED +${speed}`] : [])];
}

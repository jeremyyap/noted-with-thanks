import { describe, expect, it } from 'vitest';
import { bonusLines, Scoring } from '../src/run/scoring';

/** Plays a wave with 30 seconds on its clock, taking `seconds`. */
function wave(s: Scoring, seconds: number, boss = false, during = () => {}) {
  s.begin(30 * 60, boss);
  for (let t = 0; t < seconds * 60; t++) s.tick();
  during();
}

describe('wave bonuses', () => {
  it('pay for a perfect wave and the seconds left, more in later stages', () => {
    const s = new Scoring();
    wave(s, 20);
    expect(s.end(1)).toEqual({ perfect: 500, speed: 250 });
    wave(s, 20);
    expect(s.end(4)).toEqual({ perfect: 2000, speed: 1000 });
    expect(s.totals).toMatchObject({ waves: 2, perfectWaves: 2, perfect: 2500, speed: 1250 });
  });

  it("a boss pays for each shield bar broken without a flaw, then only for speed", () => {
    const s = new Scoring();
    const paid: number[] = [];
    wave(s, 20, true, () => {
      paid.push(s.bar(2));
      s.flaw();
      paid.push(s.bar(2), s.bar(2));
    });
    expect(paid).toEqual([1000, 0, 1000]);
    expect(s.end(2)).toEqual({ perfect: 0, speed: 500 });
    expect(s.totals).toEqual({ waves: 0, perfectWaves: 0, bars: 3, perfectBars: 2, perfect: 2000, speed: 500 });
  });

  it('a lost life or a bomb costs the perfect bonus of that wave only', () => {
    const s = new Scoring();
    wave(s, 20, false, () => s.flaw());
    expect(s.end(1)).toEqual({ perfect: 0, speed: 250 });
    wave(s, 20);
    expect(s.end(1).perfect).toBe(500);
  });

  it('one between waves counts against the next', () => {
    const s = new Scoring();
    wave(s, 20);
    s.end(1);
    s.flaw();
    wave(s, 20);
    expect(s.end(1).perfect).toBe(0);
  });

  it('no speed bonus after the clock runs out, or if an enemy got away', () => {
    const s = new Scoring();
    wave(s, 40);
    expect(s.end(1).speed).toBe(0);
    wave(s, 20, false, () => s.escape());
    expect(s.end(1).speed).toBe(0);
    wave(s, 20);
    expect(s.end(1).speed).toBe(250);
  });

  it('are named on screen only when earned', () => {
    expect(bonusLines({ perfect: 500, speed: 250 })).toEqual(['PERFECT WAVE +500', 'SPEED +250']);
    expect(bonusLines({ perfect: 0, speed: 250 })).toEqual(['SPEED +250']);
    expect(bonusLines({ perfect: 0, speed: 0 })).toEqual([]);
  });
});

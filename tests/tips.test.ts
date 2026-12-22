import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { pickTip, TIP_WIDTH, TIPS, type Tip } from '../src/run/tips';

describe('game over tips', () => {
  it('fit the game over screen', () => {
    const lines = TIPS.flatMap((t) => [t.text, t.touch ?? '']).flatMap((s) => s.split('\n'));
    expect(lines.filter((l) => l.length > TIP_WIDTH)).toEqual([]);
  });

  it('never repeat back to back, and all come up', () => {
    const rng = new Rng(1);
    const seen = new Set<Tip>();
    let last: Tip | null = null;
    for (let i = 0; i < 500; i++) {
      const tip = pickTip(rng, last);
      expect(tip).not.toBe(last);
      seen.add(tip);
      last = tip;
    }
    expect(seen.size).toBe(TIPS.length);
  });
});

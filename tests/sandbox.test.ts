import { describe, expect, it } from 'vitest';
import { Sandbox, sandboxFromUrl } from '../src/stage/sandbox';

describe('sandbox', () => {
  it('is turned on by ?sandbox', () => {
    expect(sandboxFromUrl('?sandbox')).toBe(true);
    expect(sandboxFromUrl('?practice=burst')).toBe(false);
  });

  it('cycles shields both ways and wraps', () => {
    const sb = new Sandbox(['alignment', 'leverage', 'blitz']);
    sb.cycleShield(-1);
    expect(sb.shield).toBe('blitz');
    sb.cycleShield(1);
    sb.cycleShield(1);
    expect(sb.shield).toBe('leverage');
  });

  it('cycles formation and wind', () => {
    const sb = new Sandbox();
    sb.toggleFormation();
    expect(sb.formation).toBe('swarm');
    sb.toggleFormation();
    expect(sb.formation).toBe('single');
    const seen = [sb.wind];
    for (let i = 0; i < 4; i++) (sb.cycleWind(), seen.push(sb.wind));
    expect(seen).toEqual(['off', 'left', 'right', 'gusting', 'off']);
  });

  it('packs the swarm tightly without shields overlapping', () => {
    const slots = Sandbox.swarmSlots();
    expect(slots).toHaveLength(12);
    for (const a of slots) {
      const nearest = Math.min(...slots.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
      expect(nearest).toBeGreaterThanOrEqual(2 * 14); // swarm shield radius
      expect(nearest).toBeLessThan(50);
    }
  });

  it('cycles through all seven shields by default', () => {
    const sb = new Sandbox();
    const seen = new Set<string>();
    for (let i = 0; i < 7; i++) (seen.add(sb.shield), sb.cycleShield(1));
    expect(seen.size).toBe(7);
    expect(sb.shield).toBe('alignment');
  });
});

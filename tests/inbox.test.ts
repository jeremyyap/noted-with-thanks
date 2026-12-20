import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DEPARTMENTS } from '../src/run/run';
import { fillerPool, INBOX_SIZE, pickInbox, when } from '../src/ui/inbox';

const NOW = new Date('2026-12-20T06:30:00Z'); // 2.30pm, Sunday, in Singapore

describe('inbox', () => {
  it('has a backstory for every department, and Procurement', () => {
    const groups = new Set(fillerPool('Sam').map((t) => t.group));
    for (const d of [...DEPARTMENTS, 'intro']) expect(groups.has(d), d).toBe(true);
  });

  it('keeps each thread oldest first', () => {
    for (const t of fillerPool('Sam')) {
      const ago = t.emails.map((e) => e.ago);
      expect(ago, t.subject).toEqual([...ago].sort((a, b) => b - a));
    }
  });

  it('shows a random subset: the welcome, the run\'s approvers, one per group, newest first', () => {
    const pool = fillerPool('Sam');
    const groupOf = new Map(pool.map((t) => [t.subject, t.group]));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const route = ['intro', DEPARTMENTS[seed % 7], DEPARTMENTS[(seed + 3) % 7], 'boss'];
      const inbox = pickInbox(new Rng(seed), 'Sam', route, NOW);
      expect(inbox).toHaveLength(INBOX_SIZE);
      const groups = inbox.map((t) => groupOf.get(t.subject));
      expect(new Set(groups).size).toBe(groups.length);
      expect(groups).toContain('welcome');
      for (const g of route.slice(0, 3)) expect(groups).toContain(g);
      inbox.forEach((t) => seen.add(t.subject));
    }
    // Over many runs, most of the pool turns up.
    expect(seen.size).toBeGreaterThan(pool.length * 0.8);
    expect(pickInbox(new Rng(1), 'Sam', [], NOW)).not.toEqual(pickInbox(new Rng(2), 'Sam', [], NOW));
  });

  it('dates emails the way a mail client does', () => {
    const ago = (min: number) => when(new Date(NOW.getTime() - min * 60_000), NOW);
    expect(ago(30)).toBe('2:00 pm');
    expect(ago(24 * 60)).toBe('Yesterday');
    expect(ago(3 * 24 * 60)).toBe('Thu');
    expect(ago(10 * 24 * 60)).toBe('10 Dec');
  });
});

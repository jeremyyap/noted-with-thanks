import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DEPARTMENTS } from '../src/run/run';
import { fillerPool, INBOX_SIZE, pickInbox, when } from '../src/ui/inbox';

const NOW = new Date('2026-12-20T06:30:00Z'); // 2.30pm, Sunday, in Singapore

describe('inbox', () => {
  it('has a backstory for every department, and Procurement', () => {
    const depts = new Set(fillerPool('Sam').map((t) => t.dept));
    for (const d of [...DEPARTMENTS, 'intro']) expect(depts.has(d), d).toBe(true);
  });

  it('keeps each thread oldest first', () => {
    for (const t of fillerPool('Sam')) {
      const ago = t.emails.map((e) => e.ago);
      expect(ago, t.subject).toEqual([...ago].sort((a, b) => b - a));
    }
  });

  it('shows a random subset: the welcome, a backstory for each of the run\'s approvers, no repeats', () => {
    const pool = fillerPool('Sam');
    const bySubject = new Map(pool.map((t) => [t.subject, t]));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const route = ['intro', DEPARTMENTS[seed % 7], DEPARTMENTS[(seed + 3) % 7], 'boss'];
      const inbox = pickInbox(new Rng(seed), 'Sam', route, NOW);
      expect(inbox).toHaveLength(INBOX_SIZE);
      const threads = inbox.map((t) => bySubject.get(t.subject)!);
      expect(new Set(threads).size).toBe(threads.length);
      expect(threads.some((t) => t.always)).toBe(true);
      for (const d of route.slice(0, 3)) expect(threads.some((t) => t.dept === d), d).toBe(true);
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

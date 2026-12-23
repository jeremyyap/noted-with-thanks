import { load, save } from '../core/storage';
import type { ModeId } from './modes';

/**
 * The daily challenge: one run a day, the same for everyone, at the day's difficulty so that
 * scores compare. It gets harder through the week. From Sunday, as Date counts them.
 */
const WEEK: readonly ModeId[] = ['burnout', 'office', 'office', 'office', 'overtime', 'overtime', 'burnout'];

/** The difficulty of a day's challenge ('2026-12-23'). */
export const dailyMode = (date: string): ModeId => WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** Today in Singapore, like the taskbar's clock: '2026-12-23'. */
export function dailyDate(now = new Date()): string {
  // Singapore is UTC+8 all year.
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

/** A day's seed. Typed seeds have no small letters, so none of them is a daily one. */
export const dailySeed = (date: string): string => `daily ${date}`;

/** 'Wed, 23 Dec' */
export function dateLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** What this browser keeps of a day's challenge (only the latest day played). */
export interface DailyRecord {
  date: string;
  best: number;
  /** Whether any try got the final approval. */
  cleared: boolean;
  tries: number;
}

const KEY = 'daily';

export function dailyRecord(date: string): DailyRecord | null {
  try {
    const r = JSON.parse(load(KEY) ?? 'null') as DailyRecord | null;
    return r?.date === date ? r : null;
  } catch {
    return null;
  }
}

/** Adds a finished try, and returns the day's record with it. */
export function recordDaily(date: string, score: number, cleared: boolean): DailyRecord {
  const r = dailyRecord(date) ?? { date, best: 0, cleared: false, tries: 0 };
  const next = { date, best: Math.max(r.best, score), cleared: r.cleared || cleared, tries: r.tries + 1 };
  save(KEY, JSON.stringify(next));
  return next;
}

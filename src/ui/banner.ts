import { dailyRecord, dateLabel, type DailyRecord } from '../run/daily';
import { MODES } from '../run/modes';
import { levelName, type Run } from '../run/run';
import { LIFE_BONUS, type BonusTotals } from '../run/scoring';
import type { Tip } from '../run/tips';
import { trialLabel, type Trial } from '../stage/trial';
import { pausedControls } from './controls';

export type State = 'title' | 'pick' | 'mail' | 'playing' | 'paused' | 'gameover' | 'clear';

/** What the banner depends on. */
export interface BannerInfo {
  state: State;
  /** The run in progress; null in the sandbox, practice and previews. */
  run: Run | null;
  sandbox: boolean;
  preview: boolean;
  trial: Trial | null;
  /** Waiting to start the run. */
  first: boolean;
  /** The request form is open. */
  formOpen: boolean;
  /** The reply to the email you sent has arrived. */
  replied: boolean;
  seed: string;
  /** The day of the daily challenge being played, or null. */
  day: string | null;
  /** The day's record, once this try is in it. */
  record: DailyRecord | null;
  score: number;
  /** The run's bonuses, and the lives left. */
  bonuses: BonusTotals & { lives: number };
  tip: Tip | null;
  /** Say "tap" instead of naming keys. */
  touch: boolean;
}

/** The text over the middle of the playfield, or '' for none. */
export function banner(b: BannerInfo): string {
  const { run, touch } = b;
  const pressTo = (what: string) => (touch ? `tap to ${what}` : `press Z to ${what}`);
  switch (b.state) {
    case 'title':
      if (b.sandbox) return `SANDBOX\n\nTry any shield against any shot.\nTargets don't attack; you are invincible.\n\n${pressTo('start')}`;
      // The menu, a part of the page (ui/menu.ts), says the rest.
      return b.preview ? `PREVIEW${b.trial ? `\n${trialLabel(b.trial)}` : ''}\n\n${pressTo('start')}` : '';
    case 'pick': {
      // The choice is shown in a dialog window on the page (see ui/choice.ts), once you reply.
      if (b.formOpen) return '';
      // The first one also tells you that your seed is a secret one.
      const secret = run?.secret && b.first ? `SECRET SEED\n${run.secret.blurb}\n\n` : '';
      return `${secret}NEW EMAIL${touch ? '' : '\n\nread it, then press Reply\n(or Z)'}`;
    }
    case 'mail':
      return b.replied ? 'NEW REPLY' : 'MESSAGE SENT\n\nwaiting for a reply…';
    case 'paused':
      return `PAUSED${runLabel(b)}\n\n${pausedControls(touch, !run?.secret?.waitOut)}`;
    case 'gameover': {
      const level = run ? `\n${levelName(run.route[run.at])}` : '';
      return `GAME OVER${level}\n\nscore ${b.score}${runLabel(b)}${tipText(b)}\n\n${pressTo('retry')}`;
    }
    case 'clear':
      return `${run ? 'APPROVED' : 'STAGE CLEAR'}\n\nscore ${b.score}${bonusLines(b)}${runLabel(b)}\n\n${pressTo('play again')}`;
    case 'playing':
      return '';
  }
}

/** How much of a finished run's score came from each bonus. */
function bonusLines({ run, bonuses: b }: BannerInfo): string {
  if (!run) return '';
  return `\n\nperfect waves ${b.perfectWaves}/${b.waves}\nperfect boss shields ${b.perfectBars}/${b.bars}\nperfect bonus  +${b.perfect}\nspeed bonus  +${b.speed}\nlives left ${b.lives}  +${b.lives * LIFE_BONUS}`;
}

/** Which run this is: its difficulty and seed, or the day of the challenge and your best score. */
function runLabel({ run, day, record, seed }: BannerInfo): string {
  if (!run) return '';
  const mode = MODES[run.mode].name;
  if (!day) return `\n\n${mode}\nseed ${run.secret?.seed ?? seed}${run.secret ? `\n${run.secret.blurb}` : ''}`;
  const best = (record ?? dailyRecord(day))?.best;
  return `\n\nDaily challenge\n${dateLabel(day)} · ${mode}${best ? `\nbest today ${best}` : ''}`;
}

/** The game over screen's tip, under a heading. */
function tipText({ tip, touch }: BannerInfo): string {
  return tip ? `\n\n· tip ·\n${(touch && tip.touch) || tip.text}` : '';
}

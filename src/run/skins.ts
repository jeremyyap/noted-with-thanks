import { load, save } from '../core/storage';

/**
 * Skins: other looks for the game. Typing a skin's seed (run/secrets.ts) starts a run in it and
 * unlocks it in this browser; the main menu then offers it for every kind of game. A skin only
 * changes how things are drawn: hitboxes, colours and what each bullet does stay the same.
 */
export const SKIN_IDS = ['email', 'papertrail', 'bubbletea', 'spreadsheet'] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export interface Skin {
  name: string;
  /** What enemies are, inside their shields. */
  enemy: 'envelope' | 'cup' | 'sheet';
  /** What plain bullets are; those with a look of their own keep it. */
  bullet: 'orb' | 'bubble' | 'pie';
  /** Enemies and their bullets leave longer, brighter light trails. */
  longTrails?: boolean;
}

export const SKINS: Record<SkinId, Skin> = {
  email: { name: 'Email', enemy: 'envelope', bullet: 'orb' },
  papertrail: { name: 'Paper trail', enemy: 'envelope', bullet: 'orb', longTrails: true },
  bubbletea: { name: 'Bubble tea', enemy: 'cup', bullet: 'bubble' },
  spreadsheet: { name: 'Spreadsheet', enemy: 'sheet', bullet: 'pie' },
};

/** The skins this browser can use: the ordinary one, and those unlocked. */
export function unlockedSkins(): SkinId[] {
  const kept = (load('skins') ?? '').split(',');
  return SKIN_IDS.filter((id) => id === 'email' || kept.includes(id));
}

export function chosenSkin(): SkinId {
  const id = load('skin');
  return unlockedSkins().find((s) => s === id) ?? 'email';
}

export function chooseSkin(id: SkinId): void {
  save('skin', id);
}

/** Unlocks a skin and puts it on. */
export function unlockSkin(id: SkinId): void {
  save('skins', [...new Set([...unlockedSkins(), id])].join());
  chooseSkin(id);
}

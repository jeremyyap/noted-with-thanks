import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SECRETS } from '../src/run/secrets';
import { chooseSkin, chosenSkin, SKIN_IDS, unlockedSkins, unlockSkin } from '../src/run/skins';

describe('skins', () => {
  const kept = new Map<string, string>();
  beforeEach(() => vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) }));
  afterEach(() => {
    vi.unstubAllGlobals();
    kept.clear();
  });

  it('are locked until their seed is typed, then stay on until another is chosen', () => {
    expect(unlockedSkins()).toEqual(['email']);
    chooseSkin('bubbletea');
    expect(chosenSkin()).toBe('email');
    unlockSkin('bubbletea');
    expect(unlockedSkins()).toEqual(['email', 'bubbletea']);
    expect(chosenSkin()).toBe('bubbletea');
    chooseSkin('email');
    expect(chosenSkin()).toBe('email');
    expect(unlockedSkins()).toContain('bubbletea');
  });

  it('each have a seed, except the ordinary one', () => {
    expect(SECRETS.flatMap((s) => s.skin ?? [])).toEqual(SKIN_IDS.filter((id) => id !== 'email'));
  });

  it('ignore whatever else is stored', () => {
    kept.set('noted-with-thanks.skins', 'nonsense,,bubbletea');
    kept.set('noted-with-thanks.skin', 'nonsense');
    expect(unlockedSkins()).toEqual(['email', 'bubbletea']);
    expect(chosenSkin()).toBe('email');
  });
});

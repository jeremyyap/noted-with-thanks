import type { ScriptGen } from '../core/script';
import type { Arena } from './arena';
import { bossGallery, bossGalleryFromUrl } from './bosses';
import { demoFromUrl, emitterDemo, practice, practiceShieldFromUrl } from './practice';
import { waveGallery, waveGalleryFromUrl } from './waveGallery';

/** Something to look at on its own, instead of the game. (The sandbox has keys of its own: see sandbox.ts.) */
export interface Preview {
  script(a: Arena): ScriptGen;
  /** Different on every load. */
  random?: boolean;
}

/** The preview the page URL asks for (`?demo=`, `?practice=`, `?boss=`, `?waves=`...), or null. */
export function previewFromUrl(search: string): Preview | null {
  const shield = practiceShieldFromUrl(search);
  const bosses = bossGalleryFromUrl(search);
  const waves = waveGalleryFromUrl(search);
  if (demoFromUrl(search)) return { script: emitterDemo };
  if (shield) return { script: (a) => practice(a, shield) };
  if (bosses) return { script: (a) => bossGallery(a, bosses), random: true };
  if (waves) return { script: (a) => waveGallery(a, waves), random: true };
  return null;
}

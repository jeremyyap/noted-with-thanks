/** The player's name, used in the emails. Kept in this browser; "Intern" until given. */
const KEY = 'noted-with-thanks.name';
export const DEFAULT_NAME = 'Intern';
export const MAX_NAME = 24;

/** Whether the player has given a name (in this browser). */
export function hasPlayerName(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function playerName(): string {
  try {
    return localStorage.getItem(KEY) || DEFAULT_NAME;
  } catch {
    return DEFAULT_NAME;
  }
}

/** Saves a name: trimmed, inner spaces collapsed, at most MAX_NAME characters; blank means the default. */
export function setPlayerName(raw: string): string {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) || DEFAULT_NAME;
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Not stored: asked again next visit.
  }
  return name;
}

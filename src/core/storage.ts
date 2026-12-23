/** Small things kept in this browser. Storage may be unavailable (private mode): then nothing is kept. */
const PREFIX = 'noted-with-thanks.';

export function load(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Not kept.
  }
}

/** The game's controls, for the menu and the pause screen: what to press, and what it does. */
export const CONTROLS: readonly (readonly [string, string])[] = [
  ['Arrows', 'move'],
  ['Z', 'fire'],
  ['X', 'bomb'],
  ['Shift', 'focus'],
  ['1-3, Q/E', 'switch weapon'],
  ['P', 'pause'],
  ['M', 'mute'],
];

export const TOUCH_CONTROLS: typeof CONTROLS = [
  ['Drag', 'move'],
  ['Hold a weapon', 'fire'],
  ['Tap the bomb', 'bomb'],
];

/** The controls while paused, one per line, padded so that the columns line up when centred in a monospace font. */
export function pausedControls(touch: boolean): string {
  const rows = touch ? [...TOUCH_CONTROLS, ['Tap', 'resume'] as const] : CONTROLS.map(([k, what]) => [k, what === 'pause' ? 'resume' : what] as const);
  const keys = Math.max(...rows.map(([k]) => k.length)) + 2;
  const all = keys + Math.max(...rows.map(([, what]) => what.length));
  // No-break spaces: a wrapping banner trims ordinary ones at the end, unaligning the rows.
  return rows.map(([k, what]) => (k.padEnd(keys) + what).padEnd(all).replaceAll(' ', '\u00a0')).join('\n');
}

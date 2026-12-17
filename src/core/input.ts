const BLOCKED = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F3', 'ShiftLeft', 'ShiftRight',
]);

function isTextField(t: EventTarget | null): boolean {
  return typeof HTMLElement !== 'undefined' && t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
}

/**
 * Keyboard state, read once per simulation tick.
 * "pressed" holds keys that went down since the last tick, so a press is never lost
 * when a render frame runs zero ticks.
 */
export class Input {
  private held = new Set<string>();
  private queued = new Set<string>();
  private pressedNow = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      // Typing in a text field on the page (your name) is not playing.
      if (isTextField(e.target)) return;
      if (BLOCKED.has(e.code)) e.preventDefault();
      if (!e.repeat) this.queued.add(e.code);
      this.held.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.held.clear());
  }

  /** Call at the start of each tick. */
  beginTick(): void {
    this.pressedNow = this.queued;
    this.queued = new Set();
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  wasPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressedNow.has(c));
  }
}

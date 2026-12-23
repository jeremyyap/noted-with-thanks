/**
 * A coroutine script: `yield n` pauses for n ticks. Used for enemy attack patterns
 * and the stage timeline so they read top to bottom.
 */
export type ScriptGen = Generator<number, void, void>;

export class Script {
  private wait = 0;
  /** What rounding has left over of the last wait, so that a tempo is kept exactly. */
  private rest = 0;
  done = false;

  constructor(private gen: ScriptGen) {}

  /** Advances it by one tick. At a tempo of 2 its waits are half as long, except those of a single tick (see exactly). */
  step(tempo = 1): void {
    if (this.done) return;
    if (this.wait > 0) {
      this.wait--;
      return;
    }
    const r = this.gen.next();
    if (r.done) {
      this.done = true;
      return;
    }
    let ticks = r.value;
    if (tempo !== 1 && ticks > 1) {
      const due = ticks / tempo + this.rest;
      ticks = Math.max(1, Math.floor(due));
      this.rest = due - ticks;
    }
    this.wait = Math.max(0, ticks - 1);
  }
}

/** Waits this many ticks whatever the script's tempo: for what has to stay in time with something else. */
export function* exactly(ticks: number): ScriptGen {
  for (let i = 0; i < ticks; i++) yield 1;
}

/** Yields until cond() is true, checking once per tick. */
export function* until(cond: () => boolean): ScriptGen {
  while (!cond()) yield 1;
}

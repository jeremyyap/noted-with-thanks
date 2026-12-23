/**
 * A coroutine script: `yield n` pauses for n ticks. Used for enemy attack patterns
 * and the stage timeline so they read top to bottom.
 */
export type ScriptGen = Generator<number, void, void>;

export class Script {
  private wait = 0;
  done = false;
  /** Another script that runs in step with this one, even after it is done. */
  beside: Script | null = null;

  constructor(private gen: ScriptGen) {}

  step(): void {
    this.beside?.step();
    if (this.done) return;
    if (this.wait > 0) {
      this.wait--;
      return;
    }
    const r = this.gen.next();
    if (r.done) this.done = true;
    else this.wait = Math.max(0, r.value - 1);
  }
}

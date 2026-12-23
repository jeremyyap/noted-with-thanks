import { Bullet } from './bullet';

/**
 * Fixed-size bullet pool. Slots are preallocated so nothing is allocated during play.
 * `active[0..count)` holds the live bullets; release() swap-removes, so iterate
 * backwards when releasing during a loop.
 */
export class BulletPool {
  readonly slots: Bullet[];
  readonly active: Bullet[];
  count = 0;
  /** Live bullets with reflected = true, for the global reflection cap. */
  reflectedCount = 0;
  /** How fast enemies' own bullets fly, as a share of normal (see stage/trial.ts). Shots, pushback and lasers aren't affected. */
  enemyPace = 1;
  /** How many times as fast as usual enemies' lasers fire, and then go out. */
  laserPace = 1;
  private free: number[];

  constructor(readonly capacity: number) {
    this.slots = Array.from({ length: capacity }, (_, i) => new Bullet(i));
    this.active = new Array<Bullet>(capacity);
    this.free = [];
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i);
  }

  /** Returns a reset, live bullet, or null if the pool is full. */
  alloc(): Bullet | null {
    const id = this.free.pop();
    if (id === undefined) return null;
    const b = this.slots[id];
    b.reset();
    b.alive = true;
    b.activeIdx = this.count;
    this.active[this.count++] = b;
    return b;
  }

  release(b: Bullet): void {
    if (!b.alive) return;
    if (b.reflected) this.reflectedCount--;
    b.alive = false;
    const last = this.active[--this.count];
    this.active[b.activeIdx] = last;
    last.activeIdx = b.activeIdx;
    b.activeIdx = -1;
    this.free.push(b.id);
  }

  /** Flags a bullet as reflected and keeps reflectedCount in step. */
  markReflected(b: Bullet): void {
    if (!b.reflected) {
      b.reflected = true;
      this.reflectedCount++;
    }
  }

  clear(predicate: (b: Bullet) => boolean = () => true): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const b = this.active[i];
      if (predicate(b)) this.release(b);
    }
  }
}

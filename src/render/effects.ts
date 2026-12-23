import { Graphics } from 'pixi.js';
import { spread } from '../bullets/wipe';
import type { Rng } from '../core/rng';
import { NEON_LINE } from './shapes';

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  len: number;
  color: number;
  width: number;
}

/** A short line flying off: a spark from a hit, or a piece of a broken enemy. */
interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  length: number;
  t: number;
  life: number;
  color: number;
}

const MAX = 96;
const MAX_SHARDS = 300;
/** Share of a shard's speed it keeps each tick. */
const SHARD_DRAG = 0.95;

/** Expanding, fading rings and flying shards: hit sparks, shield breaks, bursts, player hits. */
export class Effects {
  readonly view = new Graphics();
  private rings: Ring[] = [];
  private shards: Shard[] = [];

  /** @param rng its own, so effects never change how a run plays out */
  constructor(private rng: Rng) {}

  ring(x: number, y: number, r0: number, r1: number, len: number, color: number, width = 2): void {
    if (this.rings.length >= MAX) this.rings.shift();
    this.rings.push({ x, y, r0, r1, t: 0, len, color, width });
  }

  /** A few sparks where a shot hit. */
  sparks(x: number, y: number, color: number): void {
    for (let i = 0; i < 3; i++) this.shard(x, y, color, 2.5, 4, 0, 18);
  }

  /** A single spark where a bullet was wiped away. */
  pop(x: number, y: number, color: number): void {
    this.shard(x, y, color, 2.5, 6, 0, 20);
  }

  /** An enemy (or a boss's shield) flies to pieces. */
  shatter(x: number, y: number, color: number): void {
    for (let i = 0; i < 16; i++) this.shard(x, y, color, 4.5, this.rng.range(5, 15), this.rng.range(-0.15, 0.15), 42);
  }

  private shard(x: number, y: number, color: number, maxSpeed: number, length: number, spin: number, life: number): void {
    if (this.shards.length >= MAX_SHARDS) this.shards.shift();
    const angle = this.rng.range(0, Math.PI * 2);
    const speed = this.rng.range(0.3, 1) * maxSpeed;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this.shards.push({ x, y, vx, vy, angle, spin, length, t: 0, life: life * this.rng.range(0.7, 1.2), color });
  }

  clear(): void {
    this.rings.length = 0;
    this.shards.length = 0;
  }

  step(): void {
    for (const r of this.rings) r.t++;
    this.rings = this.rings.filter((r) => r.t < r.len);
    for (const s of this.shards) {
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= SHARD_DRAG;
      s.vy *= SHARD_DRAG;
      s.angle += s.spin;
      s.t++;
    }
    this.shards = this.shards.filter((s) => s.t < s.life);
  }

  draw(): void {
    const g = this.view.clear();
    for (const r of this.rings) {
      const k = r.t / r.len;
      g.circle(r.x, r.y, r.r0 + (r.r1 - r.r0) * spread(k)).stroke({ width: r.width * 0.6 * (1 - k * 0.5), color: r.color, alpha: 1 - k });
    }
    for (const s of this.shards) {
      const dx = (Math.cos(s.angle) * s.length) / 2;
      const dy = (Math.sin(s.angle) * s.length) / 2;
      g.moveTo(s.x - dx, s.y - dy)
        .lineTo(s.x + dx, s.y + dy)
        .stroke({ width: NEON_LINE * 0.7, color: s.color, alpha: 1 - s.t / s.life });
    }
  }
}

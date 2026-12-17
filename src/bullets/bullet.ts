export type Faction = 'player' | 'enemy';
export type Motion = 'straight' | 'sine' | 'accel' | 'boomerang';
export type WeaponId = 'needle' | 'spread' | 'orb';

/**
 * One bullet slot. Player shots, enemy shots and reflected shots all share this shape,
 * which is what lets a shield turn a player shot into an enemy shot in place.
 *
 * vx/vy is the bullet's own (base) velocity; motion patterns add to it, and
 * dx/dy is the drift the wind has built up.
 */
export class Bullet {
  alive = false;
  /** Position in the pool's active list; maintained by BulletPool. */
  activeIdx = -1;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  dx = 0;
  dy = 0;
  radius = 4;
  power = 1;
  windFactor = 0;

  motion: Motion = 'straight';
  /** sine: wobble amplitude (px/tick) and angular frequency (rad/tick). */
  amp = 0;
  freq = 0;
  phase = 0;
  /** accel: speed gained per tick, up to maxSpeed. boomerang: vy gained per tick. */
  accel = 0;
  maxSpeed = 0;

  age = 0;
  faction: Faction = 'enemy';
  reflected = false;
  amplified = false;
  /** Weapon that fired it (kept through reflection, so bursts can inherit its traits). */
  weapon: WeaponId | null = null;
  tint = 0xffffff;
  /** Outline colour; 0 = no outline. Reflected bullets get their shield's colour. */
  outline = 0;

  constructor(readonly id: number) {}

  reset(): void {
    this.x = this.y = this.vx = this.vy = this.dx = this.dy = 0;
    this.radius = 4;
    this.power = 1;
    this.windFactor = 0;
    this.motion = 'straight';
    this.amp = this.freq = this.phase = this.accel = this.maxSpeed = 0;
    this.age = 0;
    this.faction = 'enemy';
    this.reflected = false;
    this.amplified = false;
    this.weapon = null;
    this.tint = 0xffffff;
    this.outline = 0;
  }

  speed(): number {
    return Math.hypot(this.vx, this.vy);
  }
}

/** Everything needed to spawn a bullet of a given kind; used by weapons and bursts. */
export interface BulletSpec {
  radius: number;
  speed: number;
  power: number;
  windFactor: number;
  motion: Motion;
  amp?: number;
  freq?: number;
  accel?: number;
  maxSpeed?: number;
  tint: number;
}

export function applySpec(b: Bullet, spec: BulletSpec, angle: number, speed = spec.speed): void {
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.radius = spec.radius;
  b.power = spec.power;
  b.windFactor = spec.windFactor;
  b.motion = spec.motion;
  b.amp = spec.amp ?? 0;
  b.freq = spec.freq ?? 0;
  b.accel = spec.accel ?? 0;
  b.maxSpeed = spec.maxSpeed ?? 0;
  b.tint = spec.tint;
}

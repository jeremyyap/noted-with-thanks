import type { Bullet } from './bullet';

/** How quickly a bullet's drift catches up with the wind (fraction per tick). */
export const WIND_RESPONSE = 0.04;

export interface Vec {
  x: number;
  y: number;
}

/**
 * Advances one bullet by one tick: its motion pattern first, then wind.
 * Wind doesn't accelerate bullets forever: each bullet's drift eases toward
 * wind * windFactor, so heavy-drift bullets end up carried along at the wind's speed.
 */
export function stepBullet(b: Bullet, wind: Vec): void {
  b.age++;
  let mx = b.vx;
  let my = b.vy;
  switch (b.motion) {
    case 'sine': {
      const s = Math.hypot(b.vx, b.vy) || 1;
      const w = b.amp * Math.cos(b.age * b.freq + b.phase);
      // Wobble perpendicular to the direction of travel.
      mx += (-b.vy / s) * w;
      my += (b.vx / s) * w;
      break;
    }
    case 'accel': {
      const s = Math.hypot(b.vx, b.vy);
      if (s > 0 && s < b.maxSpeed) {
        const f = Math.min(b.maxSpeed, s + b.accel) / s;
        b.vx *= f;
        b.vy *= f;
      }
      mx = b.vx;
      my = b.vy;
      break;
    }
    case 'brake':
      b.vx *= 1 - b.accel;
      b.vy *= 1 - b.accel;
      mx = b.vx;
      my = b.vy;
      break;
    case 'boomerang':
      b.vy += b.accel;
      my = b.vy;
      break;
    case 'straight':
      break;
  }
  applyWind(b, wind);
  b.x += mx + b.dx;
  b.y += my + b.dy;
}

export function applyWind(b: Bullet, wind: Vec): void {
  b.dx += (wind.x * b.windFactor - b.dx) * WIND_RESPONSE;
  b.dy += (wind.y * b.windFactor - b.dy) * WIND_RESPONSE;
}

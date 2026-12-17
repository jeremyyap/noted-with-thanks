import { H, PLAYER, W } from './config';
import type { Input } from './core/input';

export interface Player {
  x: number;
  y: number;
  focus: boolean;
  lives: number;
  invuln: number;
  weapon: number;
  fireTimer: number;
  firing: boolean;
}

export function createPlayer(): Player {
  return {
    x: PLAYER.startX,
    y: PLAYER.startY,
    focus: false,
    lives: PLAYER.lives,
    invuln: 0,
    weapon: 0,
    fireTimer: 0,
    firing: false,
  };
}

export function movePlayer(p: Player, input: Input): void {
  p.focus = input.isDown('ShiftLeft', 'ShiftRight');
  const speed = p.focus ? PLAYER.focusSpeed : PLAYER.speed;
  let dx = 0;
  let dy = 0;
  if (input.isDown('ArrowLeft', 'KeyA')) dx -= 1;
  if (input.isDown('ArrowRight', 'KeyD')) dx += 1;
  if (input.isDown('ArrowUp', 'KeyW')) dy -= 1;
  if (input.isDown('ArrowDown', 'KeyS')) dy += 1;
  if (dx && dy) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }
  p.x = clamp(p.x + dx * speed, PLAYER.margin, W - PLAYER.margin);
  p.y = clamp(p.y + dy * speed, PLAYER.margin, H - PLAYER.margin);
  if (p.invuln > 0) p.invuln--;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

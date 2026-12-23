import { H, PLAYER, W } from './config';
import type { Input } from './core/input';

export interface Player {
  x: number;
  y: number;
  focus: boolean;
  lives: number;
  bombs: number;
  invuln: number;
  weapon: number;
  fireTimer: number;
  /** Shots fired so far. */
  fired: number;
  firing: boolean;
}

export function createPlayer(): Player {
  return {
    x: PLAYER.startX,
    y: PLAYER.startY,
    focus: false,
    lives: PLAYER.lives,
    bombs: PLAYER.bombs,
    invuln: 0,
    weapon: 0,
    fireTimer: 0,
    fired: 0,
    firing: false,
  };
}

/** Takes a life, which refills the bombs and makes you briefly invulnerable. Returns false if there was none left to take. */
export function loseLife(p: Player): boolean {
  p.invuln = PLAYER.invulnTicks;
  if (p.lives <= 0) return false;
  p.lives--;
  p.bombs = PLAYER.bombs;
  return true;
}

/** Spends a bomb, which also makes you briefly invulnerable. Returns false if there are none left. */
export function spendBomb(p: Player): boolean {
  if (p.bombs <= 0) return false;
  p.bombs--;
  p.invuln = Math.max(p.invuln, PLAYER.bombInvulnTicks);
  return true;
}

/**
 * A finger drag this tick, in playfield units. There is no focus on touch screens: a
 * finger already moves the ship as finely as you like.
 */
export interface Drag {
  x: number;
  y: number;
}

export function movePlayer(p: Player, input: Input, drag?: Drag): void {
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
  // A drag moves the ship as far as the finger went.
  p.x = clamp(p.x + dx * speed + (drag?.x ?? 0), PLAYER.margin, W - PLAYER.margin);
  p.y = clamp(p.y + dy * speed + (drag?.y ?? 0), PLAYER.margin, H - PLAYER.margin);
  if (p.invuln > 0) p.invuln--;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

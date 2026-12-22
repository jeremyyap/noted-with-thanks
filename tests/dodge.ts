import { BulletPool } from '../src/bullets/pool';
import { stepEmitter } from '../src/bullets/emitter';
import { Bullet } from '../src/bullets/bullet';
import { bounceEdges, steerToward, stepBullet } from '../src/bullets/motion';
import { H, PLAYER, W } from '../src/config';
import { Rng } from '../src/core/rng';
import type { Enemy } from '../src/enemies/enemy';
import type { Arena } from '../src/stage/arena';

/** How far ahead the bot looks, and how often it thinks again (ticks). */
const AHEAD = 66;
const THINK = 6;
/** How far away a safe place may be, and when the player can be there by. */
const REACH = 100;
const ARRIVE = Math.ceil(REACH / PLAYER.speed);
const STILL = { x: 0, y: 0 };

export interface DodgeResult {
  /** Times the bot was hit. */
  hits: number;
  /**
   * The least room there was, over the run: of the places within reach of the bot, the
   * share that would stay untouched for the next second or so.
   */
  room: number;
  /** Most of the time (all but the worst 5%), there was at least this much room. */
  usualRoom: number;
  enemies: Enemy[];
}

/**
 * Plays a wave against a bot that never shoots, only dodges, for `seconds`: the worst
 * case, since no enemy is ever destroyed. Counts only the enemies' own bullets.
 */
export function dodge(spawn: (a: Arena) => void, seed: number, seconds: number): DodgeResult {
  const pool = new BulletPool(3000);
  const enemies: Enemy[] = [];
  const player = { x: W / 2, y: PLAYER.startY };
  const a = { pool, rng: new Rng(seed), wind: STILL, player, spawn: (e: Enemy) => (enemies.push(e), e) } as unknown as Arena;
  spawn(a);
  const rooms: number[] = [];
  const ghost = new Bullet(-1);
  let move = { x: 0, y: 0 };
  let hits = 0;
  let safeFor = 0;

  for (let t = 0; t < seconds * 60; t++) {
    for (const e of enemies) {
      e.t++;
      e.move(e);
      e.script?.step();
    }
    if (t % THINK === 0) {
      // Where every bullet will be: x, y and reach, for each tick ahead.
      const paths: Float32Array[] = [];
      for (let i = 0; i < pool.count; i++) {
        const b = pool.active[i];
        if (Math.abs(b.x - player.x) > 420 || Math.abs(b.y - player.y) > 420) continue;
        const trails = [ghost.trailX, ghost.trailY];
        Object.assign(ghost, b, { trailX: trails[0], trailY: trails[1] });
        const path = new Float32Array(AHEAD * 2 + 1);
        path[AHEAD * 2] = (b.radius + PLAYER.hitbox + 1.5) ** 2;
        for (let k = 0; k < AHEAD; k++) {
          if (ghost.homeTicks > 0) steerToward(ghost, player.x + ghost.homeDX, player.y);
          stepBullet(ghost, STILL);
          bounceEdges(ghost, W, H);
          path[k * 2] = ghost.x;
          path[k * 2 + 1] = ghost.y;
        }
        paths.push(path);
      }
      const hitAt = (x: number, y: number, k: number) =>
        paths.some((p) => (p[k * 2] - x) ** 2 + (p[k * 2 + 1] - y) ** 2 < p[AHEAD * 2]);
      const inside = (x: number, y: number) =>
        x >= PLAYER.margin && x <= W - PLAYER.margin && y >= PLAYER.margin && y <= H - PLAYER.margin;

      // Room: places within reach that stay clear from when the player could be there.
      let places = 0;
      let clear = 0;
      for (let dx = -REACH; dx <= REACH; dx += 20) {
        for (let dy = -REACH; dy <= REACH; dy += 20) {
          const x = player.x + dx;
          const y = player.y + dy;
          if (dx * dx + dy * dy > REACH * REACH || !inside(x, y)) continue;
          places++;
          let ok = true;
          for (let k = ARRIVE; ok && k < AHEAD; k += 2) ok = !hitAt(x, y, k);
          if (ok) clear++;
        }
      }
      rooms.push(clear / places);

      // The bot: go one way for a while, then stop; take the plan that stays safe longest.
      let best = -Infinity;
      for (let d = 0; d <= 8; d++) {
        for (const [speed, go] of d === 8 ? [[0, 0]] : [[PLAYER.speed, 8], [PLAYER.speed, 20], [PLAYER.focusSpeed, 16]]) {
          const vx = d === 8 ? 0 : Math.cos((d * Math.PI) / 4) * speed;
          const vy = d === 8 ? 0 : Math.sin((d * Math.PI) / 4) * speed;
          let { x, y } = player;
          let k = 0;
          for (; k < AHEAD; k++) {
            if (k < go) {
              x += vx;
              y += vy;
            }
            if (!inside(x, y) || hitAt(x, y, k)) break;
          }
          // All else equal, stay near the middle of the lower half, and move little.
          const score = k * 10 - Math.hypot(x - W / 2, y - H * 0.75) * 0.1 - go * 0.05;
          if (score > best) {
            best = score;
            move = { x: vx, y: vy };
          }
        }
      }
    }
    player.x = Math.max(PLAYER.margin, Math.min(W - PLAYER.margin, player.x + move.x));
    player.y = Math.max(PLAYER.margin, Math.min(H - PLAYER.margin, player.y + move.y));
    if (safeFor > 0) safeFor--;
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      if (b.homeTicks > 0) steerToward(b, player.x + b.homeDX, player.y);
      stepBullet(b, STILL);
      bounceEdges(b, W, H);
      const m = 40 + b.radius;
      if (b.x < -m || b.x > W + m || b.y < -m || b.y > H + m || (b.emit && stepEmitter(b, pool, player))) {
        pool.release(b);
        continue;
      }
      if (safeFor === 0 && (b.x - player.x) ** 2 + (b.y - player.y) ** 2 < (b.radius + PLAYER.hitbox) ** 2) {
        hits++;
        // As in the game: every bullet is cleared, and two seconds without another hit.
        pool.clear();
        safeFor = PLAYER.invulnTicks;
        break;
      }
    }
  }
  rooms.sort((x, y) => x - y);
  return { hits, room: rooms[0], usualRoom: rooms[Math.floor(rooms.length * 0.05)], enemies };
}

import { Application, Container, Graphics } from 'pixi.js';
import { stepBullet } from './bullets/motion';
import { BulletPool } from './bullets/pool';
import { H, PLAYER, W } from './config';
import { Input } from './core/input';
import { FixedLoop } from './core/loop';
import { Rng } from './core/rng';
import { DebugOverlay } from './debug';
import { createPlayer, movePlayer, type Player } from './player';
import { BulletView } from './render/bulletView';
import { Hud } from './render/hud';
import { drawHitbox, drawPlayerShip } from './render/shapes';
import { makeTextures } from './render/textures';
import { WindView } from './render/windView';
import { Wind } from './stage/wind';
import { WEAPONS } from './weapons/weapons';

const MAX_BULLETS = 6144;
const OFFSCREEN = 40;

export class Game {
  private input = new Input();
  private loop = new FixedLoop(() => this.tick());
  private pool = new BulletPool(MAX_BULLETS);
  private wind = new Wind();
  private player: Player = createPlayer();
  private debug = new DebugOverlay();
  private tickCount = 0;
  private score = 0;

  private playerShip = new Graphics();
  private playerHitbox = new Graphics();
  private bulletView: BulletView;
  private windView: WindView;
  private hud = new Hud(WEAPONS);

  constructor(private app: Application) {
    const tex = makeTextures(app.renderer);
    this.bulletView = new BulletView(this.pool, tex);
    this.windView = new WindView(tex, new Rng(99));
    drawPlayerShip(this.playerShip);
    drawHitbox(this.playerHitbox, PLAYER.hitbox);

    const world = new Container();
    world.addChild(this.windView.view, this.playerShip, this.bulletView.view, this.playerHitbox);
    app.stage.addChild(world, this.hud.view, this.debug.view);
  }

  frame(elapsedMs: number): void {
    this.loop.advance(elapsedMs);
    this.render();
  }

  private tick(): void {
    const input = this.input;
    input.beginTick();
    this.tickCount++;
    if (input.wasPressed('F3', 'Backquote')) this.debug.toggle();
    if (this.debug.enabled) this.debugKeys();

    this.wind.step();
    movePlayer(this.player, input);
    this.updateWeapon();
    this.updateBullets();
  }

  private updateWeapon(): void {
    const p = this.player;
    const input = this.input;
    for (let i = 0; i < WEAPONS.length; i++) if (input.wasPressed(`Digit${i + 1}`)) p.weapon = i;
    if (input.wasPressed('KeyQ')) p.weapon = (p.weapon + WEAPONS.length - 1) % WEAPONS.length;
    if (input.wasPressed('KeyE')) p.weapon = (p.weapon + 1) % WEAPONS.length;

    if (p.fireTimer > 0) p.fireTimer--;
    p.firing = input.isDown('KeyZ', 'KeyJ', 'Space');
    if (p.firing && p.fireTimer === 0) {
      const w = WEAPONS[p.weapon];
      w.fire({ x: p.x, y: p.y, focus: p.focus, pool: this.pool });
      p.fireTimer = w.fireInterval;
    }
  }

  private updateBullets(): void {
    const { pool, wind } = this;
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      stepBullet(b, wind);
      const m = OFFSCREEN + b.radius;
      if (b.x < -m || b.x > W + m || b.y < -m || b.y > H + m) pool.release(b);
    }
  }

  private debugKeys(): void {
    const input = this.input;
    if (input.wasPressed('BracketLeft')) this.wind.set(this.wind.x - 0.75);
    if (input.wasPressed('BracketRight')) this.wind.set(this.wind.x + 0.75);
    if (input.wasPressed('KeyB')) this.stress();
  }

  /** Spawns ~5000 slow enemy bullets in rings to test rendering throughput. */
  private stress(): void {
    for (let ring = 0; ring < 50; ring++) {
      for (let k = 0; k < 100; k++) {
        const b = this.pool.alloc();
        if (!b) return;
        const a = (k / 100) * Math.PI * 2 + ring * 0.05;
        const s = 0.6 + ring * 0.04;
        b.x = W / 2;
        b.y = H / 3;
        b.vx = Math.cos(a) * s;
        b.vy = Math.sin(a) * s;
        b.radius = 4;
        b.tint = 0xffe0d0;
        b.outline = 0xff4a2a;
        b.windFactor = 0.3;
      }
    }
  }

  private render(): void {
    const p = this.player;
    this.playerShip.position.set(p.x, p.y);
    this.playerHitbox.position.set(p.x, p.y);
    this.playerHitbox.visible = p.focus || this.debug.enabled;
    this.bulletView.sync(this.tickCount);
    this.windView.sync(this.wind);
    this.hud.sync({
      score: this.score,
      lives: p.lives,
      weapon: p.weapon,
      windX: Math.round(this.wind.x * 20) / 20,
      windY: Math.round(this.wind.y * 20) / 20,
      banner: '',
    });
    this.debug.update({
      fps: this.app.ticker.FPS,
      tickMs: this.loop.lastTickMs,
      lines: [
        `bullets ${this.pool.count}  reflected ${this.pool.reflectedCount}`,
        `wind ${this.wind.x.toFixed(2)}`,
        `[ ] wind  B stress`,
      ],
    });
  }
}

import { Application, Container, Graphics } from 'pixi.js';
import { PLAYER } from './config';
import { Input } from './core/input';
import { FixedLoop } from './core/loop';
import { DebugOverlay } from './debug';
import { createPlayer, movePlayer, type Player } from './player';
import { drawHitbox, drawPlayerShip } from './render/shapes';

export class Game {
  private input = new Input();
  private loop = new FixedLoop(() => this.tick());
  private player: Player = createPlayer();
  private debug = new DebugOverlay();
  private tickCount = 0;

  private playerShip = new Graphics();
  private playerHitbox = new Graphics();

  constructor(private app: Application) {
    const world = new Container();
    drawPlayerShip(this.playerShip);
    drawHitbox(this.playerHitbox, PLAYER.hitbox);
    world.addChild(this.playerShip, this.playerHitbox);
    app.stage.addChild(world, this.debug.view);
  }

  frame(elapsedMs: number): void {
    this.loop.advance(elapsedMs);
    this.render();
  }

  private tick(): void {
    this.input.beginTick();
    this.tickCount++;
    if (this.input.wasPressed('F3', 'Backquote')) this.debug.toggle();
    movePlayer(this.player, this.input);
  }

  private render(): void {
    const p = this.player;
    this.playerShip.position.set(p.x, p.y);
    this.playerHitbox.position.set(p.x, p.y);
    this.playerHitbox.visible = p.focus;
    this.debug.update({
      fps: this.app.ticker.FPS,
      tickMs: this.loop.lastTickMs,
      lines: [`tick ${this.tickCount}`, `player ${p.x.toFixed(0)},${p.y.toFixed(0)}`],
    });
  }
}

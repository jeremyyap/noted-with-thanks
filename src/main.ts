import { Application } from 'pixi.js';
import { H, W } from './config';
import { Game } from './game';

async function boot(): Promise<void> {
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    background: '#0a0c18',
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  });
  document.body.appendChild(app.canvas);

  const game = new Game(app);

  // Fit the fixed-size playfield to the window, keeping its aspect ratio.
  const fit = () => {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    app.renderer.resize(Math.floor(W * s), Math.floor(H * s));
    app.stage.scale.set(s);
  };
  window.addEventListener('resize', fit);
  fit();

  app.ticker.add((t) => game.frame(t.deltaMS));
  // Expose for debugging in the console.
  (window as unknown as { game: Game }).game = game;
}

void boot();

import { Application } from 'pixi.js';
import { H, W } from './config';
import { Game } from './game';
import { MailClient } from './ui/mail';
import './ui/desktop.css';

/** Ticks the taskbar clock: Singapore time and date. */
function startClock(el: HTMLElement): void {
  const tick = () => {
    const d = new Date();
    const time = d.toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' });
    const date = d.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' });
    el.textContent = `${time}\n${date}`;
    el.style.whiteSpace = 'pre';
  };
  tick();
  setInterval(tick, 10_000);
}

async function boot(): Promise<void> {
  const host = document.getElementById('game-host')!;
  const gameWindow = document.getElementById('game-window')!;
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    background: '#0a0c18',
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  });
  host.appendChild(app.canvas);

  const mail = new MailClient(
    document.getElementById('mail-threads')!,
    document.getElementById('mail-read')!,
    document.getElementById('unread-count')!,
  );
  const game = new Game(app, (e) => mail.onGameEvent(e));

  // Fit the fixed-size playfield to the game window's height, keeping its aspect
  // ratio; the window is exactly as wide as the playfield.
  const fit = () => {
    const titlebar = gameWindow.querySelector('.titlebar')!.getBoundingClientRect().height;
    const room = gameWindow.parentElement!.getBoundingClientRect();
    const availH = room.height - 28 - titlebar - 2;
    const availW = window.innerWidth <= 900 ? room.width - 28 : room.width * 0.5;
    const s = Math.max(0.3, Math.min(availH / H, availW / W));
    const w = Math.floor(W * s);
    const h = Math.floor(H * s);
    app.renderer.resize(w, h);
    app.stage.scale.set(s);
    host.style.width = `${w}px`;
    host.style.height = `${h}px`;
  };
  window.addEventListener('resize', fit);
  fit();

  startClock(document.getElementById('clock')!);
  app.ticker.add((t) => game.frame(t.deltaMS));
  // Expose for debugging in the console.
  (window as unknown as { game: Game }).game = game;
}

void boot();

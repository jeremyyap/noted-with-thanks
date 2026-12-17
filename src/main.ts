import { Application } from 'pixi.js';
import { H, W } from './config';
import { Game } from './game';
import { draftSubject, recipientOf, SUBJECT } from './run/run';
import { MailClient, type GameEvent } from './ui/mail';
import { ChoiceDialog } from './ui/choice';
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
  const titleEl = document.getElementById('game-title')!;
  const taskEl = document.getElementById('game-task')!;
  const toEl = document.getElementById('draft-to')!;
  const subjectEl = document.getElementById('draft-subject')!;
  /** The game window reads like an email being drafted: its title, To and Subject. */
  const setWindow = (title: string, to: string, subject: string) => {
    titleEl.textContent = title;
    taskEl.textContent = title;
    toEl.textContent = to;
    subjectEl.textContent = subject;
    document.title = `${title} · Noted with Thanks`;
  };
  setWindow('Noted with Thanks', '—', '—');

  const onEvent = (e: GameEvent) => {
    mail.onGameEvent(e);
    switch (e.type) {
      case 'run':
        setWindow(`${SUBJECT} – Draft`, '—', SUBJECT);
        break;
      case 'level':
        setWindow(`${draftSubject(e.at)} – Draft`, recipientOf(e.id), draftSubject(e.at));
        break;
      case 'sent':
        setWindow(`${draftSubject(e.at)} – Sent`, recipientOf(e.id), draftSubject(e.at));
        break;
      case 'pick':
        choice.show(e.cards, e.first ? 'CHOOSE YOUR WEAPON' : 'CHOOSE ONE', e.next);
        break;
      case 'picked':
        choice.hide();
        break;
      case 'gameover':
        setWindow('Draft discarded', toEl.textContent ?? '—', subjectEl.textContent ?? '—');
        break;
      case 'clear':
        setWindow('Approved · Noted with Thanks', '—', '—');
        break;
    }
  };
  const game = new Game(app, onEvent);
  const choice = new ChoiceDialog(
    document.getElementById('desktop')!,
    [gameWindow, document.getElementById('mail-window')!],
    document.getElementById('taskbar')!,
    (i) => game.choose(i),
  );

  // Fit the fixed-size playfield to the game window's height, keeping its aspect
  // ratio; the window is exactly as wide as the playfield.
  const fit = () => {
    // Everything in the window but the playfield: title bar, To and Subject.
    const chrome = gameWindow.getBoundingClientRect().height - host.getBoundingClientRect().height;
    const room = gameWindow.parentElement!.getBoundingClientRect();
    const availH = room.height - 28 - chrome;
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

import { Application } from 'pixi.js';
import { H, W } from './config';
import { Game } from './game';
import { DEMO, recipientOf } from './run/run';
import { ITEM, replySubject } from './run/story';
import { MailClient, type GameEvent } from './ui/mail';
import { ChoiceDialog } from './ui/choice';
import { drawDesktopIcons } from './ui/desktopIcons';
import { NameDialog } from './ui/nameDialog';
import { hasPlayerName, playerName } from './ui/playerName';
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
    // The game's name once: some window titles already end with it.
    document.title = title.endsWith('Noted with Thanks') ? title : `${title} · Noted with Thanks`;
  };
  setWindow('Noted with Thanks', '—', '—');
  /** The subject of the run's emails, once a run has started. */
  let subject = '';
  /** The cards on offer, until the request form opens. */
  let pick: Extract<GameEvent, { type: 'pick' }> | null = null;
  const mailWindow = document.getElementById('mail-window')!;

  const onEvent = (e: GameEvent) => {
    mail.onGameEvent(e);
    switch (e.type) {
      case 'run':
        subject = replySubject(e.item);
        setWindow(`${ITEM[e.item].subject} – Inbox`, '—', '—');
        break;
      case 'level':
        setWindow(`${subject} – Draft`, recipientOf(e.id), subject);
        break;
      case 'sent':
        setWindow(`${subject} – Sent`, recipientOf(e.id), subject);
        break;
      case 'pick':
        // Let the email be read first: the form opens on Reply. With the mail window
        // hidden (narrow screens) there is nothing to read, so it opens at once.
        pick = e;
        if (mailWindow.offsetParent === null) game.openForm();
        else mail.showReply(`or press Z · then ${e.first ? 'choose your weapon' : 'choose 1 of 3 on the request form'}`, () => game.openForm());
        break;
      case 'form':
        mail.hideReply();
        if (pick) choice.show(pick.cards, pick.first ? 'CHOOSE YOUR WEAPON' : 'CHOOSE ONE', pick.next);
        break;
      case 'picked':
        choice.hide();
        break;
      case 'gameover':
        // The intern gives up and sends "Noted with thanks." instead.
        if (e.id) setWindow(`${subject} – Sent`, recipientOf(e.id), subject);
        break;
      case 'clear':
        setWindow(DEMO ? 'End of demo · Noted with Thanks' : 'Approved · Noted with Thanks', '—', '—');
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

  drawDesktopIcons(document.getElementById('desktop-icons')!);

  // Your name, for the emails: asked on a first visit, changed from the taskbar.
  const trayUser = document.getElementById('tray-user')!;
  trayUser.textContent = playerName();
  const nameDialog = new NameDialog(document.getElementById('desktop')!, (name) => (trayUser.textContent = name));
  trayUser.addEventListener('click', () => nameDialog.show());
  if (!hasPlayerName()) nameDialog.show();
  startClock(document.getElementById('clock')!);
  app.ticker.add((t) => game.frame(t.deltaMS));
  // Expose for debugging in the console.
  (window as unknown as { game: Game }).game = game;
}

void boot();

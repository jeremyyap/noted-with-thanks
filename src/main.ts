import { Application } from 'pixi.js';
import { H, W } from './config';
import { Game } from './game';
import { Touch } from './core/touch';
import { TouchControls } from './ui/touchControls';

/** Height of the touch control strip under the playfield (CSS px). */
const TOUCH_STRIP = 116;
import { drillName } from './stage/drills';
import { DEMO, recipientOf } from './run/run';
import { MANAGER } from './run/story';
import { MailClient, type GameEvent } from './ui/mail';
import { ChoiceDialog } from './ui/choice';
import { MailPopup } from './ui/mailPopup';
import { drawDesktopIcons } from './ui/desktopIcons';
import { ExitButton, MainMenu } from './ui/menu';
import { NameDialog } from './ui/nameDialog';
import { hasPlayerName, playerName } from './ui/playerName';
import '@fontsource/chakra-petch/latin-600.css';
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
  // Text on the canvas is drawn once, so its font has to be there first. Without it the game uses the system font.
  await document.fonts.load("600 16px 'Chakra Petch'").catch(() => {});
  const host = document.getElementById('game-host')!;
  const gameWindow = document.getElementById('game-window')!;
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    background: '#04060f',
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

  const popup = new MailPopup(document.getElementById('desktop')!);
  /** How many of the chain's emails a pop-up has shown (narrow screens). */
  let shown = 0;
  /** Pops up the emails since the last pop-up, if the mail window is hidden. */
  const popNew = (label: string, onClick: () => void): boolean => {
    if (mailWindow.offsetParent !== null) return false;
    const { subject: s, mails } = mail.since(shown);
    shown = mail.chainLength;
    if (!mails.length) return false;
    popup.show(s, mails, label, onClick);
    return true;
  };
  // Touch screens get a control strip under the playfield: weapon buttons to hold
  // (fire), and room to drag (move). Built once the game exists, below.
  const touchScreen = matchMedia('(pointer: coarse)').matches;
  let controls: TouchControls | null = null;
  // A pause button, shown on touch screens (CSS), over the playfield's top edge.
  const pause = document.createElement('button');
  pause.className = 'pause-button';
  pause.type = 'button';
  pause.setAttribute('aria-label', 'Pause');
  pause.textContent = 'II';
  pause.hidden = true;
  host.appendChild(pause);
  pause.addEventListener('click', () => game.togglePause());

  const onEvent = (e: GameEvent) => {
    mail.onGameEvent(e);
    // The way back to the menu: while paused, and at the end.
    if (e.type === 'pause' ? e.on : e.type === 'gameover' || e.type === 'clear') {
      if (!game.preview) exit.show(e.type === 'pause', game.practising ? 'Practice list' : 'Main menu');
    } else if (e.type === 'pause' || e.type === 'run' || e.type === 'practice' || e.type === 'menu') exit.hide();
    // The pause button only during a level: shown when one starts, hidden when it ends.
    if (e.type === 'level' || e.type === 'practice') {
      pause.hidden = false;
      controls?.setWeapons(game.loadout(), game.weaponLevels());
      controls?.setLit(game.litWeapons());
      controls?.setBombs(game.player.bombs);
    } else if (e.type === 'lit') {
      controls?.setLit(game.litWeapons());
    } else if (e.type === 'bombs') {
      controls?.setBombs(game.player.bombs);
    } else if (e.type === 'sent' || e.type === 'gameover' || e.type === 'clear' || e.type === 'run' || e.type === 'menu') {
      pause.hidden = true;
      controls?.setWeapons([]);
      controls?.setBombs(null);
    }
    switch (e.type) {
      case 'menu':
        popup.hide();
        setWindow('Noted with Thanks', '—', '—');
        menu.show(e.practice ? 'practice' : 'main');
        break;
      case 'practice':
        setWindow(`Practice: ${drillName(e.drill)}`, '—', '—');
        break;
      case 'run':
        popup.hide();
        shown = 0;
        // The mail client has read the event first, so it knows the run's emails.
        subject = mail.runSubject;
        setWindow(`${subject} – Inbox`, '—', '—');
        break;
      case 'level':
        subject = mail.draftSubject;
        setWindow(`${subject} – Draft`, recipientOf(e.id), subject);
        break;
      case 'sent':
        setWindow(`${subject} – Sent`, recipientOf(e.id), subject);
        break;
      case 'pick': {
        // Let the email be read first: the form opens on Reply. With the mail window
        // hidden (narrow screens), the email pops up over the game instead.
        pick = e;
        if (mailWindow.offsetParent === null) {
          if (!popNew('Reply', () => game.openForm())) game.openForm();
        } else mail.showReply(`or press Z · then ${e.first ? 'choose your weapon' : 'choose 1 of 3 on the request form'}`, () => game.openForm());
        break;
      }
      case 'form':
        mail.hideReply();
        popup.hide();
        if (pick) choice.show(pick.cards, pick.first ? 'CHOOSE YOUR WEAPON' : 'CHOOSE ONE', pick.next);
        break;
      case 'picked':
        choice.hide();
        break;
      case 'gameover':
        // The intern resigns to their manager, who replies "Noted with thanks."
        if (e.id) setWindow(`${subject} – Sent`, MANAGER.name, subject);
        popNew('Close', () => {});
        break;
      case 'clear': {
        setWindow(DEMO ? 'End of demo · Noted with Thanks' : 'Approved · Noted with Thanks', '—', '—');
        // The last emails (yours, then your manager's) pop up on narrow screens too.
        popNew('Close', () => {});
        break;
      }
    }
  };
  const game = new Game(app, onEvent);
  const menu = new MainMenu(host, touchScreen, (setup) => game.begin(setup));
  const exit = new ExitButton(host, touchScreen, () => game.midRun, () => game.quit());
  // Touch: drag to move (core/touch.ts); hold a weapon button to fire it; tap the bomb button to bomb.
  game.touch = new Touch(host, () => host.querySelector('canvas') ?? host, W);
  if (touchScreen) {
    controls = new TouchControls(
      host,
      (w) => (game.touchFire = w),
      () => (game.touchBomb = true),
    );
    host.classList.add('has-touch-controls');
    host.style.setProperty('--strip', `${TOUCH_STRIP}px`);
    game.useTouchControls();
    window.addEventListener('blur', () => controls?.release());
  }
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
    // The desktop's padding around the windows (smaller on phones, see desktop.css).
    const pad = 2 * parseFloat(getComputedStyle(gameWindow.parentElement!).paddingTop);
    // On touch screens, the control strip under the playfield.
    const strip = controls ? TOUCH_STRIP : 0;
    const availH = room.height - pad - chrome - strip;
    const availW = window.innerWidth <= 900 ? room.width - pad : room.width * 0.5;
    const s = Math.max(0.3, Math.min(availH / H, availW / W));
    const w = Math.floor(W * s);
    const h = Math.floor(H * s);
    app.renderer.resize(w, h);
    app.stage.scale.set(s);
    // Below 85% the game's text gets too small to read: draw it larger.
    game.setLargeText(s < 0.85);
    host.style.width = `${w}px`;
    host.style.height = `${h + strip}px`;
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
  if (!game.preview) menu.show();
  startClock(document.getElementById('clock')!);
  app.ticker.add((t) => game.frame(t.deltaMS));
  // Expose for debugging in the console.
  (window as unknown as { game: Game }).game = game;
}

void boot();

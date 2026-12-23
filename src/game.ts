import { Application, Container, Graphics } from 'pixi.js';
import { applySpec, type Bullet } from './bullets/bullet';
import { stepEmitter } from './bullets/emitter';
import { bounceEdges, distSqToBullet, growLance, pushTrail, steerToward, stepBullet, stepReturn, wrapSides, wrapTop } from './bullets/motion';
import { canHit } from './bullets/laser';
import { lookOf, PLAYER_SHOT, SHOTS, sizeOf, spawnImpact, tickEdgeBurst, tickFuse } from './bullets/shots';
import { BulletPool } from './bullets/pool';
import { ENEMY_PACE, H, PLAYER, W } from './config';
import { Input } from './core/input';
import { FixedLoop } from './core/loop';
import { Rng } from './core/rng';
import { rngFor } from './core/seed';
import { Script } from './core/script';
import { DebugOverlay } from './debug';
import { advancePhase, SYNERGY_DAMAGE, SYNERGY_RANGE, retreat, totalShield, touches, updateTethers, type Enemy } from './enemies/enemy';
import { ENEMY_COLOR } from './enemies/patterns';
import { createPlayer, loseLife, movePlayer, spendBomb, type Player } from './player';
import type { Touch } from './core/touch';
import { Sfx } from './audio/sfx';
import { Bloom } from './render/bloom';
import { BossMarker } from './render/bossMarker';
import { BottomGlow } from './render/bottomGlow';
import { BulletView } from './render/bulletView';
import { Effects } from './render/effects';
import { EnemyView } from './render/enemyView';
import type { Pull } from './render/gridField';
import { GridView } from './render/gridView';
import { LanceView } from './render/lanceView';
import { ShotLookView } from './render/shotLookView';
import { BOMB_COLOR, HEART, Hud } from './render/hud';
import { drawHitbox, drawPlayerShip, neon } from './render/shapes';
import { makeTextures } from './render/textures';
import { Trails } from './render/trails';
import {
  ALIGNMENT_RANGE,
  beamHit,
  copyEcho,
  finalBurst,
  hitShield,
  reflectSpeed,
  SHIELDS,
  tickShield,
  type HitResult,
  type Shield,
  type ShieldCtx,
} from './shields/shields';
import type { Arena } from './stage/arena';
import { demoFromUrl, emitterDemo, practice, practiceShieldFromUrl } from './stage/practice';
import { bossGallery, bossGalleryFromUrl } from './stage/bosses';
import { waveGallery, waveGalleryFromUrl } from './stage/waveGallery';
import { Sandbox, sandboxFromUrl } from './stage/sandbox';
import { trialEchoScale, trialFromUrl, trialLabel } from './stage/trial';
import { MAX_DRAFTS, savedDrafts, sendDrafts } from './weapons/drafts';
import { SEND_COOLDOWN, WEAPONS, type WeaponId } from './weapons/weapons';
import {
  applyCard,
  cardView,
  damageScale,
  echoFreeChance,
  echoSpeedScale,
  filteredChance,
  hitBonus,
  levelName,
  MAX_LEVEL,
  newRun,
  offerCards,
  shotSize,
  startingOffer,
  STILL_AFTER,
  weaponName,
  DEMO,
  levelFromUrl,
  multitasks,
  cardsFromUrl,
  levelsToPlay,
  skipTo,
  type Card,
  type Run,
} from './run/run';
import { Juggle } from './run/juggle';
import { pickTip, type Tip } from './run/tips';
import { dailyDate, dailyMode, dailyRecord, dailySeed, dateLabel, recordDaily, type DailyRecord } from './run/daily';
import { MODES, type ModeId } from './run/modes';
import { runSeed, secretOf } from './run/secrets';
import { chosenSkin, SKINS, unlockSkin } from './run/skins';
import { drillScript, type Drill, type DrillShield } from './stage/drills';
import { levelScript } from './stage/levels';
import { pausedControls } from './ui/controls';
import type { GameEvent } from './ui/mail';


const MAX_BULLETS = 3200;
const OFFSCREEN = 40;
/** Extra room a returning bullet gets off screen before it is dropped. */
const RETURN_OFFSCREEN = 600;
const SEED = 1234;
/** Ticks the ship blinks after a hit in god mode, before the next one counts. */
const GOD_HIT_TICKS = 30;
/** Set once a player has chosen their first weapon in a run, so later runs offer random weapons. */
const PLAYED_KEY = 'noted-with-thanks.played';

/** Whether this browser has played a run before. Storage may be unavailable (private mode): then always false. */
function hasPlayed(): boolean {
  try {
    return localStorage.getItem(PLAYED_KEY) === '1';
  } catch {
    return false;
  }
}

function markPlayed(): void {
  try {
    localStorage.setItem(PLAYED_KEY, '1');
  } catch {
    // Not stored: the next run offers the beginner weapons again.
  }
}

/** For what should differ every time. */
const randomRng = () => new Rng((Math.random() * 2 ** 32) >>> 0);

function isPreview(search: string): boolean {
  return sandboxFromUrl(search) || demoFromUrl(search) || !!(practiceShieldFromUrl(search) || waveGalleryFromUrl(search) || bossGalleryFromUrl(search));
}

/** Index into WEAPONS of a weapon id. */
function weaponIndex(id: WeaponId): number {
  return WEAPONS.findIndex((w) => w.id === id);
}

/** Ticks a Blitz shield's final burst gets to play out before a section may end: its rings, and time to dodge them. */
const FINAL_BURST = 100;

/** What the main menu can start. */
export type Setup =
  /** A run; with an empty seed, a new random one each time. */
  | { kind: 'run'; mode: ModeId; seed: string }
  | { kind: 'daily' }
  /** One pattern over and over, with up to three weapons and nothing to lose. */
  | { kind: 'practice'; drill: Drill; shield: DrillShield; weapons: WeaponId[] };

type State = 'title' | 'pick' | 'mail' | 'playing' | 'paused' | 'gameover' | 'clear';

/** After a level: ticks until the reply arrives, and until the choice appears. */
const REPLY_AT = 80;
const PICK_AT = 150;

export class Game implements Arena {
  private input = new Input();
  /** Touch on the playfield, if the page set it up (see main.ts). */
  touch: Touch | null = null;
  /** The weapon whose touch button is held (fires it), or null. */
  touchFire: number | null = null;
  /** Set when the touch bomb button is pressed; read and reset by the next tick. */
  touchBomb = false;
  private loop = new FixedLoop(() => this.tick());
  rng = new Rng(SEED);
  readonly pool = new BulletPool(MAX_BULLETS);
  player: Player = createPlayer();
  private enemies: Enemy[] = [];
  /** Final bursts of emptied Blitz shields, firing their rings where the enemy was; each is kept for FINAL_BURST ticks. */
  private finalBursts: { shield: Shield; x: number; y: number; t: number }[] = [];
  private stage: Script | null = null;
  /** Speeds being tried out, if the page's address asks for any. */
  private trial = trialFromUrl(window.location.search);
  private shieldCtx: ShieldCtx = {
    pool: this.pool,
    rng: this.rng,
    target: this.player,
    echoScale: trialEchoScale(this.trial),
    echoes: [],
  };
  private state: State = 'title';
  /** What was last started from the menu; Z on the game over screen starts it again. */
  private setup: Setup = { kind: 'run', mode: 'office', seed: '' };
  /** The page's address asks for a preview (sandbox, waves, a boss...): it starts from a plain title screen, not the menu. */
  readonly preview = isPreview(window.location.search);
  /** The seed of the run in progress. */
  private seed = '';
  /** The day of the daily challenge being played, or null. */
  private day: string | null = null;
  /** The day's record, once this try is in it. */
  private record: DailyRecord | null = null;
  /** Card offers so far in the run: each draws from its own stream of the seed. */
  private offers = 0;
  /** A debug key or a trial changed this run, so its score doesn't count. */
  private tampered = false;
  private debug = new DebugOverlay();
  private god = false;
  /** Hits god mode has let you off since it was turned on. */
  private godHits = 0;
  private tickCount = 0;
  private score = 0;
  /** The tip on the game over screen; kept afterwards so the next one differs. */
  private tip: Tip | null = null;
  private captionText = '';
  private captionTicks = 0;
  /** Set when the page is opened with ?sandbox. */
  private sandbox: Sandbox | null = sandboxFromUrl(window.location.search) ? new Sandbox() : null;
  /** Ticks until the clear screen shows, once the stage script reports it is done. */
  private clearIn = -1;
  /** The run in progress (the normal game); null in the sandbox, practice and demos. */
  private run: Run | null = null;
  /** Ticks since the ship last moved. */
  private stillFor = 0;
  /** What you switched to and when, for Multitasking. */
  private juggle = new Juggle();
  /** The weapons last reported as lit (see litWeapons). */
  private lit = '';
  /** While state is 'pick': whether the request form is open (it waits until you press Reply). */
  private formOpen = false;
  /** The cards on offer while state is 'pick'. */
  private cards: Card[] = [];
  /** Ticks since the level's email was sent (state 'mail'). */
  private mailTicks = 0;
  /** Emails sent so far in this level (one per section). */
  private part = 0;
  /** True while waiting on a section's email mid-level: the choice resumes the level. */
  private midLevel = false;
  /** The section's whole shield, as the level declared it (0: not declared, use what has spawned). */
  private sectionShield = 0;
  /** Total shield (all phases) of the enemies spawned in this section so far. */
  private spawnedShield = 0;
  /** While building a wave ahead of time: where spawn() puts enemies instead of the screen. */
  private building: Enemy[] | null = null;
  /** How much of the section's shield is gone, 0–1; it never goes back (your email types out with it). */
  private progress = 0;

  private playerShip = new Graphics();
  private playerHitbox = new Graphics();
  /** The player's laser beam, while firing it. */
  private beamView = new Graphics();
  /** Lines from each Synergy enemy to the enemies it protects. */
  private tetherView = new Graphics();
  private beamOn = false;
  /** Where the beam ends: the shield it hits, or past the top of the screen. */
  private beamTop = 0;
  private lanceView: LanceView;
  private shotLookView: ShotLookView;
  private bulletView: BulletView;
  private enemyView = new EnemyView();
  private hud = new Hud(WEAPONS);
  private fx = new Effects(new Rng(7));
  private grid: GridView;
  private bottomGlow = new BottomGlow();
  private bossMarker = new BossMarker();
  private trails: Trails;
  private bloom: Bloom;
  private sfx = new Sfx();

  constructor(
    private app: Application,
    /** Told about the run's progress (the mail client follows it). */
    private onEvent: (e: GameEvent) => void = () => {},
  ) {
    this.pool.enemyPace = this.trial?.bullets ?? ENEMY_PACE;
    const tex = makeTextures(app.renderer);
    this.bulletView = new BulletView(this.pool, tex);
    this.lanceView = new LanceView(this.pool);
    this.shotLookView = new ShotLookView(this.pool);
    this.grid = new GridView(tex);
    this.trails = new Trails(app.renderer, this.pool, tex);
    drawPlayerShip(this.playerShip);
    drawHitbox(this.playerHitbox, PLAYER.hitbox);

    // Everything that glows. Bullets don't go in: theirs is a fixed glow drawn under
    // them, so however much is on screen their shapes stay sharp.
    const glowing = new Container();
    glowing.addChild(this.tetherView, this.enemyView.view, this.fx.view, this.beamView, this.playerShip);
    this.bloom = new Bloom(app.renderer, glowing);
    const world = new Container();
    world.addChild(
      this.grid.view,
      this.bottomGlow.view,
      this.bossMarker.view,
      this.trails.view,
      this.bloom.view,
      glowing,
      this.bulletView.glowView,
      this.shotLookView.view,
      this.bulletView.view,
      this.lanceView.view,
      this.playerHitbox,
    );
    app.stage.addChild(world, this.hud.view, this.debug.view);
  }

  frame(elapsedMs: number): void {
    this.loop.advance(elapsedMs * (this.run?.secret?.speed ?? 1));
    this.render();
  }

  // ---------------------------------------------------------------- flow

  /** Starts what was chosen in the menu. */
  begin(setup: Setup): void {
    this.setup = setup;
    this.start();
  }

  /** Whether a run is under way that leaving would lose. */
  get midRun(): boolean {
    return this.state === 'paused' && !!this.run;
  }

  /** Leaves the paused or finished game for the main menu. */
  quit(): void {
    if (this.state !== 'paused' && this.state !== 'gameover' && this.state !== 'clear') return;
    if (this.state === 'paused') this.endDaily(false);
    this.clearField();
    this.run = null;
    this.stage = null;
    this.state = 'title';
    this.onEvent({ type: 'menu', practice: this.setup.kind === 'practice' });
  }

  /** Empties the screen. */
  private clearField(): void {
    this.pool.clear();
    this.finalBursts = [];
    this.enemies = [];
    this.captionTicks = 0;
    this.fx.clear();
    this.grid.reset();
    this.bottomGlow.reset();
    this.bossMarker.reset();
    this.trails.reset();
  }

  /** The random stream for one part of this run (see core/seed.ts). */
  private stream(...part: (string | number)[]): Rng {
    return rngFor(this.seed, ...part);
  }

  /** Puts this try's score in the day's record, if it is the daily challenge and was played fairly. */
  private endDaily(cleared: boolean): void {
    if (this.day && !this.tampered) this.record = recordDaily(this.day, this.score, cleared);
  }

  /** Draws everything in the skin chosen in the menu, or that the seed unlocks. */
  private dress(): void {
    const unlocks = !this.preview && this.setup.kind === 'run' && secretOf(this.setup.seed)?.skin;
    if (unlocks) unlockSkin(unlocks);
    // Straight from the seed, as nothing may be kept (private mode).
    const skin = SKINS[unlocks || chosenSkin()];
    this.enemyView.icon = skin.enemy;
    this.bulletView.bullet = this.shotLookView.bullet = skin.bullet;
    this.trails.setLong(!!skin.longTrails);
  }

  private start(): void {
    this.dress();
    this.rng = new Rng(SEED);
    // Pushback has randomness of its own, so your shots don't change what enemies do.
    this.shieldCtx.rng = new Rng(SEED + 1);
    this.clearField();
    this.player = createPlayer();
    this.shieldCtx.target = this.player;
    this.score = 0;
    this.godHits = 0;
    this.juggle = new Juggle();
    this.clearIn = -1;
    this.run = null;
    this.day = null;
    this.record = null;
    this.offers = 0;
    this.midLevel = false;
    // None of an earlier run's upgrades.
    this.applyRunStats();
    if (this.sandbox) {
      this.god = true;
      this.restartSandbox();
      this.state = 'playing';
      return;
    }
    const search = window.location.search;
    const practiceShield = practiceShieldFromUrl(search);
    const waves = waveGalleryFromUrl(search);
    const bosses = bossGalleryFromUrl(search);
    if (waves || bosses) {
      // Different ones on every load.
      this.rng = randomRng();
      this.shieldCtx.rng = randomRng();
    }
    const preview = demoFromUrl(search)
      ? emitterDemo(this)
      : practiceShield
        ? practice(this, practiceShield)
        : bosses
          ? bossGallery(this, bosses)
          : waves
            ? waveGallery(this, waves)
            : null;
    if (preview) {
      this.stage = new Script(preview);
      this.state = 'playing';
      return;
    }
    const setup = this.setup;
    if (setup.kind === 'practice') {
      this.rng = randomRng();
      this.shieldCtx.rng = randomRng();
      this.player.weapon = weaponIndex(setup.weapons[0]);
      this.stage = new Script(drillScript(this, setup.drill, setup.shield));
      this.state = 'playing';
      this.onEvent({ type: 'practice', drill: setup.drill });
      return;
    }
    // A run: its seed decides the route, item, waves, bosses and offers.
    this.day = setup.kind === 'daily' ? dailyDate() : null;
    this.seed = this.day ? dailySeed(this.day) : runSeed(setup.kind === 'run' ? setup.seed : '');
    this.shieldCtx.rng = this.stream('pushback');
    this.tampered = this.god || !!this.trial;
    // Choose your first weapon, then the intro level.
    const secret = setup.kind === 'run' ? secretOf(setup.seed) : null;
    this.run = newRun(this.stream('run'), this.day ? dailyMode(this.day) : setup.kind === 'run' ? setup.mode : 'office', secret);
    if (secret?.oneLife) this.player.lives = 1;
    this.stage = null;
    this.onEvent({ type: 'run', item: this.run.item, route: this.run.route });
    if (setup.kind === 'daily') {
      this.offer(startingOffer(this.stream('start')));
      return;
    }
    const level = levelFromUrl(search);
    if (level > 1) {
      skipTo(this.run, level, this.stream('skip'), cardsFromUrl(search));
      this.player.weapon = weaponIndex(this.run.weapons[0]);
      // One for each boss before it.
      if (secret?.oneLife) this.player.bombs += level - 1;
      else this.player.lives += level - 1;
      this.offerNext();
      return;
    }
    // A typed seed offers everyone the same weapons, even on their first run.
    this.offer(startingOffer(this.stream('start'), !setup.seed && !hasPlayed()));
  }

  /** Offers the run's next three cards. */
  private offerNext(): void {
    this.offer(offerCards(this.run!, this.stream('cards', this.offers++)));
  }

  /** Shows cards to choose from (as post-it notes on the page). */
  private offer(cards: Card[]): void {
    const run = this.run!;
    this.cards = cards;
    this.state = 'pick';
    this.formOpen = false;
    this.onEvent({
      type: 'pick',
      cards: cards.map((c) => cardView(run, c)),
      first: run.weapons.length === 0,
      next: levelName(run.route[run.at]),
    });
  }

  /** Reply (the mail client's button, or Z/Enter/Space): opens the request form with the cards on offer. */
  openForm(): void {
    if (this.state !== 'pick' || this.formOpen) return;
    this.formOpen = true;
    this.onEvent({ type: 'form' });
  }

  /** Takes card i on offer, then resumes the level (after a section) or starts the next one. Also called by the request form. */
  choose(i: number): void {
    const run = this.run;
    const card = this.cards[i];
    if (!run || !card || this.state !== 'pick' || !this.formOpen) return;
    this.onEvent({ type: 'picked' });
    const first = run.weapons.length === 0;
    applyCard(run, card);
    // Reorg may have taken the weapon in hand: its replacement takes over.
    const swap = card.kind === 'upgrade' ? card.swap : undefined;
    if (swap && this.player.weapon === weaponIndex(swap.from)) this.player.weapon = weaponIndex(swap.to);
    if (first && card.kind === 'weapon') {
      this.player.weapon = weaponIndex(card.weapon);
      markPlayed();
    }
    this.sfx.play('switch', this.tickCount);
    const news = () => swap && this.caption(`Reorg: ${weaponName(swap.from)} is now ${weaponName(swap.to)} Lv ${MAX_LEVEL}`);
    if (!this.midLevel) {
      this.beginLevel();
      news();
      return;
    }
    // Back to the level's next section, with the new card in effect.
    this.midLevel = false;
    news();
    this.applyRunStats();
    this.rng = this.stream('section', run.at, this.part);
    this.player.invuln = 60;
    this.state = 'playing';
    this.sectionShield = 0;
    this.spawnedShield = 0;
    this.progress = 0;
    this.onEvent({ type: 'level', id: run.route[run.at], at: run.at, part: this.part });
  }

  /** In a run: how much of the section's shield is drained, which types out your email. */
  private trackProgress(): void {
    const whole = this.sectionShield || this.spawnedShield;
    if (!this.run || whole <= 0) return;
    let left = 0;
    for (const e of this.enemies) {
      left += Math.max(0, e.shield.value);
      for (let i = e.phase + 1; i < e.phases.length; i++) left += e.phases[i].max;
    }
    const p = Math.min(1, (this.spawnedShield - left) / whole);
    if (p <= this.progress) return;
    this.progress = p;
    this.onEvent({ type: 'typing', progress: p });
  }

  /** Multiplies every echo's speed: the run's upgrades, and the trial if there is one. */
  private echoScale(): number {
    return echoSpeedScale(this.run) * trialEchoScale(this.trial);
  }

  /** What the run's upgrades do to pushback (nothing outside a run). */
  private applyRunStats(): void {
    const { run } = this;
    this.shieldCtx.echoScale = this.echoScale();
    this.shieldCtx.shotSize = shotSize(run);
    this.shieldCtx.filtered = filteredChance(run);
  }

  /** Starts the level at run.at with a clean screen; lives, score and loadout carry over. */
  private beginLevel(): void {
    const run = this.run!;
    this.pool.clear();
    this.finalBursts = [];
    this.enemies = [];
    this.fx.clear();
    this.clearIn = -1;
    this.captionTicks = 0;
    this.part = 0;
    this.midLevel = false;
    const p = this.player;
    p.x = PLAYER.startX;
    p.y = PLAYER.startY;
    p.invuln = 60;
    this.applyRunStats();
    this.rng = this.stream('section', run.at, 0);
    this.stage = new Script(levelScript(this, run));
    this.state = 'playing';
    this.sectionShield = 0;
    this.spawnedShield = 0;
    this.progress = 0;
    this.onEvent({ type: 'level', id: run.route[run.at], at: run.at, part: this.part });
  }

  /** Larger text for a playfield drawn small (phones, small windows). */
  setLargeText(on: boolean): void {
    this.hud.setLarge(on);
  }

  /** The page shows weapon buttons under the playfield (touch screens). */
  useTouchControls(): void {
    this.hud.setTouch();
  }

  /** Level of each weapon, by index into WEAPONS (1 = base). */
  weaponLevels(): number[] {
    return WEAPONS.map((w) => this.run?.levels[w.id] ?? 1);
  }

  /** With Multitasking: the weapons that have its bonus or would if you switched to them, as indices into WEAPONS. Else null. */
  litWeapons(): number[] | null {
    if (!multitasks(this.run)) return null;
    return this.loadout().filter((w) => (w === this.player.weapon ? this.juggle.active : this.juggle.rested(WEAPONS[w].id) === 1));
  }

  /** Pauses or resumes play (P, Escape, or the pause button on touch screens). */
  togglePause(): void {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
    else return;
    this.onEvent({ type: 'pause', on: this.state === 'paused' });
  }

  /** Whether to show touch hints ("tap") instead of keys. */
  private get touchHints(): boolean {
    return !!this.touch?.used || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  }

  /** "press Z to <what>", or "tap to <what>" on a touch screen. */
  private pressTo(what: string): string {
    return this.touchHints ? `tap to ${what}` : `press Z to ${what}`;
  }

  /** After a section or a level: the reply arrives, then the next choice (or, after the boss, the end). */
  private stepMail(): void {
    const run = this.run!;
    this.mailTicks++;
    const final = !this.midLevel;
    if (this.mailTicks === REPLY_AT) this.onEvent({ type: 'reply', id: run.route[run.at], at: run.at, part: this.part - 1, final });
    if (this.mailTicks < PICK_AT) return;
    if (!final) {
      this.offerNext();
      return;
    }
    if (++run.at < levelsToPlay(run)) {
      this.offerNext();
      return;
    }
    this.score += this.player.lives * 2000;
    this.state = 'clear';
    this.endDaily(true);
    this.onEvent({ type: 'clear' });
  }

  get practising(): boolean {
    return !!this.drilling;
  }

  /** The practice under way, or null. */
  private get drilling(): Extract<Setup, { kind: 'practice' }> | null {
    return this.setup.kind === 'practice' && this.state !== 'title' ? this.setup : null;
  }

  /** Indices into WEAPONS of the weapons you can switch to, in key order. */
  loadout(): number[] {
    // The start screen shows no weapons; the sandbox and previews all of them.
    if (this.state === 'title') return [];
    if (this.drilling) return this.drilling.weapons.map(weaponIndex);
    return this.run ? this.run.weapons.map(weaponIndex) : WEAPONS.map((_, i) => i);
  }

  /** Clears the screen and respawns the sandbox targets with the current settings. */
  private restartSandbox(): void {
    if (!this.sandbox) return;
    this.pool.clear();
    this.finalBursts = [];
    this.enemies = [];
    this.fx.clear();
    this.player.bombs = PLAYER.bombs;
    this.stage = new Script(this.sandbox.script(this));
  }

  private sandboxKeys(): void {
    const sb = this.sandbox;
    if (!sb) return;
    const input = this.input;
    let restart = false;
    if (input.wasPressed('Comma')) (sb.cycleShield(-1), (restart = true));
    if (input.wasPressed('Period')) (sb.cycleShield(1), (restart = true));
    if (input.wasPressed('KeyF')) (sb.toggleFormation(), (restart = true));
    if (input.wasPressed('Minus')) (sb.stepThreshold(-1), (restart = true));
    if (input.wasPressed('Equal')) (sb.stepThreshold(1), (restart = true));
    if (input.wasPressed('KeyR')) restart = true;
    if (input.wasPressed('KeyG')) this.toggleGod();
    if (restart) this.restartSandbox();
  }

  // Arena: what the stage script and patterns can do.
  enemyCount(): number {
    return this.enemies.length;
  }

  finalBursting(): boolean {
    return this.finalBursts.length > 0;
  }

  spawn(e: Enemy): Enemy {
    e.fireRate = this.run?.secret?.fireRate ?? 1;
    if (this.building) {
      this.building.push(e);
      return e;
    }
    this.enemies.push(e);
    this.spawnedShield += totalShield(e);
    return e;
  }

  retreatAll(): void {
    for (const e of this.enemies) if (e.kind !== 'boss') retreat(e);
  }

  caption(text: string, ticks = 180): void {
    this.captionText = text;
    this.captionTicks = ticks;
  }

  stageClear(): void {
    this.clearIn = 30;
  }

  build(spawnWave: () => void): Enemy[] {
    this.building = [];
    try {
      spawnWave();
      return this.building;
    } finally {
      this.building = null;
    }
  }

  beginSection(shield: number): void {
    this.sectionShield = shield;
  }

  sectionClear(): void {
    const run = this.run;
    if (!run) return;
    // Like the end of a level: send this section's email, wait for the reply, then a choice.
    this.finalBursts = [];
    this.pool.clear((b) => b.faction === 'enemy');
    this.midLevel = true;
    this.state = 'mail';
    this.mailTicks = 0;
    this.onEvent({ type: 'sent', id: run.route[run.at], at: run.at, part: this.part++, final: false });
  }

  private tick(): void {
    const input = this.input;
    input.beginTick();
    this.touch?.beginTick();
    const tapped = (this.touch?.taps.length ?? 0) > 0;
    const bomb = input.wasPressed('KeyX', 'KeyK') || this.touchBomb;
    this.touchBomb = false;
    if (input.wasPressed('F3', 'Backquote')) this.debug.toggle();
    if (input.wasPressed('KeyM')) this.sfx.muted = !this.sfx.muted;

    // The background keeps settling between levels.
    if (this.state !== 'paused') this.stepBackground();

    if (this.state === 'title' || this.state === 'gameover' || this.state === 'clear') {
      // The menu has its own keys, and calls begin().
      if (this.state === 'title' && !this.preview) return;
      if (input.wasPressed('KeyZ', 'Enter', 'Space') || tapped) this.start();
      return;
    }
    if (this.state === 'pick') {
      if (!this.formOpen) {
        if (input.wasPressed('KeyZ', 'Enter', 'Space')) this.openForm();
        return;
      }
      for (let i = 0; i < this.cards.length; i++) if (input.wasPressed(`Digit${i + 1}`)) this.choose(i);
      return;
    }
    if (this.state === 'mail') {
      this.stepMail();
      return;
    }
    if (input.wasPressed('KeyP', 'Escape')) this.togglePause();
    if (this.state === 'paused') {
      if (tapped) this.togglePause();
      return;
    }

    this.tickCount++;
    if (this.debug.enabled) this.debugKeys();
    this.sandboxKeys();
    this.stage?.step();
    const t = this.touch;
    const { x, y } = this.player;
    movePlayer(this.player, input, t ? { x: t.moveX, y: t.moveY } : undefined);
    this.stillFor = this.player.x === x && this.player.y === y ? this.stillFor + 1 : 0;
    if (bomb) this.useBomb();
    this.updateWeapon();
    this.updateEnemies();
    this.updateBullets();
    this.touchEnemies();
    this.fx.step();
    if (this.captionTicks > 0) this.captionTicks--;
    this.trackProgress();
    if (this.clearIn > 0 && --this.clearIn === 0) {
      this.finalBursts = [];
      this.pool.clear((b) => b.faction === 'enemy');
      const run = this.run;
      if (run) {
        // The level's last email is done: send it, then wait for the reply.
        this.state = 'mail';
        this.mailTicks = 0;
        this.onEvent({ type: 'sent', id: run.route[run.at], at: run.at, part: this.part++, final: true });
        return;
      }
      this.score += this.player.lives * 2000;
      this.state = 'clear';
    }
  }

  // ---------------------------------------------------------------- update

  /** The background: enemies pull the grid in, and Disruption shields light the bottom edge, and the boss is marked on it. The ship leaves it alone: bending it as you move was distracting (playtest). */
  private stepBackground(): void {
    const pulls: Pull[] = this.enemies.map((e) => ({
      x: e.x,
      y: e.y,
      reach: e.shield.radius * 3.5,
      force: e.kind === 'boss' ? 1.7 : 0.75,
      color: SHIELDS[e.shield.type].color,
    }));
    this.grid.step(pulls);
    this.bottomGlow.step(this.enemies.some((e) => e.shield.type === 'disruption'));
    this.bossMarker.step(this.enemies);
    this.trails.step(this.enemies);
  }

  /** Clears every enemy and reflected bullet. With none on screen the bomb is kept. */
  private useBomb(): void {
    const p = this.player;
    if (!this.pool.active.slice(0, this.pool.count).some((b) => b.faction === 'enemy')) return;
    if (!spendBomb(p)) return;
    // Practice never runs out of them.
    if (this.drilling) p.bombs = PLAYER.bombs;
    this.clearEnemyBullets();
    this.fx.ring(p.x, p.y, 10, H * 1.2, 45, 0xffffff, 8);
    this.fx.ring(p.x, p.y, 10, H * 0.9, 45, BOMB_COLOR, 5);
    this.fx.ring(p.x, p.y, 10, H * 0.5, 35, BOMB_COLOR, 3);
    this.grid.field.push(p.x, p.y, 5);
    this.sfx.play('bomb', this.tickCount);
    this.onEvent({ type: 'bombs' });
  }

  private clearEnemyBullets(): void {
    this.finalBursts = [];
    this.pool.clear((b) => b.faction === 'enemy');
    // The laser's growing lances are gone too: the beam starts new ones.
    for (const e of this.enemies) this.endLance(e);
  }

  private updateWeapon(): void {
    const p = this.player;
    const input = this.input;
    const before = p.weapon;
    const own = this.loadout();
    const at = Math.max(0, own.indexOf(p.weapon));
    for (let i = 0; i < own.length; i++) if (input.wasPressed(`Digit${i + 1}`)) p.weapon = own[i];
    if (input.wasPressed('KeyQ')) p.weapon = own[(at + own.length - 1) % own.length];
    if (input.wasPressed('KeyE')) p.weapon = own[(at + 1) % own.length];
    // Holding a weapon's touch button switches to it (and fires, below).
    if (this.touchFire !== null && own.includes(this.touchFire)) p.weapon = this.touchFire;
    this.juggle.step();
    if (p.weapon !== before) {
      this.juggle.switched(WEAPONS[before].id, WEAPONS[p.weapon].id);
      this.sfx.play('switch', this.tickCount);
    }
    const lit = this.litWeapons()?.join() ?? '';
    if (lit !== this.lit) {
      this.lit = lit;
      this.onEvent({ type: 'lit' });
    }

    if (p.fireTimer > 0) p.fireTimer--;
    // Fires while a key is held, or a weapon's touch button (or always, with a secret seed).
    p.firing = !!this.run?.secret?.nonstop || input.isDown('KeyZ', 'KeyJ', 'Space') || this.touchFire !== null;
    // Draft: letting go, switching weapons, or having as many as you can save, sends them.
    const saved = savedDrafts(this.pool).length;
    if (saved > 0 && (!p.firing || WEAPONS[p.weapon].id !== 'draft' || saved >= MAX_DRAFTS)) {
      this.sendDrafts();
      p.fireTimer = SEND_COOLDOWN;
    }
    if (p.firing && p.fireTimer === 0) {
      const w = WEAPONS[p.weapon];
      w.fire({ x: p.x, y: p.y, focus: p.focus, pool: this.pool, power: this.firePower(w.id), size: shotSize(this.run) });
      p.fireTimer = w.fireInterval;
      this.sfx.play('shoot', this.tickCount);
    }
    this.updateBeam(p.firing);
  }

  /** Damage multiplier of a shot fired now. */
  private firePower(w: WeaponId): number {
    return damageScale(this.run, w, this.stillFor >= STILL_AFTER, this.juggle.active);
  }

  /** Extra damage for hitting this enemy from where you are now. */
  private bonusOn(e: Enemy): number {
    const p = this.player;
    return hitBonus(this.run, Math.hypot(e.x - p.x, e.y - p.y) - e.shield.radius, e.y > p.y);
  }

  /** Sends the saved drafts. */
  private sendDrafts(): void {
    const targets = this.enemies
      .filter((e) => e.alive && !e.retreating)
      .map((e) => ({ x: e.x, y: e.y, vx: e.vx, vy: e.vy, left: e.shield.value / (e.tethered ? SYNERGY_DAMAGE : 1) }));
    sendDrafts(this.pool, targets);
    this.sfx.play('switch', this.tickCount);
  }

  /**
   * The laser: while firing it, a beam runs straight up to the first shield in its
   * path and drains it every tick. On the first tick of contact the shield is sent a
   * lance and treats it like any other shot; while the beam stays on, the lance keeps
   * growing with its tail at the shield. It breaks off when contact ends or it reaches
   * full length, and a new one starts.
   */
  private updateBeam(firing: boolean): void {
    const p = this.player;
    const beam = SHOTS[WEAPONS[p.weapon].shot].beam;
    const halfWidth = beam ? beam.halfWidth * shotSize(this.run) : 0;
    let target: Enemy | null = null;
    this.beamOn = !!beam && firing;
    if (beam && firing) {
      let bestY = -Infinity;
      for (const e of this.enemies) {
        if (!e.alive || e.y >= p.y || e.y <= bestY) continue;
        if (Math.abs(e.x - p.x) <= e.shield.radius + halfWidth) {
          target = e;
          bestY = e.y;
        }
      }
      if (target) {
        const dx = Math.min(target.shield.radius, Math.abs(target.x - p.x));
        this.beamTop = target.y + Math.sqrt(target.shield.radius ** 2 - dx * dx);
      } else {
        this.beamTop = -20;
      }
    }
    for (const e of this.enemies) if (e.beamTicks > 0 && e !== target) this.endLance(e);
    if (!beam || !target) return;

    const s = target.shield;
    const before = s.value;
    const dmg = beam.damagePerTick * (this.firePower(WEAPONS[p.weapon].id) + this.bonusOn(target));
    const result = beamHit(s, target.tethered ? dmg * SYNERGY_DAMAGE : dmg, target.x, target.y, this.shieldCtx);
    if (result !== 'locked') {
      if (target.beamTicks === 0) this.startLance(target);
      else this.growLances(target, beam.echoMax);
      target.beamTicks++;
    }
    if (before > s.value) {
      target.flash = 2;
      this.score += Math.round((before - s.value) * 10);
    }
    if (result === 'burst') {
      this.fx.ring(target.x, target.y, s.radius, s.radius + 30, 18, SHIELDS[s.type].color, 3);
      this.sfx.play('burst', this.tickCount);
    }
    this.checkBreak(target);
    if (!target.alive) this.endLance(target);
  }

  /**
   * Contact has just begun: sends the shield a short lance, which it reflects like any
   * shot (Granularity makes several, Disruption sends it upward…). Whatever
   * lances come out are remembered so they can keep growing.
   */
  private startLance(e: Enemy): void {
    const first = this.pool.count;
    const b = this.pool.alloc();
    if (!b) return;
    applySpec(b, SHOTS.stream.spec, -Math.PI / 2);
    b.x = e.x;
    b.y = e.y;
    b.faction = 'player';
    b.shot = 'stream';
    b.radius *= shotSize(this.run);
    b.length = 1;
    this.shieldCtx.echoes!.length = 0;
    const result = SHIELDS[e.shield.type].onHit(e.shield, b, e.x, e.y, this.shieldCtx);
    // Alignment copies come out as lances too, and grow along with the beam's own.
    this.copyEchoes(e);
    e.lances = this.pool.active
      .slice(first, this.pool.count)
      .filter((l) => l.shot === 'stream' && l.length > 0 && l.faction === 'enemy');
    if (result === 'reflect') {
      this.fx.ring(e.x, e.y, e.shield.radius, e.shield.radius + 14, 12, SHIELDS[e.shield.type].color);
      this.sfx.play('reflect', this.tickCount);
    }
  }

  /** Lengthens each growing lance by its own speed, so its tail stays at the shield. */
  private growLances(e: Enemy, max: number): void {
    let full = false;
    for (const l of e.lances) {
      if (!l.alive || l.length <= 0 || l.faction !== 'enemy') continue;
      l.length = Math.min(max, l.length + Math.hypot(l.vx, l.vy));
      if (l.length >= max) full = true;
    }
    // A full-length lance breaks off and flies on; a new one starts at once, since
    // the beam is still on.
    // So it does if the Spam filter stopped them all, once they would have broken off.
    const { echoMax } = SHOTS.stream.beam!;
    const life = Math.ceil(echoMax / (reflectSpeed(SHOTS.stream.spec.speed) * this.echoScale()));
    const stopped = !e.lances.length && !!this.shieldCtx.filtered && e.shield.type !== 'blitz' && e.beamTicks % life === 0;
    if (full || stopped) this.startLance(e);
  }

  /** Contact has ended: the growing lances fly on at their current length, once they reach the shortest allowed. */
  private endLance(e: Enemy): void {
    const { echoMin } = SHOTS.stream.beam!;
    for (const l of e.lances) if (l.alive && l.shot === 'stream' && l.faction === 'enemy' && l.length < echoMin) l.growTo = echoMin;
    e.lances = [];
    e.beamTicks = 0;
  }

  private updateEnemies(): void {
    for (const e of this.enemies) {
      e.t++;
      const { x, y } = e;
      e.move(e);
      e.vx = e.x - x;
      e.vy = e.y - y;
      e.script?.step(e.fireRate);
      tickShield(e.shield, e.x, e.y, this.shieldCtx);
      if (e.flash > 0) e.flash--;
      // Passing enemies start above the screen, so the top only counts for retreating ones.
      if (e.leaves && e.t > 60 && (e.y > H + 60 || e.x < -60 || e.x > W + 60 || (e.retreating && e.y < -60))) e.alive = false;
    }
    this.enemies = this.enemies.filter((e) => e.alive);
    updateTethers(this.enemies);
    for (const f of this.finalBursts) {
      f.t++;
      tickShield(f.shield, f.x, f.y, this.shieldCtx);
    }
    this.finalBursts = this.finalBursts.filter((f) => f.t < FINAL_BURST);
  }

  /** Flying into an enemy costs a life, as a bullet does. */
  private touchEnemies(): void {
    const p = this.player;
    if (p.invuln > 0) return;
    const hitR = PLAYER.hitbox;
    if (this.enemies.some((e) => touches(e, p.x, p.y, hitR))) this.playerHit();
  }

  private updateBullets(): void {
    const { pool, player: p } = this;
    const hitR = PLAYER.hitbox;
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      // A Disruption echo holds its homing until it has wrapped, so it flies off the top first.
      if (b.homeDist > 0 && b.wraps === 0) {
        // Player shots home on the nearest enemy; enemy bullets on the player, plus
        // their own offset if they're in a fan.
        if (b.faction === 'player') {
          const t = this.nearestEnemy(b.x, b.y);
          if (t) steerToward(b, t.x, t.y);
        } else {
          steerToward(b, p.x + b.homeDX, p.y + b.homeDY);
        }
      }
      if (b.motion === 'return' && b.anchor) {
        if (stepReturn(b, b.anchorX, b.anchorY)) {
          pool.release(b);
          continue;
        }
      }
      stepBullet(b);
      wrapSides(b, W);
      wrapTop(b, H);
      bounceEdges(b, W, H);
      growLance(b);
      // A Spam shell that hit nothing bursts at the top or bottom.
      if (tickEdgeBurst(b, pool, H)) continue;
      if (lookOf(b) === 'comet') pushTrail(b);
      // Spam echoes burst in mid-air into a ring that flies to the screen edge.
      if (b.fuse > 0 && b.shot) {
        const burst = SHOTS[b.shot].echoBurst;
        if (burst && tickFuse(b, pool, burst, W, H, this.shieldCtx.rng, shotSize(this.run), this.echoScale())) continue;
      }
      if (b.arming > 0) b.arming--;
      if (b.life > 0 && --b.life === 0) {
        pool.release(b);
        continue;
      }
      // Boomerangs always come back, so they may swing well off screen first.
      const m = OFFSCREEN + b.radius + b.length + (b.anchor ? RETURN_OFFSCREEN : 0);
      if (b.x < -m || b.x > W + m || b.y < -m || b.y > H + m) {
        pool.release(b);
        continue;
      }
      // Bullets that fire bullets: children are appended to the pool and start next tick.
      if (b.emit && stepEmitter(b, pool, p)) {
        pool.release(b);
        continue;
      }
      if (b.faction === 'player') {
        this.hitShields(b);
      } else if (p.invuln === 0 && canHit(b)) {
        const r = b.radius + hitR;
        if (distSqToBullet(b, p.x, p.y) < r * r) {
          this.playerHit();
          if (!this.unhurt) return; // the pool was cleared; stop iterating it
        }
      }
    }
  }

  /** The closest living enemy that isn't leaving, or null. */
  private nearestEnemy(x: number, y: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.retreating) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private hitShields(b: Bullet): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const s = e.shield;
      const dx = b.x - e.x;
      const dy = b.y - e.y;
      const r = s.radius + b.radius;
      if (dx * dx + dy * dy >= r * r) continue;
      const before = s.value;
      const hx = b.x;
      const hy = b.y;
      const { boost } = b;
      const size = sizeOf(b);
      // Bonuses add up, so this one is a share of the base damage too.
      b.power *= 1 + this.bonusOn(e) / boost;
      // Protected by a Synergy shield: the hit still reflects, but does little damage.
      if (e.tethered) b.power *= SYNERGY_DAMAGE;
      const impact = b.shot ? SHOTS[b.shot].impact : undefined;
      // Out of office: now and then a hit just drains the shield.
      if (!b.drainOnly && this.run && this.shieldCtx.rng.next() < echoFreeChance(this.run)) b.drainOnly = true;
      this.shieldCtx.echoes!.length = 0;
      const result = hitShield(s, b, e.x, e.y, this.shieldCtx);
      this.copyEchoes(e);
      // A Spam shell bursts where it hit, splashing the enemies around.
      if (impact) spawnImpact(this.pool, impact, e.x, e.y, s.radius, hx, hy, boost, size);
      this.onShieldHit(e, result, before - s.value, hx, hy);
      return;
    }
  }

  /**
   * Every Alignment enemy within ALIGNMENT_RANGE of `src` (other than src itself)
   * fires a copy of each echo src's shield just sent. Copies are never copied again.
   */
  private copyEchoes(src: Enemy): void {
    const out = this.shieldCtx.echoes!;
    if (out.length === 0) return;
    const sent = out.slice();
    out.length = 0;
    for (const a of this.enemies) {
      if (a === src || !a.alive || a.shield.type !== 'alignment' || a.shield.locked > 0) continue;
      if (Math.hypot(a.x - src.x, a.y - src.y) > ALIGNMENT_RANGE) continue;
      for (const o of sent) copyEcho(o, src, a, a.shield.radius, this.shieldCtx);
      this.fx.ring(a.x, a.y, a.shield.radius, a.shield.radius + 10, 10, SHIELDS.alignment.color);
    }
  }

  private onShieldHit(e: Enemy, result: HitResult, damage: number, hx: number, hy: number): void {
    const color = SHIELDS[e.shield.type].color;
    if (damage > 0) {
      e.flash = 4;
      this.score += Math.round(damage * 10);
    }
    if (result === 'reflect') {
      this.fx.ring(hx, hy, 2, 12, 12, color);
      this.fx.sparks(hx, hy, color);
      this.sfx.play('reflect', this.tickCount);
    } else if (result === 'burst') {
      this.fx.ring(e.x, e.y, e.shield.radius, e.shield.radius + 30, 18, color, 3);
      this.grid.field.push(e.x, e.y, 1.3);
      this.sfx.play('burst', this.tickCount);
    }
    this.checkBreak(e);
  }

  /** Handles a shield at 0: the next boss phase, or the enemy is destroyed. */
  private checkBreak(e: Enemy): void {
    const color = SHIELDS[e.shield.type].color;
    if (e.alive && e.shield.value <= 0 && e.shield.locked === 0) {
      this.fx.ring(e.x, e.y, e.shield.radius * 0.5, e.shield.radius * 2.6, 30, color, 4);
      this.fx.ring(e.x, e.y, 4, e.shield.radius * 1.6, 22, 0xffffff, 2);
      this.fx.shatter(e.x, e.y, color);
      this.grid.field.push(e.x, e.y, e.kind === 'boss' ? 4 : 2.5);
      const last = finalBurst(e.shield);
      if (last) this.finalBursts.push({ shield: last, x: e.x, y: e.y, t: 0 });
      if (advancePhase(e)) {
        this.sfx.play('phase', this.tickCount);
        if (e.kind === 'boss') {
          // No caption: the pips above the boss's shield bar show the bars left.
          // Clear the screen between phases so the new shield is readable.
          this.pool.clear((b) => b.faction === 'enemy');
        }
      } else {
        e.alive = false;
        this.grid.markError(e.x, e.y, color);
        this.score += e.score;
        this.sfx.play('break', this.tickCount);
        if (e.kind === 'boss' && this.run && this.run.at < levelsToPlay(this.run) - 1) this.bossReward();
      }
    }
  }

  /** The reward for beating a boss (not the last one, which ends the run). */
  private bossReward(): void {
    const p = this.player;
    const bomb = !!this.run?.secret?.oneLife;
    if (bomb) {
      p.bombs++;
      this.onEvent({ type: 'bombs' });
    } else p.lives++;
    this.caption(bomb ? 'EXTRA BOMB' : 'EXTRA LIFE', 90);
    this.fx.ring(p.x, p.y, 70, 8, 40, bomb ? BOMB_COLOR : HEART, 4);
    this.sfx.play('life', this.tickCount);
  }

  /** Hits are only shown and counted: god mode, practice, or a secret seed. */
  private get unhurt(): boolean {
    return this.god || !!this.drilling || !!this.run?.secret?.invincible;
  }

  private playerHit(): void {
    const p = this.player;
    this.fx.ring(p.x, p.y, 4, 120, 40, 0xffffff, 3);
    this.fx.ring(p.x, p.y, 4, 70, 30, 0xff6b8a, 2);
    this.grid.field.push(p.x, p.y, 4);
    this.sfx.play('hit', this.tickCount);
    if (this.unhurt) {
      // Only shown and counted; the bullets fly on.
      this.godHits++;
      p.invuln = GOD_HIT_TICKS;
      return;
    }
    // With only one life, losing it is the end.
    if (this.run?.secret?.oneLife) p.lives = 0;
    const alive = loseLife(p);
    // Clear every enemy and reflected bullet so the respawn is fair.
    this.clearEnemyBullets();
    if (alive) this.onEvent({ type: 'bombs' });
    else {
      this.state = 'gameover';
      this.tip = pickTip(randomRng(), this.tip);
      this.endDaily(false);
      if (this.run) this.onEvent({ type: 'gameover', id: this.run.route[this.run.at] ?? null });
    }
  }

  private toggleGod(): void {
    this.god = !this.god;
    this.tampered = true;
    this.godHits = 0;
  }

  private debugKeys(): void {
    const input = this.input;
    if (input.wasPressed('KeyB', 'KeyN')) this.tampered = true;
    if (input.wasPressed('KeyB')) this.stress();
    if (input.wasPressed('KeyG') && !this.sandbox) this.toggleGod();
    if (input.wasPressed('KeyN')) this.enemies.forEach((e) => (e.alive = false));
  }

  /** Spawns 2500 slow enemy bullets in rings to test rendering throughput. */
  private stress(): void {
    for (let ring = 0; ring < 25; ring++) {
      for (let k = 0; k < 100; k++) {
        const b = this.pool.alloc();
        if (!b) return;
        const a = (k / 100) * Math.PI * 2 + ring * 0.05;
        const s = 0.6 + ring * 0.04;
        b.x = W / 2;
        b.y = H / 3;
        b.vx = Math.cos(a) * s;
        b.vy = Math.sin(a) * s;
        b.tint = ENEMY_COLOR;
      }
    }
  }

  // ---------------------------------------------------------------- render

  private banner(): string {
    switch (this.state) {
      case 'title':
        if (this.sandbox) return `SANDBOX\n\nTry any shield against any shot.\nTargets don't attack; you are invincible.\n\n${this.pressTo('start')}`;
        // The menu, a part of the page (ui/menu.ts), says the rest.
        return this.preview ? `PREVIEW${this.trial ? `\n${trialLabel(this.trial)}` : ''}\n\n${this.pressTo('start')}` : '';
      case 'pick':
        // The choice is shown in a dialog window on the page (see ui/choice.ts), once you reply.
        if (this.formOpen) return '';
        // The first one also tells you that your seed is a secret one.
        return `${this.run?.secret && !this.run.weapons.length ? `SECRET SEED\n${this.run.secret.blurb}\n\n` : ''}NEW EMAIL${this.touchHints ? '' : '\n\nread it, then press Reply\n(or Z)'}`;
      case 'mail':
        return this.mailTicks < REPLY_AT ? 'MESSAGE SENT\n\nwaiting for a reply…' : 'NEW REPLY';
      case 'paused':
        return `PAUSED${this.runLabel()}\n\n${pausedControls(this.touchHints)}`;
      case 'gameover':
        return `GAME OVER${this.run ? `\n${levelName(this.run.route[this.run.at])}` : ''}\n\nscore ${this.score}${this.runLabel()}${this.tipText()}\n\n${this.pressTo('retry')}`;
      case 'clear':
        if (this.run && DEMO)
          return `END OF DEMO\n\nProcurement signed off.\nThe departments and the Director\nawait in the full game.\n\nscore ${this.score}\n\n${this.pressTo('play again')}`;
        return `${this.run ? 'APPROVED' : 'STAGE CLEAR'}\n\nscore ${this.score}${this.runLabel()}\n\n${this.pressTo('play again')}`;
      default:
        return '';
    }
  }

  /** Which run this is: its difficulty and seed, or the day of the challenge and your best score. */
  private runLabel(): string {
    if (!this.run) return '';
    const mode = MODES[this.run.mode].name;
    if (!this.day) return `\n\n${mode}\nseed ${this.run.secret?.seed ?? this.seed}${this.run.secret ? `\n${this.run.secret.blurb}` : ''}`;
    const best = (this.record ?? dailyRecord(this.day))?.best;
    return `\n\nDaily challenge\n${dateLabel(this.day)} · ${mode}${best ? `\nbest today ${best}` : ''}`;
  }

  /** The game over screen's tip, under a heading. */
  private tipText(): string {
    if (!this.tip) return '';
    const { text, touch } = this.tip;
    return `\n\n· tip ·\n${this.touchHints && touch ? touch : text}`;
  }

  private drawTethers(): void {
    const g = this.tetherView.clear();
    const color = SHIELDS.synergy.color;
    for (const l of this.enemies) {
      if (!l.alive || l.shield.type !== 'synergy') continue;
      g.circle(l.x, l.y, SYNERGY_RANGE).stroke({ width: 1, color, alpha: 0.12 });
      for (const e of this.enemies) {
        if (!e.tethered || Math.hypot(e.x - l.x, e.y - l.y) > SYNERGY_RANGE) continue;
        g.moveTo(l.x, l.y).lineTo(e.x, e.y).stroke({ width: 1.5, color, alpha: 0.4 + 0.15 * Math.sin(this.tickCount * 0.15) });
      }
    }
  }

  private drawBeam(): void {
    const g = this.beamView.clear();
    if (!this.beamOn || this.state !== 'playing') return;
    const p = this.player;
    const top = this.beamTop;
    const bottom = p.y - 12;
    if (bottom <= top) return;
    neon(g, (b) => b.moveTo(p.x, bottom).lineTo(p.x, top), PLAYER_SHOT, 0.4, 4 * shotSize(this.run));
    if (top > 0) g.circle(p.x, top, 5 + (this.tickCount % 4)).fill({ color: 0xffffff, alpha: 0.5 });
  }

  private render(): void {
    const p = this.player;
    const playing = this.state !== 'title';
    this.playerShip.visible = playing;
    this.playerShip.position.set(p.x, p.y);
    this.playerShip.alpha = p.invuln > 0 && Math.floor(p.invuln / 4) % 2 === 0 ? 0.3 : 1;
    this.playerHitbox.position.set(p.x, p.y);
    this.playerHitbox.visible = playing && (p.focus || this.debug.enabled);
    this.bulletView.sync();
    this.lanceView.sync();
    this.shotLookView.sync();
    this.drawBeam();
    this.drawTethers();
    this.enemyView.sync(this.enemies, this.tickCount);
    this.fx.draw();
    this.grid.draw(playing ? p : null);
    this.bottomGlow.draw();
    this.bossMarker.draw(this.bottomGlow.level);
    this.bloom.update();
    // The menu has the screen to itself.
    this.hud.view.visible = playing || this.preview;
    this.hud.sync({
      score: this.score,
      lives: p.lives,
      startLives: this.run?.secret?.oneLife ? 1 : PLAYER.lives,
      bombs: p.bombs,
      weapon: p.weapon,
      loadout: this.loadout(),
      levels: this.weaponLevels(),
      // In steps, so it isn't redrawn every frame.
      bars: playing && multitasks(this.run)
        ? this.loadout().map((w) => Math.floor((w === p.weapon ? this.juggle.share : this.juggle.rested(WEAPONS[w].id)) * 60) / 60)
        : [],
      banner: this.banner(),
      caption: this.state === 'playing' && this.captionTicks > 0 ? this.captionText : '',
      status: this.sandbox && playing
        ? `${this.sandbox.label(WEAPONS[p.weapon].name)}\n1-${WEAPONS.length} shot  , . shield  F formation  - = burst  R reset  G god ${this.god ? 'ON' : 'off'}`
        : '',
      note: this.run?.secret?.invincible && playing ? `noted with thanks · hits ${this.godHits}` : this.drilling ? `practice · hits ${this.godHits}${this.touchHints ? '' : '\nP to pause'}` : this.god && playing ? `god mode · hits ${this.godHits}` : '',
    });
    this.debug.update({
      fps: this.app.ticker.FPS,
      tickMs: this.loop.lastTickMs,
      lines: [
        `bullets ${this.pool.count}  reflected ${this.pool.reflectedCount}`,
        `enemies ${this.enemies.length}`,
        `god ${this.god ? 'ON' : 'off'}`,
        `B stress  G god  N kill wave`,
      ],
    });
  }
}

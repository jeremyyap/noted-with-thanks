# Noted with Thanks

**Play it:** https://jeremyy.dev/noted-with-thanks/ (deployed by GitHub Pages on every push to `master`).

A browser bullet hell where enemies have **shields instead of HP**. Every shot you land
drains a shield, and the shield sends something back:

| Shield | Look | What comes back |
|---|---|---|
| Plain | solid blue ring | your shot, aimed back at you (with a little spread) and slowed |
| Alignment | magenta double ring | your shot, like Plain; it also copies every echo an enemy within 110 px sends, firing it at you from its own position |
| Leverage | double red ring | your shot, aimed back at you, 1.8× bigger and 20% faster |
| Blitz | dashed blue ring | nothing, until it has stored its threshold (12 by default, set per enemy); then one ring of 12 per 4 damage of threshold (3 at 12), in quick succession, built from the shot that set it off. Its size is rounded up to a whole number of bursts, so the hit that empties it always sets off a final one |
| Granularity | thick, slowly breathing yellow ring | 3 slow bullets fanned at you, for every shot, each at a random angle within its third of the fan and up to 20% faster or slower |
| Resilience | green ring; inner ring pulses while healing | your shot, like Plain; heals 15%/s after 1 s without being hit, and enemies within 110 px (joined to it by a green line) 5%/s after the same wait; a boss heals only itself, 1%/s after 3 s |
| Disruption | solid orange ring; the bottom of the screen glows orange while one is out | your shot carries on upward, 20% slower than other echoes, off the top, and comes back in from the bottom; before that, one that leaves by a side comes back in from the other, once |
| Synergy | violet ring with a pulsing outer ring | your shot, like Plain; enemies within 110 px, tethered to it, take only 25% damage while it lives |

In the game's text, echoes are called **pushback**; these notes and the code still say echo.

Echoes fly at 30% of the shot's speed, times 1.2 from Leverage, 0.8 from Disruption and Blitz, and 0.5 from Granularity.
Every echo replays your shot's flight, just slower: the same path, curve and wobble at
the echo's speed (a Payload echo weaves as widely as the Payload did).

The Plain shield is cream and the seven special ones are the colours of the rainbow: Leverage red, Disruption
orange, Granularity yellow, Resilience green, Blitz blue, Alignment indigo and Synergy violet.

Enemies' own bullets are white (a squad's are the colour of its shield, except those of the weapon attack that a squad on its own gets; a boss's come in plain shapes and its own three colours, never white, because its pushback is white), and drawn like the weapon that behaves the same way: studded
like Spam if they explode, with a spinning spot if they bounce, with Chaser's tail
while they home (whatever their shape), and with Payload's dark rim if they wobble. Swarms only ever fire small, plain, straight ones: what differs
is where they come from, and in what pattern. Special bullets are for squads and bosses.

So the weapon you pick decides what you'll have to dodge:

| Weapon | Shot | Echo |
|---|---|---|
| 1 Ping | the fastest bullet; reliable but lowest damage | single bullets, the quickest echoes (2.6) |
| 2 Broadcast | 3-way fan (8° apart, 4° in focus) of pellets drawn as hollow rings | every pellet that hits echoes, as a single bullet sprayed up to 35° either side of you |
| 3 Payload | slow, very big (thick dark rim), weaves 30 px either way, each shot the other way from the last | as big, weaving as widely and alternating too, but slow |
| 4 Chaser | one big, slow homing shot with a comet tail; easy to aim | as big, homes gently for its first 160 px, one in four on you and the rest on a random point within 100 px of you |
| 5 Draft | hold fire to save emails in the air around you (one every 5 ticks, up to 18); let go, or save the last, and they are all sent, each straight at where the enemy nearest to it is then (so moving ones can be missed), in front or behind, skipping any that the others will finish off | single bullets aimed loosely at you (up to 20° off), all in one wave too wide for one sidestep |
| 6 Spam | two big studded mines, one forward and one backward; they burst on impact into 6 fragments that fly half the screen's height (320 px), draining shields without ever being reflected; one that hits nothing bursts at the top or bottom of the screen, its fragments fanned back in; for groups | echoes go back the way the shell came (at you from the front; from behind, up past you and maybe off the top and in from the bottom; Disruption sends them straight on), and each bursts after a random 80–340 px into a ring of 6 that flies 3/8 of the screen's height, 240 px (a Blitz ring bursts all at once) |
| 7 Stream | continuous beam to the first shield in line | a lance that leaves as soon as the beam does damage and keeps growing while you hold it on, from 80 px at the shortest up to 200; Blitz fires rings of lances whose length scales with its threshold, within the same limits |

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests
npm run build    # typecheck + production build into dist/
```

The page is a corporate desktop: a mail client on the left (it hides below 900 px
wide), and the game runs in a window on the right. You are the new intern, and your
manager wants you to procure something small (red ribbon, an "APPROVED" stamp, "URGENT"
stickers, a TEAMWORK poster or printer toner, one per run). Each level is you drafting
the next email in that request's chain: the game window's title is the
draft's subject. Each section you clear sends an email, and the recipient replies,
usually to push back; press Reply under it (or Z) and a third window, a Staff Self-Service request form, pops up across both windows with the three options
side by side (click Select or press 1–3). New weapons list their pros and cons.

The page opens on the **main menu** (arrows and Z, mouse or touch):

- **New run**: three difficulties, *Office Hours*, *Overtime* and *Burnout*, each one raising every wave by 1 on the 1–7 scale
  (`src/run/modes.ts`; bosses are the same in all three for now). Type a **seed** to play a certain run: with the same
  seed and difficulty, the departments, item, waves and bosses are the same, and so are the later cards if you take the same
  ones. Pushback and the timing of enemies' shots still depend on how you play. Paused or at the end, the game shows the run's seed. Changing the
  waves, bosses or cards in the code changes what a seed gives.
- **Secret seeds** (`src/run/secrets.ts`) also change the rules. Unlike other seeds, each gives a new random run every time. `UNSUBSCRIBE`: enemies send no
  pushback. `NOTED WITH THANKS`: nothing can hurt you. `RUN`: one life, 20% faster, and bosses give a bomb instead of a life. `EMAIL STORM`: you
  never stop firing. `ON MUTE`: you can't fire and are offered no weapons or upgrades, but each wave, and each of a boss's shield bars, is gone after 20
  seconds. Enemies and bosses move and fire 20% faster, and their bullets fly 20% faster. A shield's name, such as `LEVERAGE`: every Plain shield is that one instead, from level 1. Some are in bold in the inbox's other
  emails, written `**like this**` in `src/ui/inbox.ts`.
- **Skins** (`src/run/skins.ts`): some secret seeds only change how the game looks. Typing one starts a run in its skin and unlocks it in that browser;
  the main menu then has a skin picker, for runs, the daily challenge and practice alike. `PAPER TRAIL`: longer, brighter light trails. `BUBBLE TEA`: enemies are cups of bubble tea and plain bullets are
  bubbles. `PIVOT TABLES`: enemies are spreadsheets and plain bullets are pie charts. Sizes and colours stay the same, and bullets with a mark or shape of their own look as usual.
- **Daily challenge**: one seed a day (midnight in Singapore), retries allowed, on Office Hours from Monday to Wednesday, Overtime on
  Thursday and Friday, and Burnout at the weekend (`src/run/daily.ts`). The day's best
  score is kept in this browser; there is no leaderboard yet. A run with god mode, a debug key or a speed trial doesn't count.
- **Practice**: any swarm, squad or boss pattern, over and over, with up to three weapons of your choice (level 1) and, for swarms and squads, a
  shield. Hits are only counted, and bombs don't run out (`src/stage/drills.ts`).

In a **run**: choose Ping, Broadcast or Payload as your first weapon, then play the intro, three
of the seven departments (random each run) and the final boss. Waves are random, mostly a swarm with or without a squad, and about 1 in 5 only squads, two of them or one with a random weapon's attack on top of its own (`src/enemies/weaponPatterns.ts`) (never with Synergy or Alignment as the main shield, which need a swarm): Procurement is
difficulty 2 on the 1–7 scale and each department one more than the level before, but the first two waves of the run and each wave that introduces a shield are one easier (`WAVE_DIFFICULTY` in `src/run/run.ts`; the harder difficulties add to it), and a level's waves use only shields introduced so far. A run is paced for 20 to 25 minutes: every wave of a section has the same total shield, whatever enemies it draws (but Resilience and Synergy shields are 15% smaller, for the healing and the protection), and leftovers fly off after 30 to 45 seconds (`PACE` in `src/stage/levels.ts`; the bosses' bars are in `src/stage/bosses.ts`). Each level ends in a boss, on its own: a department's wears
its featured shield, and each fight draws three of its signature moves at random, one for each shield bar. It can't be hurt for the first 5 seconds of each bar, while the move gets going. After each section (not in the boss), choose one
of three cards: a weapon (a new one, up to 3, or a level up,
+20% damage, up to level 3, for one you carry), or a game upgrade:

| Upgrade | Levels | What it does |
|---|---|---|
| Out of office | 3 | 10% of hits make no echo |
| Slow reply | 3 | echoes 8% slower |
| Focus time | 3 | +15% damage while you stay still (after a sixth of a second) |
| Hot-desking | 3 | +10% damage while you keep moving |
| Spam filter | 3 | 10% of echo bullets never appear |
| Face to face | 1 | +40% damage within 60 px of the shield you hit, fading to nothing at 300 px |
| Behind their back | 1 | +40% damage to enemies below you |
| Strongly worded email | 1 | +20% damage and shots 25% bigger, but so are their echoes |
| Work-life balance | 1 | echoes 25% slower, but -10% damage |
| Multitasking | 1 | +20% damage for 4 seconds after you switch to a weapon that you had put away for at least 4 (offered once you carry two). The bars in the weapon slots show the bonus running out, and the others getting ready |
| Reorg | - | swaps a level 1 weapon for a random one you don't carry, at level 3 (offered only while you have a level 1 weapon) |

Damage bonuses add up, each a share of the weapon's base damage.

Practice against a single shield type, with no enemy attacks (only your own shots come back):
`http://localhost:5173/?practice=blitz` (or any shield id: `plain`, `alignment`, `leverage`,
`granularity`, `resilience`, `disruption`, `synergy`).

To preview random waves, open `http://localhost:5173/?waves=4&shields=leverage,synergy`: the
difficulty (1–7) and the special shields allowed (none = all Plain). Either can be `random`. `?swarm=patrol` shows a single swarm
(`v`, `conga`, `pincer`, `block`, `cloud`, `escalator`, `ripple`, `wheel`, `typewriter`, `invaders`, `carousel`, `undertow`, `patrol`,
`crossroads`, `tide`, `divers`, `net`, `whirlpool`, `siege`, `avalanche`, `flyby`), and `?swarm=all` every one in turn, easiest first. `?waves=4&swarm=none` shows only waves without a swarm. `?squad=all` shows every squad in turn, easiest first, `?squad=lawyer` only one; add `&swarm=v` to see it with a swarm, or `&pattern=spam` (any weapon, or `all`) to see it with that weapon's attack on top. `N` skips to the next wave (with F3 on).

To preview bosses, open `?boss=all` (every one in turn) or `?boss=legal` (a department, `intro` for Procurement or `boss` for the
Director); add a move, `?boss=legal&move=fine-print`, to see only that one, and `&level=3` (1 to 5) to see it at that
level. Only Finance's have levels so far, and Sustainability's Carbon Footprint, Biophilic Design, Greenwashing and Circularity: `?boss=finance&move=profit-margin&level=5`.

To start a run at a later level, open `?level=4` (2 to 5, the Director): you get random cards for the levels before it, all but the
last, which you choose, and a life for each boss. Add `&cards=multitasking,stronglyWorded` to be sure to have those upgrades (ids in `run.ts`).

To try other speeds, open `?bullets=100&pushback=40`: enemies' own bullets at 100% of the speeds in their patterns (80 is usual, `ENEMY_PACE` in `config.ts`; the same paths, only
faster; lasers and how often enemies fire don't change), and pushback at 40% of its shot's speed (30 is usual). It works for a run, and with any
preview: `?boss=all&bullets=100&pushback=40`. The menu says when a trial is on.

To see bullets that fire bullets (sprinklers, mines, cluster shells), open
http://localhost:5173/?demo=emitters.

## Controls

Arrows/WASD move · **Shift** focus (slow, shows hitbox) · **Z** fire · **X** bomb · **1–3** or **Q/E** weapon (1–7 in the sandbox) · **1–3** choose a card ·
**P** pause (then **Q** for the main menu) · **M** mute · **F3** debug overlay

Touching an enemy costs a life, like a bullet (not while you are invulnerable, or once it is flying away).

You start a run with 3 **lives**. Beating Procurement's boss or a department's boss gives you one more, with no limit
(the Director's ends the run).

You start with 3 **bombs**, and losing a life refills them to 3. A bomb clears every enemy bullet and echo on
screen and makes you invulnerable for 1.5 seconds; it does no damage. Pressing it with nothing to clear doesn't use it up.

**Score**: 10 points for each point of shield drained (not again for what a Resilience shield heals, on itself or others) and some for every enemy destroyed, plus bonuses (`src/run/scoring.ts`), where the stage is 1 for Procurement up to 5 for the Director:

- *Perfect wave*: 500 × the stage for losing no life and using no bomb.
- *Perfect shield*: the same for each of a boss's shield bars.
- *Speed*: 25 × the stage for each second left on the wave's clock (its time limit; a boss has a clock just for this), if every enemy was destroyed.
- *Lives left*: 5000 each once the run is approved.

Game over shows a random tip from `src/run/tips.ts`.

On a phone (portrait), a strip under the game has your weapons and the bomb in a 2 × 2 square on the left, and a move pad on the
right. Press and hold a weapon to fire it (that also switches to it); drag on the right, or anywhere
else, to move without firing. The ship moves as far as your finger does, so your finger never
covers it. Tap to start, **II** (right of the weapon buttons) to pause. There is no focus on touch screens.
When the game is drawn small (phones, small windows), its text is drawn larger to stay readable. On narrow screens the mail
window is hidden and the emails pop up over the game instead: yours, then the reply.

Debug overlay keys: `B` spawn 2,500 bullets · `G` god mode (hits cost nothing, but still flash, sound and are counted at the top) · `N` kill current wave

Sandbox (`?sandbox`): `,` `.` shield · `F` formation (single, then each swarm) · `-` `=` Blitz threshold (2–24; one ring
per 4 damage, and laser lances scale with it) · `R` reset · `G` god mode

## Code map

- `src/game.ts`: game states, the tick, collisions, effects hooks
- `src/bullets/`: one pooled `Bullet` type for player, enemy and reflected shots; motion;
  emitters (`emitter.ts`), which let any bullet fire bullets of its own (rings, aimed fans, nested splits);
  shot types (`shots.ts`), which hold each player shot's stats and how it comes back (single or fan)
- `src/weapons/weapons.ts`: weapon data and fire functions
- `src/shields/shields.ts`: shield types; each `onHit` turns a player bullet into what comes back
- `src/enemies/`: enemies, movers, boss phases (`enemy.ts`); attack patterns as generator scripts (`patterns.ts`); each boss's pool of signature moves (`bossMoves.ts`)
- `src/ui/`: the desktop around the game (`desktop.css`), the mail client (`mail.ts`), which follows the run through game events, and the choice dialog (`choice.ts`, icons in `icons.ts`)
- `src/ui/menu.ts`: the main menu, and the way back to it
- `src/core/seed.ts`: seeds: each part of a run has a random stream of its own, so how you play doesn't change what comes next
- `src/run/scoring.ts`: the bonuses for perfect waves, speed and lives left
- `src/run/run.ts`: the run: route, cards, weapon levels and upgrades (pure logic)
- `src/stage/`: the run's levels (`levels.ts`), their bosses (`bosses.ts`), the random wave picker
  (`waves.ts`), practice (`drills.ts`), and what it draws from: the swarms (`swarms.ts`) and squads (`squads.ts`), both rated, and what builds them (`kit.ts`)
- `src/render/`: Pixi views (batched particle bullets, enemies, HUD, effects). The neon look:
  `gridField.ts` (the spreadsheet background's springs) and `gridView.ts` (its drawing), `trails.ts` (the faint light trails), `bloom.ts` (the glow under
  enemies, effects and the ship), and `neon()` in `shapes.ts` (a glowing line). Bullets have a fixed glow instead, so they stay sharp.
  Bullets are painted once (`lookStamps.ts`) and only placed each frame (`bulletView.ts`), bigger ones underneath (`drawOrder.ts`)
- `src/audio/sfx.ts`: sound effects synthesised at startup (no audio files)

Tuning lives in the data: shot types in `shots.ts`, shield constants (`LEVERAGE_*`, `BLITZ_*`,
`REFLECT_*`), the swarms' shapes and firing patterns in `formations.ts`, the squads in `squads.ts`, and their special bullets in
`squadPatterns.ts`.

import { describe, expect, it } from 'vitest';
import { applySpec, type Bullet } from '../src/bullets/bullet';
import { growLance, steerToward, stepBullet } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import { H } from '../src/config';
import { launchShot, SHOTS, spawnImpact, tickFuse } from '../src/bullets/shots';
import { Rng } from '../src/core/rng';
import { advancePhase, createEnemy, enterHover, healNearby, HEALING_RANGE, SYNERGY_RANGE, updateTethers } from '../src/enemies/enemy';
import {
  LEVERAGE,
  LEVERAGE_SIZE,
  BLITZ,
  BLITZ_COUNT,
  BLITZ_RING_GAP,
  BLITZ_THRESHOLD,
  BLITZ_WAVE_JITTER,
  beamHit,
  hitShield,
  burstLanceLength,
  burstRings,
  finalBurst,
  shieldSize,
  RESILIENCE,
  HOME_EXACT,
  HOME_FAN_REACH,
  SYNERGY,
  PLAIN,
  ALIGNMENT,
  copyEcho,
  DISRUPTION,
  DISRUPTION_SPEED,
  GRANULARITY,
  GRANULARITY_COUNT,
  GRANULARITY_PACE,
  GRANULARITY_SPEED,
  GRANULARITY_SPREAD,
  REFLECT_SPEED_SCALE,
  REFLECT_SPREAD,
  makeShield,
  scoringDamage,
  tickShield,
  reflectSpeed,
  BLITZ_SPEED,
  type ShieldCtx,
} from '../src/shields/shields';
import { DRAFT, SPAM, PING, PAYLOAD, CHASER, BROADCAST, type WeaponDef } from '../src/weapons/weapons';

/** Rings in a burst at the default threshold. */
const BLITZ_RINGS = burstRings(BLITZ_THRESHOLD);
const CX = 100;
const CY = 100;

/** The player, well below the shield and off to one side. */
const PLAYER_POS = { x: 160, y: 500 };

/** Jitter is off by default so shapes can be checked exactly; tests that need it pass it in. */
function setup(seed = 1) {
  const pool = new BulletPool(256);
  const ctx: ShieldCtx = { pool, rng: new Rng(seed), target: { ...PLAYER_POS } };
  return { pool, ctx };
}

/** A plain reflection's speed for this shot type. */
function echoSpeed(t: 'ping' | 'broadcast'): number {
  return reflectSpeed(SHOTS[t].spec.speed);
}

/** Angle between the bullet's heading and the line from the bullet to the player. */
function aimError(b: Bullet, target: { x: number; y: number }): number {
  const heading = Math.atan2(b.vy, b.vx);
  const toTarget = Math.atan2(target.y - b.y, target.x - b.x);
  return Math.abs(Math.atan2(Math.sin(heading - toTarget), Math.cos(heading - toTarget)));
}

/** A player shot from `w`, already touching the shield from below. */
function shot(pool: BulletPool, w: WeaponDef, angle = -Math.PI / 2): Bullet {
  const b = pool.alloc()!;
  applySpec(b, w.bullet, angle);
  b.faction = 'player';
  launchShot(b, SHOTS[w.shot]);
  b.x = CX + 5;
  b.y = CY + 20;
  return b;
}

describe('alignment shield', () => {
  it('drains by power and sends the shot back at the player as an enemy bullet', () => {
    const { pool, ctx } = setup();
    const s = makeShield('plain', 40, 22);
    const b = shot(pool, PING, -Math.PI / 2 + 0.2);
    expect(PLAIN.onHit(s, b, CX, CY, ctx)).toBe('reflect');
    expect(s.value).toBe(40 - PING.bullet.power);
    expect(b.alive).toBe(true);
    expect(b.faction).toBe('enemy');
    expect(b.reflected).toBe(true);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    expect(b.speed()).toBeCloseTo(echoSpeed('ping'));
    expect(b.radius).toBe(PING.bullet.radius);
    // Placed just outside the shield, on the side facing the player.
    expect(Math.hypot(b.x - CX, b.y - CY)).toBeGreaterThan(s.radius + b.radius);
    expect(b.y).toBeGreaterThan(CY);
    expect(pool.reflectedCount).toBe(1);
  });

  it('aims at the player wherever they are, so standing still is never safe', () => {
    // The original bug: twin Ping streams 9 px either side of a still player came
    // straight back down their own columns and always missed.
    for (const target of [{ x: 100, y: 500 }, { x: 20, y: 300 }, { x: 260, y: 140 }]) {
      const { pool, ctx } = setup();
      ctx.target = target;
      const b = shot(pool, PING);
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      expect(aimError(b, target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    }
  });

  it('spreads reflections around the player rather than in one exact line', () => {
    const { pool, ctx } = setup(7);
    const s = makeShield('plain', 400, 22);
    const errors: number[] = [];
    for (let i = 0; i < 40; i++) {
      const b = shot(pool, PING);
      PLAIN.onHit(s, b, CX, CY, ctx);
      errors.push(aimError(b, ctx.target));
    }
    expect(Math.max(...errors)).toBeGreaterThan(REFLECT_SPREAD / 2);
    expect(Math.max(...errors)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it('reflects every hit, with no cooldown between them', () => {
    const { pool, ctx } = setup();
    const s = makeShield('plain', 40, 22);
    for (let i = 0; i < 5; i++) expect(PLAIN.onHit(s, shot(pool, PING), CX, CY, ctx)).toBe('reflect');
    expect(pool.reflectedCount).toBe(5);
    expect(s.value).toBeCloseTo(40 - 5 * PING.bullet.power);
  });

  it('sends every weapon back slower than it went out, within the speed limits', () => {
    for (const w of [PING, PAYLOAD]) {
      const { pool, ctx } = setup();
      const b = shot(pool, w);
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      expect(b.speed()).toBeLessThanOrEqual(w.bullet.speed);
      expect(b.speed()).toBeLessThanOrEqual(3.75);
      expect(b.speed()).toBeGreaterThanOrEqual(1.5 - 1e-9);
    }
  });

});

describe('echo fans', () => {
  it('Granularity sends any shot back as a fan centred on the player', () => {
    const { pool, ctx } = setup();
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, PING), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    expect(echoes).toHaveLength(GRANULARITY_COUNT);
    expect(pool.reflectedCount).toBe(GRANULARITY_COUNT);
    echoes.sort((a, b) => Math.atan2(a.vy, a.vx) - Math.atan2(b.vy, b.vx));
    // The middle bullet stays in the middle share of the fan, which is aimed at the player within the usual wobble.
    expect(aimError(echoes[(GRANULARITY_COUNT - 1) / 2], ctx.target)).toBeLessThanOrEqual(
      REFLECT_SPREAD + GRANULARITY_SPREAD / GRANULARITY_COUNT / 2 + 1e-9,
    );
    for (const b of echoes) expect(b.faction).toBe('enemy');
  });

  it('every weapon\'s shot comes back from a Plain shield as one bullet', () => {
    for (const w of [PING, BROADCAST, PAYLOAD, CHASER, DRAFT, SPAM]) {
      const { pool, ctx } = setup();
      PLAIN.onHit(makeShield('plain', 40, 22), shot(pool, w), CX, CY, ctx);
      expect(pool.count, w.name).toBe(1);
    }
  });

  it("Broadcast's sprays wide of the player, both ways; Ping's hardly at all", () => {
    const errors = (w: WeaponDef) =>
      Array.from({ length: 60 }, (_, seed) => {
        const { pool, ctx } = setup(seed + 1);
        PLAIN.onHit(makeShield('plain', 40, 22), shot(pool, w), CX, CY, ctx);
        return aimError(pool.active[0], ctx.target);
      });
    const widest = SHOTS.broadcast.echoSpread!;
    expect(Math.max(...errors(BROADCAST))).toBeLessThanOrEqual(widest + 1e-9);
    expect(Math.max(...errors(BROADCAST))).toBeGreaterThan(widest * 0.8);
    expect(errors(BROADCAST).filter((e) => e > REFLECT_SPREAD).length).toBeGreaterThan(30);
    expect(Math.max(...errors(PING))).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it("Broadcast's bullets are 20% bigger than Ping's, in a volley, as echoes and in Blitz rings", () => {
    const sizes = (w: WeaponDef) => {
      const fired = new BulletPool(8);
      w.fire({ x: CX, y: CY, focus: false, pool: fired });
      const plain = setup();
      PLAIN.onHit(makeShield('plain', 40, 22), shot(plain.pool, w), CX, CY, plain.ctx);
      const blitz = setup();
      const s = makeShield('blitz', 100, 22);
      s.charge = BLITZ_THRESHOLD - 0.01;
      BLITZ.onHit(s, shot(blitz.pool, w), CX, CY, blitz.ctx);
      return [fired, plain.pool, blitz.pool].map((p) => p.active[0].radius);
    };
    const ping = sizes(PING);
    sizes(BROADCAST).forEach((r, i) => expect(r).toBeCloseTo(ping[i] * 1.2));
  });

  it('Leverage amplifies it', () => {
    const { pool, ctx } = setup();
    LEVERAGE.onHit(makeShield('leverage', 40, 22), shot(pool, BROADCAST), CX, CY, ctx);
    const [b] = pool.active;
    expect(b.amplified).toBe(true);
    expect(b.radius).toBeCloseTo(BROADCAST.bullet.radius * LEVERAGE_SIZE);
    expect(b.speed()).toBeGreaterThan(echoSpeed('broadcast'));
  });
});

describe('waves keep their shape', () => {
  it('each burst ring bullet leaves exactly along its spoke', () => {
    const { pool, ctx } = setup(5);
    const s = makeShield('blitz', 100, 22);
    s.charge = BLITZ_THRESHOLD - 0.01;
    BLITZ.onHit(s, shot(pool, PING), CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT);
    for (const b of pool.active.slice(0, pool.count)) {
      const spoke = Math.atan2(b.y - CY, b.x - CX);
      const a = Math.atan2(b.vy, b.vx);
      expect(Math.abs(Math.atan2(Math.sin(a - spoke), Math.cos(a - spoke)))).toBeLessThan(1e-9);
    }
  });

  it('Blitz waves after the first turn by a random bit, each keeping its shape', () => {
    const offsets = new Set<number>();
    for (let seed = 1; seed <= 8; seed++) {
      const { pool, ctx } = setup(seed);
      const s = makeShield('blitz', 100, 22);
      s.charge = BLITZ_THRESHOLD - 0.01;
      BLITZ.onHit(s, shot(pool, PING), CX, CY, ctx);
      const first = Math.atan2(pool.active[0].vy, pool.active[0].vx);
      const before = pool.count;
      while (pool.count === before) tickShield(s, CX, CY, ctx);
      const wave = pool.active.slice(before, pool.count).map((b) => Math.atan2(b.vy, b.vx));
      const step = (Math.PI * 2) / BLITZ_COUNT;
      // Evenly spaced within the wave...
      for (const a of wave) {
        const rel = (a - wave[0]) / step;
        expect(Math.abs(rel - Math.round(rel))).toBeLessThan(1e-6);
      }
      // ...turned half a spoke from the first wave, give or take the jitter.
      let d = (((wave[0] - first - step / 2) % step) + step * 1.5) % step - step / 2;
      expect(Math.abs(d)).toBeLessThanOrEqual(BLITZ_WAVE_JITTER + 1e-9);
      offsets.add(Math.round(d * 1000));
    }
    expect(offsets.size).toBeGreaterThan(3);
  });
});

describe('leverage shield', () => {
  it('reflects the shot bigger and faster', () => {
    const { pool, ctx } = setup();
    const s = makeShield('leverage', 40, 22);
    const b = shot(pool, PING);
    expect(LEVERAGE.onHit(s, b, CX, CY, ctx)).toBe('reflect');
    expect(b.radius).toBeCloseTo(PING.bullet.radius * LEVERAGE_SIZE);
    expect(b.speed()).toBeGreaterThan(echoSpeed('ping'));
    expect(b.speed()).toBeLessThan(PING.bullet.speed);
    expect(b.amplified).toBe(true);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it('caps the amplified size', () => {
    const { pool, ctx } = setup();
    const s = makeShield('leverage', 40, 22);
    const b = shot(pool, PAYLOAD);
    b.radius = 40;
    LEVERAGE.onHit(s, b, CX, CY, ctx);
    expect(b.radius).toBeLessThanOrEqual(26);
  });
});

describe('blitz shield', () => {
  it('absorbs shots until the threshold, then fires a ring', () => {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22);
    const hitsToBurst = Math.ceil(BLITZ_THRESHOLD / PING.bullet.power);
    for (let i = 0; i < hitsToBurst - 1; i++) {
      expect(BLITZ.onHit(s, shot(pool, PING), CX, CY, ctx)).toBe('absorb');
    }
    expect(pool.count).toBe(0);
    expect(BLITZ.onHit(s, shot(pool, PING), CX, CY, ctx)).toBe('burst');
    expect(pool.count).toBe(BLITZ_COUNT);
    expect(pool.reflectedCount).toBe(BLITZ_COUNT);
    expect(pool.active.slice(0, pool.count).every((b) => b.faction === 'enemy')).toBe(true);
  });

  it('follows the first ring with more rings in quick succession, each turned to cover the gaps', () => {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22);
    s.charge = BLITZ_THRESHOLD - 0.01;
    BLITZ.onHit(s, shot(pool, PING), CX, CY, ctx);
    const live = () => new Set(pool.active.slice(0, pool.count));
    const firstRing = live();
    for (let t = 0; t < BLITZ_RING_GAP - 1; t++) tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT); // not yet
    tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT * 2);
    // Every bullet of the second ring sits about half a gap round from the first
    // ring's (give or take the wave jitter), so it covers the gaps.
    const step = (Math.PI * 2) / BLITZ_COUNT;
    const base = Math.atan2([...firstRing][0].vy, [...firstRing][0].vx);
    for (const b of live()) {
      if (firstRing.has(b)) continue;
      const off = (((Math.atan2(b.vy, b.vx) - base) % step) + step) % step;
      expect(Math.abs(off - step / 2)).toBeLessThanOrEqual(BLITZ_WAVE_JITTER + 1e-9);
    }
    for (let t = 0; t < BLITZ_RING_GAP * BLITZ_RINGS; t++) tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT * BLITZ_RINGS);
    expect(s.bursts).toHaveLength(0);
  });

  it('builds the ring from the shot type that triggered it', () => {
    const ring = (w: WeaponDef) => {
      const { pool, ctx } = setup();
      const s = makeShield('blitz', 100, 22);
      s.charge = BLITZ_THRESHOLD - 0.01;
      BLITZ.onHit(s, shot(pool, w), CX, CY, ctx);
      return pool.active.slice(0, pool.count);
    };
    const orbRing = ring(PAYLOAD);
    const needleRing = ring(PING);
    expect(orbRing[0].radius).toBeGreaterThan(needleRing[0].radius);
    expect(orbRing[0].speed()).toBeLessThan(needleRing[0].speed());
    expect(orbRing[0].motion).toBe('sine');
  });
});

describe('boss phases', () => {
  it('switches shield type, refills and locks, then reports death at the end', () => {
    const e = createEnemy({
      kind: 'boss',
      phases: [
        { shield: 'plain', max: 10 },
        { shield: 'blitz', max: 24 },
      ],
      move: enterHover(0, 0),
    });
    e.shield.value = 0;
    expect(advancePhase(e)).toBe(true);
    expect(e.shield.type).toBe('blitz');
    expect(e.shield.value).toBe(24);
    expect(e.shield.locked).toBeGreaterThan(0);
    expect(e.shield.bursts).toHaveLength(0);

    const { pool, ctx } = setup();
    const b = shot(pool, PING);
    expect(BLITZ.onHit(e.shield, b, CX, CY, ctx)).toBe('locked');
    expect(e.shield.value).toBe(24);
    expect(advancePhase(e)).toBe(false);
  });
});

describe('new shot type echoes', () => {
  it('a seeker echo stops chasing enemies and homes on the player instead', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, CHASER);
    expect(b.turnRadius).toBe(SHOTS.chaser.homing!.turnRadius);
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.turnRadius).toBe(SHOTS.chaser.echoHoming!.turnRadius);
    expect(b.homeDist).toBe(SHOTS.chaser.echoHoming!.dist);
  });

  it('other echoes do not home', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PING);
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.homeDist).toBe(0);
  });

  it('a saved draft that an enemy flies into comes back like any shot', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, DRAFT);
    b.hold = Infinity;
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.hold).toBe(0);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it('every echo flies at 30% of the speed of its shot', () => {
    for (const w of [PING, BROADCAST, PAYLOAD, CHASER, DRAFT, SPAM]) {
      const { pool, ctx } = setup();
      const b = shot(pool, w);
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      expect(b.speed()).toBeCloseTo(0.3 * w.bullet.speed);
    }
  });

  it('Draft echoes are aimed more loosely than others, so a wave is wider than a sidestep', () => {
    const errors: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const { pool, ctx } = setup(seed);
      const b = shot(pool, DRAFT);
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      errors.push(aimError(b, ctx.target));
    }
    expect(Math.max(...errors)).toBeGreaterThan(2 * REFLECT_SPREAD);
    expect(Math.max(...errors)).toBeLessThanOrEqual(SHOTS.draft.echoSpread! + 1e-9);
  });

  it('a cluster shell bursts on impact into fragments that fly outward for half the screen', () => {
    const { pool } = setup();
    const impact = SHOTS.spam.impact!;
    // Shell hit the bottom of the shield.
    spawnImpact(pool, impact, CX, CY, 22, CX, CY + 22);
    expect(pool.count).toBe(impact.count);
    for (const f of pool.active.slice(0, pool.count)) {
      expect(f.faction).toBe('player');
      expect(f.shot).toBeNull(); // fragments don't burst again
      expect(Math.abs(f.life * f.speed() - H / 2)).toBeLessThan(f.speed());
      expect(Math.hypot(f.x - CX, f.y - CY)).toBeGreaterThan(22); // outside the shield
      // Moving away from the shield, never back into it.
      expect((f.x - CX) * f.vx + (f.y - CY) * f.vy).toBeGreaterThan(0);
    }
    // Fanned around straight down (the outward direction), not a full ring.
    const out = Math.PI / 2;
    const rel = pool.active
      .slice(0, pool.count)
      .map((f) => Math.atan2(Math.sin(Math.atan2(f.vy, f.vx) - out), Math.cos(Math.atan2(f.vy, f.vx) - out)));
    expect(Math.max(...rel) - Math.min(...rel)).toBeCloseTo(impact.arc);
  });

  it('fragments drain shields but are soaked up, never reflected', () => {
    const { pool, ctx } = setup();
    spawnImpact(pool, SHOTS.spam.impact!, CX, CY + 60, 22, CX, CY + 82);
    const before = pool.count;
    const f = pool.active[0];
    expect(f.drainOnly).toBe(true);
    const s = makeShield('plain', 40, 22);
    expect(hitShield(s, f, CX, CY, ctx)).toBe('absorb');
    expect(s.value).toBeCloseTo(40 - SHOTS.spam.impact!.power);
    expect(pool.count).toBe(before - 1);
    expect(pool.active.slice(0, pool.count).some((b) => b.faction === 'enemy')).toBe(false);
  });

  it('a cluster shell itself comes back as a single echo', () => {
    const { pool, ctx } = setup();
    PLAIN.onHit(makeShield('plain', 40, 22), shot(pool, SPAM), CX, CY, ctx);
    expect(pool.count).toBe(1);
  });

  it('a cluster echo goes back the way the shell came, and may wrap off the top once', () => {
    const { pool, ctx } = setup();
    // A shell falling from the top (after its wrap) hits the shield from above.
    const b = shot(pool, SPAM, Math.PI / 2);
    b.y = CY - 20;
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.vy).toBeLessThan(0);
    expect(Math.abs(Math.atan2(b.vy, b.vx) + Math.PI / 2)).toBeLessThan(REFLECT_SPREAD + 1e-9);
    expect(b.y).toBeLessThan(CY);
    expect(b.wraps).toBe(1);
  });

  it('a Disruption cluster echo goes straight on through, at you, with no wrap', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, SPAM, Math.PI / 2);
    b.y = CY - 20;
    DISRUPTION.onHit(makeShield('disruption', 40, 22), b, CX, CY, ctx);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.y).toBeGreaterThan(CY);
    // Disruption's top wrap never fires on a falling bullet, and the bottom wrap is gone.
  });
});

describe('laser contact', () => {
  it('drains the shield each tick', () => {
    const { ctx } = setup();
    const s = makeShield('plain', 10, 22);
    for (let i = 0; i < 10; i++) beamHit(s, 0.5, CX, CY, ctx);
    expect(s.value).toBeCloseTo(5);
  });

  it('does nothing to a locked shield', () => {
    const { ctx } = setup();
    const s = makeShield('plain', 10, 22);
    s.locked = 5;
    expect(beamHit(s, 0.5, CX, CY, ctx)).toBe('locked');
    expect(s.value).toBe(10);
  });

  it('charges a burst shield, which bursts into rings of laser dots', () => {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22);
    let result = '';
    for (let i = 0; i < 100 && result !== 'burst'; i++) result = beamHit(s, 0.5, CX, CY, ctx);
    expect(result).toBe('burst');
    expect(pool.count).toBe(BLITZ_COUNT);
    expect(pool.active[0].shot).toBe('stream');
  });

  it('a laser-triggered burst fires rings of lances as long as its threshold says', () => {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22);
    s.charge = BLITZ_THRESHOLD - 0.1;
    expect(beamHit(s, 0.5, CX, CY, ctx)).toBe('burst');
    const ring = pool.active.slice(0, pool.count);
    expect(ring).toHaveLength(BLITZ_COUNT);
    const len = burstLanceLength(BLITZ_THRESHOLD);
    expect(len).toBeCloseTo(160);
    for (const l of ring) {
      // Starts as a stub, growing to the full length.
      expect(l.length).toBe(1);
      expect(l.growTo).toBeCloseTo(len);
    }
    // Grows by its speed each tick with its tail fixed at the shield's edge, then stops.
    const l = ring[0];
    const tail = () => Math.hypot(l.x - (l.vx / l.speed()) * l.length - CX, l.y - (l.vy / l.speed()) * l.length - CY);
    const start = tail();
    for (let t = 0; t < 100; t++) {
      stepBullet(l);
      growLance(l);
      if (l.growTo > 0) expect(tail()).toBeCloseTo(start, 5);
    }
    expect(l.length).toBeCloseTo(len);
    expect(l.growTo).toBe(0);
  });

  it('lance length is proportional to the threshold, within the echo lance limits', () => {
    expect(burstLanceLength(12)).toBeCloseTo(1.5 * burstLanceLength(8));
    expect(burstLanceLength(4)).toBe(SHOTS.stream.beam!.echoMin);
    expect(burstLanceLength(16)).toBe(SHOTS.stream.beam!.echoMax);
    expect(burstLanceLength(24)).toBe(SHOTS.stream.beam!.echoMax);
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22, 4);
    s.charge = 3.9;
    beamHit(s, 0.5, CX, CY, ctx);
    expect(pool.active[0].growTo).toBeCloseTo(burstLanceLength(4));
  });

  it('a lance reflects like any shot and keeps its length', () => {
    const { pool, ctx } = setup();
    const b = pool.alloc()!;
    applySpec(b, SHOTS.stream.spec, -Math.PI / 2);
    b.faction = 'player';
    b.shot = 'stream';
    b.length = 120;
    b.x = CX;
    b.y = CY;
    LEVERAGE.onHit(makeShield('leverage', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.length).toBe(120);
    expect(aimError(b, ctx.target)).toBeLessThan(1e-9);
  });

  it('laser echoes have no spread, whatever the seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { pool, ctx } = setup(seed);
      const b = pool.alloc()!;
      applySpec(b, SHOTS.stream.spec, -Math.PI / 2);
      b.faction = 'player';
      b.shot = 'stream';
      b.x = CX;
      b.y = CY;
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      expect(aimError(b, ctx.target)).toBeLessThan(1e-9);
    }
  });

  it('laser Blitz rings are evenly spaced', () => {
    const { pool, ctx } = setup(3);
    const s = makeShield('blitz', 100, 22);
    for (let i = 0; i < 100 && beamHit(s, 0.5, CX, CY, ctx) !== 'burst'; i++);
    const angles = pool.active.slice(0, pool.count).map((b) => Math.atan2(b.vy, b.vx));
    const step = (Math.PI * 2) / BLITZ_COUNT;
    for (const a of angles) {
      const rel = (a - angles[0]) / step;
      expect(Math.abs(rel - Math.round(rel))).toBeLessThan(1e-6);
    }
  });
});

describe('granularity shield', () => {
  it('sends each shot back as many slow bullets fanned at the player', () => {
    const { pool, ctx } = setup();
    const s = makeShield('granularity', 40, 22);
    GRANULARITY.onHit(s, shot(pool, PING), CX, CY, ctx);
    expect(pool.count).toBe(GRANULARITY_COUNT);
    for (const b of pool.active.slice(0, pool.count)) {
      expect(b.faction).toBe('enemy');
      expect(b.vy).toBeGreaterThan(0); // toward the player, below
    }
  });

  it('each at its own angle and speed, one in each share of the fan, whatever the seed', () => {
    const share = GRANULARITY_SPREAD / GRANULARITY_COUNT;
    const gaps = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const { pool, ctx } = setup(seed);
      GRANULARITY.onHit(makeShield('granularity', 400, 22), shot(pool, PING), CX, CY, ctx);
      const echoes = pool.active.slice(0, pool.count);
      const angles = echoes.map((e) => Math.atan2(e.vy, e.vx));
      for (let i = 1; i < angles.length; i++) {
        expect(angles[i] - angles[i - 1]).toBeGreaterThan(0);
        expect(angles[i] - angles[i - 1]).toBeLessThan(2 * share);
      }
      expect(angles[angles.length - 1] - angles[0]).toBeLessThanOrEqual(GRANULARITY_SPREAD);
      const usual = echoSpeed('ping') * GRANULARITY_SPEED;
      for (const e of echoes) expect(Math.abs(e.speed() / usual - 1)).toBeLessThanOrEqual(GRANULARITY_PACE + 1e-9);
      expect(new Set(echoes.map((e) => e.speed())).size).toBe(GRANULARITY_COUNT);
      gaps.add((angles[1] - angles[0]).toFixed(6));
    }
    expect(gaps.size).toBeGreaterThan(190);
  });

  it('a faster or slower one still weaves along the same path', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PAYLOAD);
    const path = [b.amp / b.speed(), b.freq / b.speed()];
    GRANULARITY.onHit(makeShield('granularity', 40, 22), b, CX, CY, ctx);
    for (const e of pool.active.slice(0, pool.count)) {
      expect(e.amp / e.speed()).toBeCloseTo(path[0], 9);
      expect(e.freq / e.speed()).toBeCloseTo(path[1], 9);
    }
  });

  it('fans any shot, a Broadcast pellet too', () => {
    const { pool, ctx } = setup();
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, BROADCAST), CX, CY, ctx);
    expect(pool.count).toBe(GRANULARITY_COUNT);
  });
});

describe('resilience shield', () => {
  const regen = RESILIENCE.regen!;

  it('reflects like a mirror', () => {
    const { pool, ctx } = setup();
    expect(RESILIENCE.onHit(makeShield('resilience', 40, 22), shot(pool, PING), CX, CY, ctx)).toBe('reflect');
    expect(pool.active[0].faction).toBe('enemy');
  });

  it('regenerates only after going unhit for its delay, and never past full', () => {
    const { pool, ctx } = setup();
    const s = makeShield('resilience', 40, 22);
    RESILIENCE.onHit(s, shot(pool, PAYLOAD), CX, CY, ctx);
    const hurt = s.value;
    for (let t = 0; t < regen.delay; t++) tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(hurt);
    for (let t = 0; t < 60; t++) tickShield(s, CX, CY, ctx);
    expect(s.value).toBeCloseTo(Math.min(40, hurt + 40 * regen.perSecond), 5);
    for (let t = 0; t < 6000; t++) tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(40);
  });

  it('a hit restarts the wait', () => {
    const { pool, ctx } = setup();
    const s = makeShield('resilience', 40, 22);
    for (let t = 0; t < regen.delay + 5; t++) tickShield(s, CX, CY, ctx);
    RESILIENCE.onHit(s, shot(pool, PING), CX, CY, ctx);
    const v = s.value;
    tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(v);
  });

  it('scores each point of shield once, however often it heals', () => {
    const { ctx } = setup();
    const s = makeShield('resilience', 40, 22);
    let scored = 0;
    const drain = (damage: number) => {
      const before = s.value;
      s.value = Math.max(0, s.value - damage);
      scored += scoringDamage(s, before - s.value);
      s.sinceHit = 0;
    };
    for (let i = 0; i < 5; i++) {
      drain(20);
      for (let t = 0; t < 600; t++) tickShield(s, CX, CY, ctx);
      expect(s.value).toBe(40);
      expect(scored).toBeCloseTo(20);
    }
    drain(40);
    expect(scored).toBeCloseTo(40);
  });

  describe('healing nearby enemies', () => {
    function enemyAt(shield: 'resilience' | 'plain', x: number, value = 10, kind: 'grunt' | 'boss' = 'grunt') {
      const e = createEnemy({ kind, phases: [{ shield, max: 100 }], move: enterHover(x, 100) });
      e.x = x;
      e.y = 100;
      e.shield.value = value;
      e.shield.sinceHit = regen.delay + 1;
      return e;
    }
    const second = (...enemies: ReturnType<typeof enemyAt>[]) => {
      for (let t = 0; t < 60; t++) healNearby(enemies);
    };

    it('gives those in range 5% of their shield a second, however many healers are near', () => {
      const near = enemyAt('plain', 100 + HEALING_RANGE - 5);
      const far = enemyAt('plain', 100 + HEALING_RANGE + 15);
      const healer = enemyAt('resilience', 100);
      second(healer, enemyAt('resilience', 90), near, far);
      expect(near.shield.value).toBeCloseTo(15);
      expect(near.healer).toBe(healer);
      expect(far.shield.value).toBe(10);
      expect(far.healer).toBeNull();
      // It heals itself in tickShield.
      expect(healer.shield.value).toBe(10);
    });

    it('waits until the neighbour has gone unhit, and never passes full or mends a broken shield', () => {
      const healer = enemyAt('resilience', 100);
      const hit = enemyAt('plain', 120);
      hit.shield.sinceHit = 0;
      const nearlyFull = enemyAt('plain', 130, 99);
      const broken = enemyAt('plain', 140, 0);
      second(healer, hit, nearlyFull, broken);
      expect(hit.shield.value).toBe(10);
      expect(nearlyFull.shield.value).toBe(100);
      expect(nearlyFull.healer).toBeNull();
      expect(broken.shield.value).toBe(0);
    });

    it('scores nothing for draining what was healed', () => {
      const e = enemyAt('plain', 120);
      second(enemyAt('resilience', 100), e);
      expect(scoringDamage(e.shield, 15)).toBeCloseTo(10);
    });

    it('stops with the healer, and bosses heal nobody', () => {
      const healer = enemyAt('resilience', 100);
      const e = enemyAt('plain', 120);
      healer.alive = false;
      second(healer, enemyAt('resilience', 110, 10, 'boss'), e);
      expect(e.shield.value).toBe(10);
    });
  });

  it('other shields do not regenerate', () => {
    const { pool, ctx } = setup();
    const s = makeShield('plain', 40, 22);
    PLAIN.onHit(s, shot(pool, PAYLOAD), CX, CY, ctx);
    const v = s.value;
    for (let t = 0; t < 600; t++) tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(v);
  });
});

describe('disruption shield', () => {
  it('sends the shot on upward through the shield, set to wrap once', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PING);
    DISRUPTION.onHit(makeShield('disruption', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.vy).toBeLessThan(0);
    expect(b.y).toBeLessThan(CY - 22); // placed above the shield
    expect(b.wraps).toBe(1);
    expect(b.sideWraps).toBe(1);
    expect(b.speed()).toBeCloseTo(echoSpeed('ping') * DISRUPTION_SPEED);
  });

  it('keeps an angled shot angled', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PING, -Math.PI / 2 + 0.5);
    DISRUPTION.onHit(makeShield('disruption', 40, 22), b, CX, CY, ctx);
    expect(b.vx).toBeGreaterThan(0);
  });
});

describe('synergy shield', () => {
  it('reflects like a mirror', () => {
    const { pool, ctx } = setup();
    const s = makeShield('synergy', 40, 22);
    const b = shot(pool, PAYLOAD);
    expect(SYNERGY.onHit(s, b, CX, CY, ctx)).toBe('reflect');
    expect(b.faction).toBe('enemy');
    expect(b.tint).toBe(SYNERGY.color);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    expect(s.value).toBe(40 - PAYLOAD.bullet.power);
  });

  function enemyAt(shield: 'synergy' | 'plain', x: number, y = 100) {
    const e = createEnemy({ phases: [{ shield, max: 10 }], move: enterHover(x, y) });
    e.x = x;
    e.y = y;
    return e;
  }

  it('protects other enemies in range, not out of range, and not other Synergy enemies', () => {
    const syn = enemyAt('synergy', 100);
    const near = enemyAt('plain', 100 + SYNERGY_RANGE - 5);
    const far = enemyAt('plain', 100 + SYNERGY_RANGE + 5);
    const otherSynergy = enemyAt('synergy', 100, 160); // near the first Synergy, but out of range of `far`
    updateTethers([syn, near, far, otherSynergy]);
    expect(near.tethered).toBe(true);
    expect(far.tethered).toBe(false);
    expect(syn.tethered).toBe(false);
    expect(otherSynergy.tethered).toBe(false);
  });

  it('stops protecting once it is gone', () => {
    const syn = enemyAt('synergy', 100);
    const near = enemyAt('plain', 150);
    updateTethers([syn, near]);
    expect(near.tethered).toBe(true);
    syn.alive = false;
    updateTethers([syn, near]);
    expect(near.tethered).toBe(false);
  });
});

describe('echoes replay the original flight, slower', () => {
  it('a Payload echo keeps the shape of its wobble', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PAYLOAD);
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    const k = b.speed() / PAYLOAD.bullet.speed;
    expect(b.freq).toBeCloseTo(PAYLOAD.bullet.freq! * k);
    // Sideways size of the wobble (amp / freq) is unchanged.
    expect(b.amp / b.freq).toBeCloseTo(PAYLOAD.bullet.amp! / PAYLOAD.bullet.freq!);
  });
});

describe('homing echoes', () => {
  const h = SHOTS.chaser.echoHoming!;

  it('a plain seeker echo uses the tuned homing as is', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, CHASER);
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.turnRadius).toBe(h.turnRadius);
    expect(b.homeDist).toBe(h.dist);
  });

  it('each homes on the player or on a random point around them, so a stream of them arrives spread out', () => {
    const { pool, ctx } = setup();
    const s = makeShield('plain', 1e6, 22);
    const echoes = Array.from({ length: 200 }, () => {
      const b = shot(pool, CHASER);
      PLAIN.onHit(s, b, CX, CY, ctx);
      return b;
    });
    const offs = echoes.map((e) => Math.hypot(e.homeDX, e.homeDY));
    const exact = offs.filter((d) => d === 0).length;
    expect(exact).toBeGreaterThan(200 * HOME_EXACT * 0.6);
    expect(exact).toBeLessThan(200 * HOME_EXACT * 1.4);
    expect(Math.max(...offs)).toBeLessThanOrEqual(h.scatter);
    expect(Math.max(...offs)).toBeGreaterThan(h.scatter * 0.9);
    const xs = echoes.map((e) => {
      while (e.y < PLAYER_POS.y) {
        steerToward(e, PLAYER_POS.x + e.homeDX, PLAYER_POS.y + e.homeDY);
        stepBullet(e);
      }
      return e.x - PLAYER_POS.x;
    });
    for (const side of [-1, 1]) expect(xs.filter((x) => x * side > 30).length).toBeGreaterThan(30);
  });

  it('every bullet of a Blitz ring homes on a point of its own', () => {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', 100, 22);
    s.charge = BLITZ_THRESHOLD - 0.01;
    BLITZ.onHit(s, shot(pool, CHASER), CX, CY, ctx);
    const points = pool.active.slice(0, pool.count).map((e) => `${e.homeDX},${e.homeDY}`);
    expect(points).toHaveLength(BLITZ_COUNT);
    expect(new Set(points).size).toBeGreaterThan(BLITZ_COUNT / 2);
  });

  it('slower Granularity echoes home along the same curve, over the same distance', () => {
    const { pool, ctx } = setup();
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, CHASER), CX, CY, ctx);
    for (const e of pool.active.slice(0, pool.count)) {
      const usual = CHASER.bullet.speed * REFLECT_SPEED_SCALE * GRANULARITY_SPEED;
      expect(Math.abs(e.speed() / usual - 1)).toBeLessThanOrEqual(GRANULARITY_PACE + 1e-9);
      expect(e.turnRadius).toBe(h.turnRadius);
      expect(e.homeDist).toBe(h.dist);
    }
  });

  it('each Granularity echo homes on its own point, beside the one picked for the shot by as much as it is turned', () => {
    const { pool, ctx } = setup();
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, CHASER), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    for (let i = 1; i < echoes.length; i++) {
      const [a, b] = [echoes[i - 1], echoes[i]];
      const turn = Math.atan2(b.vy, b.vx) - Math.atan2(a.vy, a.vx);
      expect(Math.hypot(b.homeDX - a.homeDX, b.homeDY - a.homeDY)).toBeCloseTo(turn * HOME_FAN_REACH, 6);
    }
  });

  it('so the fan arrives spread out instead of in a clump', () => {
    const { pool, ctx } = setup();
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, CHASER), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    // Fly them until the closest one is level with the (still) player.
    for (let t = 0; t < 1000 && Math.max(...echoes.map((e) => e.y)) < PLAYER_POS.y; t++) {
      for (const e of echoes) {
        steerToward(e, PLAYER_POS.x + e.homeDX, PLAYER_POS.y + e.homeDY);
        stepBullet(e);
      }
    }
    const xs = echoes.map((e) => e.x).sort((a, b) => a - b);
    expect(xs[xs.length - 1] - xs[0]).toBeGreaterThan(50);
  });
});

describe('cluster echoes burst in mid-air', () => {
  const spec = SHOTS.spam.echoBurst!;

  function clusterEcho(seed: number) {
    const { pool, ctx } = setup(seed);
    const b = shot(pool, SPAM, Math.PI / 2);
    b.y = CY - 20;
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    return { pool, b };
  }

  it('each gets a fuse for a random distance in range, different from seed to seed', () => {
    const fuses = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const { b } = clusterEcho(seed);
      const dist = b.fuse * b.speed();
      expect(dist).toBeGreaterThanOrEqual(spec.minDist - b.speed());
      expect(dist).toBeLessThanOrEqual(spec.maxDist + b.speed());
      fuses.add(b.fuse);
    }
    expect(fuses.size).toBeGreaterThan(5);
  });

  it('Granularity fan members each get their own fuse', () => {
    const { pool, ctx } = setup(2);
    const b = shot(pool, SPAM, Math.PI / 2);
    b.y = CY - 20;
    GRANULARITY.onHit(makeShield('granularity', 40, 22), b, CX, CY, ctx);
    const fuses = pool.active.slice(0, pool.count).map((e) => e.fuse);
    expect(fuses.every((f) => f > 0)).toBe(true);
    expect(new Set(fuses).size).toBeGreaterThan(1);
  });

  it('bursts on screen into a full ring of enemy fragments in its colour that fly 3/8 of the screen', () => {
    const { pool, b } = clusterEcho(1);
    b.fuse = 1;
    b.x = 200;
    b.y = 300;
    const rng = new Rng(9);
    expect(tickFuse(b, pool, spec, 480, 640, rng)).toBe(true);
    const frags = pool.active.slice(0, pool.count);
    expect(frags).toHaveLength(spec.count);
    for (const f of frags) {
      expect(f.faction).toBe('enemy');
      expect(f.tint).toBe(PLAIN.color);
      expect(Math.abs(f.life * f.speed() - (H * 3) / 8)).toBeLessThan(f.speed());
      expect(f.shot).toBeNull();
      expect(f.speed()).toBeCloseTo(spec.speed);
    }
    const sumX = frags.reduce((t, f) => t + f.vx, 0);
    const sumY = frags.reduce((t, f) => t + f.vy, 0);
    expect(Math.hypot(sumX, sumY)).toBeLessThan(1e-9);
  });

  it('waits until it is back on screen before bursting', () => {
    const { pool, b } = clusterEcho(1);
    b.fuse = 1;
    b.y = -20;
    const rng = new Rng(9);
    expect(tickFuse(b, pool, spec, 480, 640, rng)).toBe(false);
    expect(b.fuse).toBe(1);
    b.y = 600;
    expect(tickFuse(b, pool, spec, 480, 640, rng)).toBe(true);
  });

  it('a Blitz ring from a shell bursts all at once, at one random distance per ring', () => {
    const { pool, ctx } = setup(4);
    const s = makeShield('blitz', 100, 22);
    const b = shot(pool, SPAM, Math.PI / 2);
    b.power = BLITZ_THRESHOLD;
    BLITZ.onHit(s, b, CX, CY, ctx);
    const ring = pool.active.slice(0, pool.count).filter((e) => e.faction === 'enemy');
    expect(ring).toHaveLength(BLITZ_COUNT);
    const fuses = new Set(ring.map((e) => e.fuse));
    expect(fuses.size).toBe(1);
    const [fuse] = fuses;
    const dist = fuse * ring[0].speed();
    expect(dist).toBeGreaterThanOrEqual(spec.minDist - ring[0].speed());
    expect(dist).toBeLessThanOrEqual(spec.maxDist + ring[0].speed());
  });

  it('non-cluster echoes have no fuse', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PING);
    PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
    expect(b.fuse).toBe(0);
  });
});

describe('configurable burst threshold', () => {
  it('sets one ring per 4 damage, at least one', () => {
    expect(burstRings(12)).toBe(3);
    expect(burstRings(4)).toBe(1);
    expect(burstRings(2)).toBe(1);
    expect(burstRings(24)).toBe(6);
  });

  it('a shield bursts at its own threshold and fires that many rings', () => {
    for (const threshold of [4, 12, 20]) {
      const { pool, ctx } = setup();
      const s = makeShield('blitz', 200, 22, threshold);
      const b = shot(pool, PING);
      b.power = threshold - 0.5;
      expect(BLITZ.onHit(s, b, CX, CY, ctx)).toBe('absorb');
      const c = shot(pool, PING);
      c.power = 0.5;
      expect(BLITZ.onHit(s, c, CX, CY, ctx)).toBe('burst');
      let ticks = 0;
      while (s.bursts.length > 0 && ticks++ < 1000) tickShield(s, CX, CY, ctx);
      expect(pool.count).toBe(BLITZ_COUNT * burstRings(threshold));
    }
  });
});

describe('Broadcast', () => {
  it('fires 3 pellets, and each that hits drains, echoes as one bullet and charges a Blitz burst', () => {
    const volley = (pool: BulletPool) => {
      BROADCAST.fire({ x: CX, y: CY + 200, focus: false, pool });
      const pellets = pool.active.slice(0, pool.count);
      for (const b of pellets) b.y = CY + 20;
      return pellets;
    };
    const { pool, ctx } = setup();
    const s = makeShield('plain', 40, 22);
    expect(volley(pool).map((b) => hitShield(s, b, CX, CY, ctx))).toEqual(['reflect', 'reflect', 'reflect']);
    expect(s.value).toBeCloseTo(40 - 3 * BROADCAST.bullet.power);
    expect(pool.active.slice(0, pool.count).filter((b) => b.faction === 'enemy')).toHaveLength(3);

    const other = setup();
    const burst = makeShield('blitz', 100, 22, 100);
    for (const p of volley(other.pool)) hitShield(burst, p, CX, CY, other.ctx);
    expect(burst.charge).toBeCloseTo(3 * BROADCAST.bullet.power);
  });
});

describe('alignment shield', () => {
  const OTHER = { x: CX + 80, y: CY };

  it('reflects like a plain shield', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, PING);
    expect(ALIGNMENT.onHit(makeShield('alignment', 40, 22), b, CX, CY, ctx)).toBe('reflect');
    expect(b.faction).toBe('enemy');
    expect(aimError(b, ctx.target)).toBeLessThan(REFLECT_SPREAD + 1e-6);
  });

  it('lists the echoes a reflection sends, aimed or not', () => {
    const { pool, ctx } = setup();
    ctx.echoes = [];
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, PING), CX, CY, ctx);
    expect(ctx.echoes.length).toBe(GRANULARITY_COUNT);
    expect(ctx.echoes.every((o) => o.aimed)).toBe(true);
    ctx.echoes = [];
    DISRUPTION.onHit(makeShield('disruption', 40, 22), shot(pool, PING), CX, CY, ctx);
    expect(ctx.echoes.map((o) => o.aimed)).toEqual([false]);
  });

  it('copies an aimed echo from its own position, aimed at the player, keeping a fan its shape', () => {
    const { pool, ctx } = setup();
    ctx.echoes = [];
    GRANULARITY.onHit(makeShield('granularity', 40, 22), shot(pool, PING), CX, CY, ctx);
    const sent = ctx.echoes.slice();
    const copies = sent.map((o) => copyEcho(o, { x: CX, y: CY }, OTHER, 14, ctx)!);
    for (const c of copies) {
      expect(Math.hypot(c.x - OTHER.x, c.y - OTHER.y)).toBeCloseTo(14 + c.radius + 1);
      expect(c.faction).toBe('enemy');
      expect(c.tint).toBe(sent[0].b.tint);
    }
    // The middle of the fan points at the player from the copy's own shield.
    const mid = copies[1];
    const toPlayer = Math.atan2(ctx.target.y - OTHER.y, ctx.target.x - OTHER.x);
    const midAim = Math.atan2(mid.vy, mid.vx);
    const origAim = Math.atan2(sent[1].b.vy, sent[1].b.vx);
    const origToPlayer = Math.atan2(ctx.target.y - CY, ctx.target.x - CX);
    expect(midAim - toPlayer).toBeCloseTo(origAim - origToPlayer);
    // Same gaps between fan members, same speeds.
    for (let i = 1; i < copies.length; i++) {
      const g = Math.atan2(copies[i].vy, copies[i].vx) - Math.atan2(copies[i - 1].vy, copies[i - 1].vx);
      const og = Math.atan2(sent[i].b.vy, sent[i].b.vx) - Math.atan2(sent[i - 1].b.vy, sent[i - 1].b.vx);
      expect(g).toBeCloseTo(og);
      expect(Math.hypot(copies[i].vx, copies[i].vy)).toBeCloseTo(Math.hypot(sent[i].b.vx, sent[i].b.vy));
    }
  });

  it('copies an echo sent through (Disruption) parallel, not at the player', () => {
    const { pool, ctx } = setup();
    ctx.echoes = [];
    DISRUPTION.onHit(makeShield('disruption', 40, 22), shot(pool, PING), CX, CY, ctx);
    const o = ctx.echoes[0];
    const c = copyEcho(o, { x: CX, y: CY }, OTHER, 22, ctx)!;
    expect(c.vx).toBeCloseTo(o.b.vx);
    expect(c.vy).toBeCloseTo(o.b.vy);
    expect(c.wraps).toBe(o.b.wraps);
    expect(c.sideWraps).toBe(o.b.sideWraps);
  });

});

describe('echo speeds', () => {
  it('Ping and Broadcast echoes are slow enough to dodge (playtest)', () => {
    for (const [w, max] of [
      [PING, 2.7],
      [BROADCAST, 1.9],
    ] as const) {
      const { pool, ctx } = setup();
      const b = shot(pool, w);
      PLAIN.onHit(makeShield('plain', 40, 22), b, CX, CY, ctx);
      expect(b.speed()).toBeLessThanOrEqual(max + 1e-9);
    }
  });
});

describe('blitz ring speeds', () => {
  it('are a share of the shot type echo speed', () => {
    for (const w of [PING, BROADCAST]) {
      const { pool, ctx } = setup();
      const s = makeShield('blitz', 100, 22);
      s.charge = BLITZ_THRESHOLD - 0.01;
      BLITZ.onHit(s, shot(pool, w), CX, CY, ctx);
      expect(pool.active[0].speed()).toBeCloseTo(echoSpeed(w === PING ? 'ping' : 'broadcast') * BLITZ_SPEED);
    }
    const { pool, ctx } = setup();
    beamHit(makeShield('blitz', 100, 20), BLITZ_THRESHOLD, CX, CY, ctx);
    expect(pool.active[0].speed()).toBeCloseTo(reflectSpeed(SHOTS.stream.spec.speed) * BLITZ_SPEED);
  });
});

describe('a Blitz shield always ends in a burst', () => {
  /** Hits a Blitz shield of this size until it is empty; returns it and the last result. */
  function empty(max: number, threshold: number, hit: (s: ReturnType<typeof makeShield>, pool: BulletPool, ctx: ShieldCtx) => string) {
    const { pool, ctx } = setup();
    const s = makeShield('blitz', shieldSize('blitz', max, threshold), 22, threshold);
    let last = '';
    for (let i = 0; i < 5000 && s.value > 0; i++) last = hit(s, pool, ctx);
    expect(s.value).toBe(0);
    return { s, last, pool, ctx };
  }

  it('its size is rounded up to a whole number of bursts; other shields keep theirs', () => {
    expect(shieldSize('blitz', 200)).toBe(204);
    expect(shieldSize('blitz', 24)).toBe(24);
    expect(shieldSize('blitz', 9, 5)).toBe(10);
    expect(shieldSize('plain', 200)).toBe(200);
    const e = createEnemy({ kind: 'boss', phases: [{ shield: 'blitz', max: 220 }, { shield: 'blitz', max: 25 }], move: enterHover(0, 0) });
    expect(e.shield.max).toBe(228);
    advancePhase(e);
    expect(e.shield.max).toBe(36);
  });

  it('the hit that empties it sets one off, whatever the weapon, and the beam', () => {
    for (const [max, threshold] of [[8, 4], [10, 5], [30, 12], [220, 12]]) {
      for (const w of [PING, PAYLOAD, CHASER, DRAFT, SPAM, BROADCAST]) {
        const { last } = empty(max, threshold, (s, pool, ctx) => hitShield(s, shot(pool, w), CX, CY, ctx));
        expect(last, `${w.name} ${max}`).toBe('burst');
      }
      for (const dmg of [0.3, 0.36, 0.42, 0.075]) {
        const { last } = empty(max, threshold, (s, _p, ctx) => beamHit(s, dmg, CX, CY, ctx));
        expect(last, `beam ${dmg} ${max}`).toBe('burst');
      }
    }
  });

  it('even if drain-only shots, which charge nothing, empty it', () => {
    const { last, s } = empty(8, 4, (s, pool, ctx) => {
      const b = shot(pool, BROADCAST);
      b.drainOnly = true;
      return hitShield(s, b, CX, CY, ctx);
    });
    expect(last).toBe('burst');
    expect(s.bursts).toHaveLength(1);
  });

  it('the final burst fires all its rings after the enemy is gone', () => {
    const { s, pool, ctx } = empty(12, 12, (s, pool, ctx) => {
      const b = shot(pool, PING);
      b.power = 12;
      return hitShield(s, b, CX, CY, ctx);
    });
    expect(pool.count).toBe(0);
    const last = finalBurst(s)!;
    expect(s.bursts).toHaveLength(0);
    for (let t = 0; t < 100; t++) tickShield(last, CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT * BLITZ_RINGS);
    expect(finalBurst(s)).toBeNull();
  });
});

describe('upgrades that change pushback', () => {
  const echoes = (pool: BulletPool) => pool.active.slice(0, pool.count);

  it('the Spam filter stops about that share of bullets, singles, fans and rings alike', () => {
    for (const [shield, w, all] of [[PLAIN, PING, 1], [PLAIN, BROADCAST, 1], [GRANULARITY, PING, GRANULARITY_COUNT], [BLITZ, PING, BLITZ_COUNT]] as const) {
      const { pool, ctx } = setup();
      ctx.filtered = 0.3;
      ctx.echoes = [];
      let came = 0;
      for (let i = 0; i < 500; i++) {
        const b = shot(pool, w);
        // Enough for one burst, whose first ring fires at once.
        if (shield === BLITZ) b.power = BLITZ_THRESHOLD;
        ctx.echoes.length = 0;
        shield.onHit(makeShield(shield.id, 1e6, 22), b, CX, CY, ctx);
        if (shield !== BLITZ) expect(ctx.echoes).toHaveLength(pool.count);
        expect(echoes(pool).every((e) => e.faction === 'enemy')).toBe(true);
        came += pool.count;
        pool.clear();
      }
      expect(came / (500 * all)).toBeGreaterThan(0.63);
      expect(came / (500 * all)).toBeLessThan(0.77);
      expect(pool.reflectedCount).toBe(0);
    }
  });

  it('slower pushback and bigger shots reach Blitz rings too', () => {
    const { pool, ctx } = setup();
    ctx.echoScale = 0.75;
    ctx.shotSize = 1.5;
    const b = shot(pool, PING);
    b.power = BLITZ_THRESHOLD;
    BLITZ.onHit(makeShield('blitz', 1e6, 22), b, CX, CY, ctx);
    expect(pool.count).toBe(BLITZ_COUNT);
    for (const e of echoes(pool)) {
      expect(e.speed()).toBeCloseTo(echoSpeed('ping') * BLITZ_SPEED * 0.75);
      expect(e.radius).toBe(SHOTS.ping.spec.radius * 1.5);
    }
  });
});

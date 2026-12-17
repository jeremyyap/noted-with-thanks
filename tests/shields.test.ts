import { describe, expect, it } from 'vitest';
import { applySpec, type Bullet } from '../src/bullets/bullet';
import { growLance, steerToward, stepBullet } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import { launchShot, SHOTS, spawnImpact, tickFuse } from '../src/bullets/shots';
import { Rng } from '../src/core/rng';
import { advancePhase, createEnemy, enterHover, LUST_RANGE, updateImmunity } from '../src/enemies/enemy';
import {
  AMPLIFY,
  AMPLIFY_SIZE,
  BURST,
  BURST_COUNT,
  BURST_RING_GAP,
  BURST_RINGS,
  BURST_THRESHOLD,
  beamHit,
  hitShield,
  burstLanceLength,
  burstRings,
  GLUTTONY,
  HOME_FAN_SPACING,
  LUST,
  NORMAL,
  PRIDE,
  SLOTH,
  SLOTH_COUNT,
  SLOTH_SPEED,
  REFLECT_JITTER,
  REFLECT_SPREAD,
  makeShield,
  tickShield,
  reflectSpeed,
  type ShieldCtx,
} from '../src/shields/shields';
import { BOOMERANG, CLUSTER, NEEDLE, ORB, SEEKER, SPREAD, type WeaponDef } from '../src/weapons/weapons';

const CX = 100;
const CY = 100;

/** The player, well below the shield and off to one side. */
const PLAYER_POS = { x: 160, y: 500 };

/** Jitter is off by default so shapes can be checked exactly; tests that need it pass it in. */
function setup(seed = 1, jitter = 0) {
  const pool = new BulletPool(256);
  const ctx: ShieldCtx = { pool, rng: new Rng(seed), target: { ...PLAYER_POS }, jitter };
  return { pool, ctx };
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

describe('normal shield', () => {
  it('drains by power and sends the shot back at the player as an enemy bullet', () => {
    const { pool, ctx } = setup();
    const s = makeShield('normal', 40, 22);
    const b = shot(pool, NEEDLE, -Math.PI / 2 + 0.2);
    expect(NORMAL.onHit(s, b, CX, CY, ctx)).toBe('reflect');
    expect(s.value).toBe(40 - NEEDLE.bullet.power);
    expect(b.alive).toBe(true);
    expect(b.faction).toBe('enemy');
    expect(b.reflected).toBe(true);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    expect(b.speed()).toBeCloseTo(reflectSpeed(NEEDLE.bullet.speed));
    expect(b.radius).toBe(NEEDLE.bullet.radius);
    // Placed just outside the shield, on the side facing the player.
    expect(Math.hypot(b.x - CX, b.y - CY)).toBeGreaterThan(s.radius + b.radius);
    expect(b.y).toBeGreaterThan(CY);
    expect(pool.reflectedCount).toBe(1);
  });

  it('aims at the player wherever they are, so standing still is never safe', () => {
    // The original bug: twin Needle streams 9 px either side of a still player came
    // straight back down their own columns and always missed.
    for (const target of [{ x: 100, y: 500 }, { x: 20, y: 300 }, { x: 260, y: 140 }]) {
      const { pool, ctx } = setup();
      ctx.target = target;
      const b = shot(pool, NEEDLE);
      NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
      expect(aimError(b, target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    }
  });

  it('spreads reflections around the player rather than in one exact line', () => {
    const { pool, ctx } = setup(7);
    const s = makeShield('normal', 400, 22);
    const errors: number[] = [];
    for (let i = 0; i < 40; i++) {
      const b = shot(pool, NEEDLE);
      NORMAL.onHit(s, b, CX, CY, ctx);
      errors.push(aimError(b, ctx.target));
    }
    expect(Math.max(...errors)).toBeGreaterThan(REFLECT_SPREAD / 2);
    expect(Math.max(...errors)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it('reflects every hit, with no cooldown between them', () => {
    const { pool, ctx } = setup();
    const s = makeShield('normal', 40, 22);
    for (let i = 0; i < 5; i++) expect(NORMAL.onHit(s, shot(pool, NEEDLE), CX, CY, ctx)).toBe('reflect');
    expect(pool.reflectedCount).toBe(5);
    expect(s.value).toBeCloseTo(40 - 5 * NEEDLE.bullet.power);
  });

  it('sends every weapon back slower than it went out, within the speed limits', () => {
    for (const w of [NEEDLE, ORB]) {
      const { pool, ctx } = setup();
      const b = shot(pool, w);
      NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
      expect(b.speed()).toBeLessThanOrEqual(w.bullet.speed);
      expect(b.speed()).toBeLessThanOrEqual(5);
      expect(b.speed()).toBeGreaterThanOrEqual(2 - 1e-9);
    }
  });

});

describe('echo fans (from the shot type)', () => {
  it('sends a reflected Spread shot back as a fan centred on the player', () => {
    const { pool, ctx } = setup();
    const fan = SHOTS.spread.echo;
    NORMAL.onHit(makeShield('normal', 40, 22), shot(pool, SPREAD), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    expect(echoes).toHaveLength(fan.count);
    expect(pool.reflectedCount).toBe(fan.count);
    const angles = echoes.map((b) => Math.atan2(b.vy, b.vx)).sort((x, y) => x - y);
    for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(fan.gap);
    // The middle bullet is aimed at the player, within the usual wobble.
    const middle = echoes.find((b) => Math.abs(Math.atan2(b.vy, b.vx) - angles[(fan.count - 1) / 2]) < 1e-9)!;
    expect(aimError(middle, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
    for (const b of echoes) {
      expect(b.faction).toBe('enemy');
      expect(b.speed()).toBeCloseTo(reflectSpeed(SPREAD.bullet.speed));
    }
  });

  it('sends single-bullet shot types back as one bullet', () => {
    const { pool, ctx } = setup();
    NORMAL.onHit(makeShield('normal', 40, 22), shot(pool, NEEDLE), CX, CY, ctx);
    expect(pool.count).toBe(1);
  });

  it('amplifies every bullet in the fan', () => {
    const { pool, ctx } = setup();
    AMPLIFY.onHit(makeShield('amplify', 40, 22), shot(pool, SPREAD), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    expect(echoes).toHaveLength(SHOTS.spread.echo.count);
    for (const b of echoes) {
      expect(b.amplified).toBe(true);
      expect(b.radius).toBeCloseTo(SPREAD.bullet.radius * AMPLIFY_SIZE);
      expect(b.speed()).toBeGreaterThan(reflectSpeed(SPREAD.bullet.speed));
    }
  });
});

describe('per-bullet jitter', () => {
  it('turns each fan member by its own small random amount', () => {
    const { pool, ctx } = setup(3, REFLECT_JITTER);
    const fan = SHOTS.spread.echo;
    const offsets: number[] = [];
    for (let v = 0; v < 10; v++) {
      const before = pool.count;
      NORMAL.onHit(makeShield('normal', 400, 22), shot(pool, SPREAD), CX, CY, ctx);
      const angles = pool.active
        .slice(before, pool.count)
        .map((b) => Math.atan2(b.vy, b.vx))
        .sort((x, y) => x - y);
      // The fan's width is no longer exactly its nominal width, but stays near it.
      // (Copies only: the original bullet keeps its earlier slot.)
      const width = angles[angles.length - 1] - angles[0];
      const nominal = (angles.length - 1) * fan.gap;
      expect(Math.abs(width - nominal)).toBeLessThanOrEqual(2 * REFLECT_JITTER + 1e-9);
      offsets.push(width - nominal);
      for (const b of pool.active.slice(before, pool.count)) {
        expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + ((fan.count - 1) / 2) * fan.gap + REFLECT_JITTER + 1e-9);
      }
    }
    expect(Math.max(...offsets.map(Math.abs))).toBeGreaterThan(REFLECT_JITTER / 2);
  });

  it('turns each burst ring bullet off its spoke by up to the jitter', () => {
    const { pool, ctx } = setup(5, REFLECT_JITTER);
    const s = makeShield('burst', 100, 22);
    s.charge = BURST_THRESHOLD - 0.01;
    BURST.onHit(s, shot(pool, NEEDLE), CX, CY, ctx);
    const step = (Math.PI * 2) / BURST_COUNT;
    const angles = pool.active.slice(0, pool.count).map((b) => Math.atan2(b.vy, b.vx));
    // Measure each bullet against the spoke it left from (its position on the shield).
    let maxOff = 0;
    for (const b of pool.active.slice(0, pool.count)) {
      const spoke = Math.atan2(b.y - CY, b.x - CX);
      const a = Math.atan2(b.vy, b.vx);
      const off = Math.abs(Math.atan2(Math.sin(a - spoke), Math.cos(a - spoke)));
      expect(off).toBeLessThanOrEqual(REFLECT_JITTER + 1e-9);
      maxOff = Math.max(maxOff, off);
    }
    expect(maxOff).toBeGreaterThan(0);
    expect(angles).toHaveLength(BURST_COUNT);
    expect(step).toBeGreaterThan(2 * REFLECT_JITTER); // spokes stay distinct
  });
});

describe('amplify shield', () => {
  it('reflects the shot bigger and faster', () => {
    const { pool, ctx } = setup();
    const s = makeShield('amplify', 40, 22);
    const b = shot(pool, NEEDLE);
    expect(AMPLIFY.onHit(s, b, CX, CY, ctx)).toBe('reflect');
    expect(b.radius).toBeCloseTo(NEEDLE.bullet.radius * AMPLIFY_SIZE);
    expect(b.speed()).toBeGreaterThan(reflectSpeed(NEEDLE.bullet.speed));
    expect(b.speed()).toBeLessThan(NEEDLE.bullet.speed);
    expect(b.amplified).toBe(true);
    expect(aimError(b, ctx.target)).toBeLessThanOrEqual(REFLECT_SPREAD + 1e-9);
  });

  it('caps the amplified size', () => {
    const { pool, ctx } = setup();
    const s = makeShield('amplify', 40, 22);
    const b = shot(pool, ORB);
    b.radius = 40;
    AMPLIFY.onHit(s, b, CX, CY, ctx);
    expect(b.radius).toBeLessThanOrEqual(26);
  });
});

describe('burst shield', () => {
  it('absorbs shots until the threshold, then fires a ring', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    const hitsToBurst = Math.ceil(BURST_THRESHOLD / NEEDLE.bullet.power);
    for (let i = 0; i < hitsToBurst - 1; i++) {
      expect(BURST.onHit(s, shot(pool, NEEDLE), CX, CY, ctx)).toBe('absorb');
    }
    expect(pool.count).toBe(0);
    expect(BURST.onHit(s, shot(pool, NEEDLE), CX, CY, ctx)).toBe('burst');
    expect(pool.count).toBe(BURST_COUNT);
    expect(pool.reflectedCount).toBe(BURST_COUNT);
    expect(pool.active.slice(0, pool.count).every((b) => b.faction === 'enemy')).toBe(true);
  });

  it('follows the first ring with more rings in quick succession, each turned to cover the gaps', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    s.charge = BURST_THRESHOLD - 0.01;
    BURST.onHit(s, shot(pool, NEEDLE), CX, CY, ctx);
    const live = () => new Set(pool.active.slice(0, pool.count));
    const firstRing = live();
    for (let t = 0; t < BURST_RING_GAP - 1; t++) tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BURST_COUNT); // not yet
    tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BURST_COUNT * 2);
    // Every bullet of the second ring sits half a gap round from the first ring's.
    const step = (Math.PI * 2) / BURST_COUNT;
    const base = Math.atan2([...firstRing][0].vy, [...firstRing][0].vx);
    for (const b of live()) {
      if (firstRing.has(b)) continue;
      const off = (((Math.atan2(b.vy, b.vx) - base) % step) + step) % step;
      expect(off).toBeCloseTo(step / 2);
    }
    for (let t = 0; t < BURST_RING_GAP * BURST_RINGS; t++) tickShield(s, CX, CY, ctx);
    expect(pool.count).toBe(BURST_COUNT * BURST_RINGS);
    expect(s.bursts).toHaveLength(0);
  });

  it('turns every ring bullet into a fan when a Spread shot sets it off', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    s.charge = BURST_THRESHOLD - 0.01;
    BURST.onHit(s, shot(pool, SPREAD), CX, CY, ctx);
    const fan = SHOTS.spread.echo;
    expect(pool.count).toBe(BURST_COUNT * fan.count);
    // With no jitter, every bullet sits a whole number of fan gaps from some spoke.
    const angles = pool.active.slice(0, pool.count).map((b) => Math.atan2(b.vy, b.vx));
    const spoke = (Math.PI * 2) / BURST_COUNT;
    const base = angles[0];
    for (const a of angles) {
      const fits = [...Array(BURST_COUNT).keys()].some((k) =>
        [...Array(fan.count).keys()].some((i) => {
          const want = base + k * spoke + (i - 0) * fan.gap;
          return [-2, -1, 0, 1, 2, -3, -4].some((j) => Math.abs(Math.sin((a - (want + j * fan.gap)) / 2)) < 1e-6);
        }),
      );
      expect(fits).toBe(true);
    }
  });

  it('builds the ring from the shot type that triggered it', () => {
    const ring = (w: WeaponDef) => {
      const { pool, ctx } = setup();
      const s = makeShield('burst', 100, 22);
      s.charge = BURST_THRESHOLD - 0.01;
      BURST.onHit(s, shot(pool, w), CX, CY, ctx);
      return pool.active.slice(0, pool.count);
    };
    const orbRing = ring(ORB);
    const needleRing = ring(NEEDLE);
    expect(orbRing[0].radius).toBeGreaterThan(needleRing[0].radius);
    expect(orbRing[0].speed()).toBeLessThan(needleRing[0].speed());
    expect(orbRing[0].windFactor).toBe(1);
    expect(orbRing[0].motion).toBe('sine');
  });
});

describe('boss phases', () => {
  it('switches shield type, refills and locks, then reports death at the end', () => {
    const e = createEnemy({
      kind: 'boss',
      phases: [
        { shield: 'normal', max: 10 },
        { shield: 'burst', max: 20 },
      ],
      move: enterHover(0, 0),
    });
    e.shield.value = 0;
    expect(advancePhase(e)).toBe(true);
    expect(e.shield.type).toBe('burst');
    expect(e.shield.value).toBe(20);
    expect(e.shield.locked).toBeGreaterThan(0);
    expect(e.shield.bursts).toHaveLength(0);

    const { pool, ctx } = setup();
    const b = shot(pool, NEEDLE);
    expect(BURST.onHit(e.shield, b, CX, CY, ctx)).toBe('locked');
    expect(e.shield.value).toBe(20);
    expect(advancePhase(e)).toBe(false);
  });
});

/** How far a returning bullet travels before it turns round: v² / 2a. */
function stopDistance(b: Bullet): number {
  return b.speed() ** 2 / (2 * b.accel);
}
const BOOMERANG_REACH = SHOTS.boomerang.spec.speed ** 2 / (2 * SHOTS.boomerang.spec.accel!);

describe('new shot type echoes', () => {
  it('a seeker echo stops chasing enemies and homes on the player instead', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, SEEKER);
    expect(b.turnRate).toBe(SHOTS.seeker.homing!.turnRate);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.turnRate).toBe(SHOTS.seeker.echoHoming!.turnRate);
    expect(b.homeTicks).toBe(SHOTS.seeker.echoHoming!.ticks);
  });

  it('other echoes do not home', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, NEEDLE);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.homeTicks).toBe(0);
  });

  it('a boomerang echo turns where the boomerang would have, and flies back to the shield', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, BOOMERANG);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.motion).toBe('return');
    expect(b.anchor).toBe('point');
    expect([b.anchorX, b.anchorY]).toEqual([CX, CY]);
    // It starts from the launch speed, not the speed it had slowed to, and turns
    // round exactly as far out as the boomerang itself would have.
    expect(b.speed()).toBeCloseTo(reflectSpeed(SHOTS.boomerang.spec.speed));
    expect(stopDistance(b)).toBeCloseTo(BOOMERANG_REACH);
  });

  it('a boomerang that hit on its way home still echoes at full speed', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, BOOMERANG);
    b.vx = 0;
    b.vy = -0.5; // nearly stopped
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.speed()).toBeCloseTo(reflectSpeed(SHOTS.boomerang.spec.speed));
  });

  it('a seeker echo is faster than a plain reflection of the same shot', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, SEEKER);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.speed()).toBeCloseTo(reflectSpeed(SHOTS.seeker.spec.speed) * SHOTS.seeker.echoSpeed!);
  });

  it('a cluster shell bursts on impact into fading fragments that splash outward', () => {
    const { pool } = setup();
    const impact = SHOTS.cluster.impact!;
    // Shell hit the bottom of the shield.
    spawnImpact(pool, impact, CX, CY, 22, CX, CY + 22);
    expect(pool.count).toBe(impact.count);
    for (const f of pool.active.slice(0, pool.count)) {
      expect(f.faction).toBe('player');
      expect(f.shot).toBeNull(); // fragments don't burst again
      expect(f.life).toBe(impact.life);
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
    spawnImpact(pool, SHOTS.cluster.impact!, CX, CY + 60, 22, CX, CY + 82);
    const before = pool.count;
    const f = pool.active[0];
    expect(f.splash).toBe(true);
    const s = makeShield('normal', 40, 22);
    expect(hitShield(s, f, CX, CY, ctx)).toBe('absorb');
    expect(s.value).toBeCloseTo(40 - SHOTS.cluster.impact!.power);
    expect(pool.count).toBe(before - 1);
    expect(pool.active.slice(0, pool.count).some((b) => b.faction === 'enemy')).toBe(false);
  });

  it('fragments reach about 110 px before fading', () => {
    const { speed, life } = SHOTS.cluster.impact!;
    expect(speed * life).toBeGreaterThan(100);
  });

  it('a cluster shell itself comes back as a single echo', () => {
    const { pool, ctx } = setup();
    NORMAL.onHit(makeShield('normal', 40, 22), shot(pool, CLUSTER), CX, CY, ctx);
    expect(pool.count).toBe(1);
  });

  it('a cluster echo goes back the way the shell came, and may wrap off the top once', () => {
    const { pool, ctx } = setup();
    // A shell falling from the top (after its wrap) hits the shield from above.
    const b = shot(pool, CLUSTER, Math.PI / 2);
    b.y = CY - 20;
    b.wrapsBottom = 0;
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.vy).toBeLessThan(0);
    expect(Math.abs(Math.atan2(b.vy, b.vx) + Math.PI / 2)).toBeLessThan(REFLECT_SPREAD + 1e-9);
    expect(b.y).toBeLessThan(CY);
    expect(b.wraps).toBe(1);
    expect(b.wrapsBottom).toBe(0);
  });

  it('a Pride cluster echo goes straight on through, at you, with no wrap', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, CLUSTER, Math.PI / 2);
    b.y = CY - 20;
    PRIDE.onHit(makeShield('pride', 40, 22), b, CX, CY, ctx);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.y).toBeGreaterThan(CY);
    // Pride's top wrap never fires on a falling bullet, and the bottom wrap is gone.
    expect(b.wrapsBottom).toBe(0);
  });
});

describe('laser contact', () => {
  it('drains the shield each tick', () => {
    const { ctx } = setup();
    const s = makeShield('normal', 10, 22);
    for (let i = 0; i < 10; i++) beamHit(s, 0.5, CX, CY, ctx);
    expect(s.value).toBeCloseTo(5);
  });

  it('does nothing to a locked shield', () => {
    const { ctx } = setup();
    const s = makeShield('normal', 10, 22);
    s.locked = 5;
    expect(beamHit(s, 0.5, CX, CY, ctx)).toBe('locked');
    expect(s.value).toBe(10);
  });

  it('charges a burst shield, which bursts into rings of laser dots', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    let result = '';
    for (let i = 0; i < 100 && result !== 'burst'; i++) result = beamHit(s, 0.5, CX, CY, ctx);
    expect(result).toBe('burst');
    expect(pool.count).toBe(BURST_COUNT);
    expect(pool.active[0].shot).toBe('laser');
  });

  it('a laser-triggered burst fires rings of lances as long as its threshold says', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    s.charge = BURST_THRESHOLD - 0.1;
    expect(beamHit(s, 0.5, CX, CY, ctx)).toBe('burst');
    const ring = pool.active.slice(0, pool.count);
    expect(ring).toHaveLength(BURST_COUNT);
    const len = burstLanceLength(BURST_THRESHOLD);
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
      stepBullet(l, { x: 0, y: 0 });
      growLance(l);
      if (l.growTo > 0) expect(tail()).toBeCloseTo(start, 5);
    }
    expect(l.length).toBeCloseTo(len);
    expect(l.growTo).toBe(0);
  });

  it('lance length is proportional to the threshold', () => {
    expect(burstLanceLength(24)).toBeCloseTo(2 * burstLanceLength(12));
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22, 4);
    s.charge = 3.9;
    beamHit(s, 0.5, CX, CY, ctx);
    expect(pool.active[0].growTo).toBeCloseTo(burstLanceLength(4));
  });

  it('a lance reflects like any shot and keeps its length', () => {
    const { pool, ctx } = setup();
    const b = pool.alloc()!;
    applySpec(b, SHOTS.laser.spec, -Math.PI / 2);
    b.faction = 'player';
    b.shot = 'laser';
    b.length = 120;
    b.x = CX;
    b.y = CY;
    AMPLIFY.onHit(makeShield('amplify', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.length).toBe(120);
    expect(aimError(b, ctx.target)).toBeLessThan(1e-9);
  });

  it('laser echoes have no spread or jitter, whatever the seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { pool, ctx } = setup(seed, 0.09);
      const b = pool.alloc()!;
      applySpec(b, SHOTS.laser.spec, -Math.PI / 2);
      b.faction = 'player';
      b.shot = 'laser';
      b.x = CX;
      b.y = CY;
      NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
      expect(aimError(b, ctx.target)).toBeLessThan(1e-9);
    }
  });

  it('laser Burst rings are evenly spaced, with no jitter', () => {
    const { pool, ctx } = setup(3, 0.09);
    const s = makeShield('burst', 100, 22);
    for (let i = 0; i < 100 && beamHit(s, 0.5, CX, CY, ctx) !== 'burst'; i++);
    const angles = pool.active.slice(0, pool.count).map((b) => Math.atan2(b.vy, b.vx));
    const step = (Math.PI * 2) / BURST_COUNT;
    for (const a of angles) {
      const rel = (a - angles[0]) / step;
      expect(Math.abs(rel - Math.round(rel))).toBeLessThan(1e-6);
    }
  });
});

describe('sloth shield', () => {
  it('sends each shot back as many slow bullets fanned at the player', () => {
    const { pool, ctx } = setup();
    const s = makeShield('sloth', 40, 22);
    SLOTH.onHit(s, shot(pool, NEEDLE), CX, CY, ctx);
    expect(pool.count).toBe(SLOTH_COUNT);
    for (const b of pool.active.slice(0, pool.count)) {
      expect(b.faction).toBe('enemy');
      expect(b.speed()).toBeCloseTo(reflectSpeed(NEEDLE.bullet.speed) * SLOTH_SPEED);
      expect(b.vy).toBeGreaterThan(0); // toward the player, below
    }
  });

  it('replaces the shot type fan instead of multiplying it', () => {
    const { pool, ctx } = setup();
    SLOTH.onHit(makeShield('sloth', 40, 22), shot(pool, SPREAD), CX, CY, ctx);
    expect(pool.count).toBe(SLOTH_COUNT);
  });
});

describe('gluttony shield', () => {
  const regen = GLUTTONY.regen!;

  it('reflects like a mirror', () => {
    const { pool, ctx } = setup();
    expect(GLUTTONY.onHit(makeShield('gluttony', 40, 22), shot(pool, NEEDLE), CX, CY, ctx)).toBe('reflect');
    expect(pool.active[0].faction).toBe('enemy');
  });

  it('regenerates only after going unhit for its delay, and never past full', () => {
    const { pool, ctx } = setup();
    const s = makeShield('gluttony', 40, 22);
    GLUTTONY.onHit(s, shot(pool, ORB), CX, CY, ctx);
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
    const s = makeShield('gluttony', 40, 22);
    for (let t = 0; t < regen.delay + 5; t++) tickShield(s, CX, CY, ctx);
    GLUTTONY.onHit(s, shot(pool, NEEDLE), CX, CY, ctx);
    const v = s.value;
    tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(v);
  });

  it('other shields do not regenerate', () => {
    const { pool, ctx } = setup();
    const s = makeShield('normal', 40, 22);
    NORMAL.onHit(s, shot(pool, ORB), CX, CY, ctx);
    const v = s.value;
    for (let t = 0; t < 600; t++) tickShield(s, CX, CY, ctx);
    expect(s.value).toBe(v);
  });
});

describe('pride shield', () => {
  it('sends the shot on upward through the shield, set to wrap once', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, NEEDLE);
    PRIDE.onHit(makeShield('pride', 40, 22), b, CX, CY, ctx);
    expect(b.faction).toBe('enemy');
    expect(b.vy).toBeLessThan(0);
    expect(b.y).toBeLessThan(CY - 22); // placed above the shield
    expect(b.wraps).toBe(1);
    expect(b.speed()).toBeCloseTo(reflectSpeed(NEEDLE.bullet.speed));
  });

  it('keeps an angled shot angled', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, NEEDLE, -Math.PI / 2 + 0.5);
    PRIDE.onHit(makeShield('pride', 40, 22), b, CX, CY, ctx);
    expect(b.vx).toBeGreaterThan(0);
  });
});

describe('lust shield', () => {
  it('swallows shots with no echo', () => {
    const { pool, ctx } = setup();
    const s = makeShield('lust', 40, 22);
    expect(LUST.onHit(s, shot(pool, ORB), CX, CY, ctx)).toBe('absorb');
    expect(pool.count).toBe(0);
    expect(s.value).toBe(40 - ORB.bullet.power);
  });

  function enemyAt(shield: 'lust' | 'normal', x: number, y = 100) {
    const e = createEnemy({ phases: [{ shield, max: 10 }], move: enterHover(x, y) });
    e.x = x;
    e.y = y;
    return e;
  }

  it('protects other enemies in range, not out of range, and not other Lust enemies', () => {
    const lust = enemyAt('lust', 100);
    const near = enemyAt('normal', 100 + LUST_RANGE - 5);
    const far = enemyAt('normal', 100 + LUST_RANGE + 5);
    const otherLust = enemyAt('lust', 100, 160); // near the first Lust, but out of range of `far`
    updateImmunity([lust, near, far, otherLust]);
    expect(near.immune).toBe(true);
    expect(far.immune).toBe(false);
    expect(lust.immune).toBe(false);
    expect(otherLust.immune).toBe(false);
  });

  it('stops protecting once it is gone', () => {
    const lust = enemyAt('lust', 100);
    const near = enemyAt('normal', 150);
    updateImmunity([lust, near]);
    expect(near.immune).toBe(true);
    lust.alive = false;
    updateImmunity([lust, near]);
    expect(near.immune).toBe(false);
  });
});

describe('echoes replay the original flight, slower', () => {
  it('a Sloth boomerang echo is slower but still reaches as far as the boomerang', () => {
    const { pool, ctx } = setup();
    SLOTH.onHit(makeShield('sloth', 40, 22), shot(pool, BOOMERANG), CX, CY, ctx);
    for (const e of pool.active.slice(0, pool.count)) {
      expect(e.speed()).toBeCloseTo(reflectSpeed(SHOTS.boomerang.spec.speed) * SLOTH_SPEED);
      expect(stopDistance(e)).toBeCloseTo(BOOMERANG_REACH);
    }
  });

  it('an Amplify boomerang echo is faster but turns at the same distance', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, BOOMERANG);
    AMPLIFY.onHit(makeShield('amplify', 40, 22), b, CX, CY, ctx);
    expect(b.speed()).toBeGreaterThan(reflectSpeed(SHOTS.boomerang.spec.speed));
    expect(stopDistance(b)).toBeCloseTo(BOOMERANG_REACH);
  });

  it('burst rings from a boomerang reach as far as the boomerang, then come back', () => {
    const { pool, ctx } = setup();
    const s = makeShield('burst', 100, 22);
    // One boomerang (power 14) is enough for one burst on its own.
    BURST.onHit(s, shot(pool, BOOMERANG), CX, CY, ctx);
    expect(pool.count).toBe(BURST_COUNT);
    for (const b of pool.active.slice(0, pool.count)) {
      expect(b.motion).toBe('return');
      expect([b.anchorX, b.anchorY]).toEqual([CX, CY]);
      expect(stopDistance(b)).toBeCloseTo(BOOMERANG_REACH);
    }
  });

  it('an Orb echo keeps the shape of its wobble', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, ORB);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    const k = b.speed() / ORB.bullet.speed;
    expect(b.freq).toBeCloseTo(ORB.bullet.freq! * k);
    // Sideways size of the wobble (amp / freq) is unchanged.
    expect(b.amp / b.freq).toBeCloseTo(ORB.bullet.amp! / ORB.bullet.freq!);
  });
});

describe('homing echoes', () => {
  const h = SHOTS.seeker.echoHoming!;

  it('a plain seeker echo uses the tuned homing as is', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, SEEKER);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
    expect(b.turnRate).toBeCloseTo(h.turnRate);
    expect(b.homeTicks).toBe(h.ticks);
    expect(Math.hypot(b.homeDX, b.homeDY)).toBe(0);
  });

  it('slower Sloth echoes turn in proportion to their speed and home for longer', () => {
    const { pool, ctx } = setup();
    SLOTH.onHit(makeShield('sloth', 40, 22), shot(pool, SEEKER), CX, CY, ctx);
    for (const e of pool.active.slice(0, pool.count)) {
      expect(e.turnRate).toBeCloseTo(h.turnRate * SLOTH_SPEED);
      expect(e.homeTicks).toBe(Math.round(h.ticks / SLOTH_SPEED));
    }
  });

  it('each Sloth echo homes on its own point beside the player, spaced evenly', () => {
    const { pool, ctx } = setup();
    SLOTH.onHit(makeShield('sloth', 40, 22), shot(pool, SEEKER), CX, CY, ctx);
    const offs = pool.active.slice(0, pool.count).map((e) => Math.hypot(e.homeDX, e.homeDY));
    expect(offs.sort((x, y) => x - y)).toEqual(
      [0, HOME_FAN_SPACING, HOME_FAN_SPACING, 2 * HOME_FAN_SPACING, 2 * HOME_FAN_SPACING].map((v) => expect.closeTo(v, 6)),
    );
  });

  it('so the fan arrives spread out instead of in a clump', () => {
    const { pool, ctx } = setup();
    SLOTH.onHit(makeShield('sloth', 40, 22), shot(pool, SEEKER), CX, CY, ctx);
    const echoes = pool.active.slice(0, pool.count);
    // Fly them until the closest one is level with the (still) player.
    for (let t = 0; t < 1000 && Math.max(...echoes.map((e) => e.y)) < PLAYER_POS.y; t++) {
      for (const e of echoes) {
        steerToward(e, PLAYER_POS.x + e.homeDX, PLAYER_POS.y + e.homeDY);
        stepBullet(e, { x: 0, y: 0 });
      }
    }
    const xs = echoes.map((e) => e.x).sort((a, b) => a - b);
    expect(xs[xs.length - 1] - xs[0]).toBeGreaterThan(3 * HOME_FAN_SPACING);
  });
});

describe('cluster echoes burst in mid-air', () => {
  const spec = SHOTS.cluster.echoBurst!;

  function clusterEcho(seed: number) {
    const { pool, ctx } = setup(seed);
    const b = shot(pool, CLUSTER, Math.PI / 2);
    b.y = CY - 20;
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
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

  it('Sloth fan members each get their own fuse', () => {
    const { pool, ctx } = setup(2);
    const b = shot(pool, CLUSTER, Math.PI / 2);
    b.y = CY - 20;
    SLOTH.onHit(makeShield('sloth', 40, 22), b, CX, CY, ctx);
    const fuses = pool.active.slice(0, pool.count).map((e) => e.fuse);
    expect(fuses.every((f) => f > 0)).toBe(true);
    expect(new Set(fuses).size).toBeGreaterThan(1);
  });

  it('bursts on screen into a full ring of lasting enemy fragments in its colour', () => {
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
      expect(f.tint).toBe(NORMAL.color);
      expect(f.life).toBe(0);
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

  it('a Burst ring from a shell bursts all at once, at one random distance per ring', () => {
    const { pool, ctx } = setup(4);
    const s = makeShield('burst', 100, 22);
    const b = shot(pool, CLUSTER, Math.PI / 2);
    b.power = BURST_THRESHOLD;
    BURST.onHit(s, b, CX, CY, ctx);
    const ring = pool.active.slice(0, pool.count).filter((e) => e.faction === 'enemy');
    expect(ring).toHaveLength(BURST_COUNT);
    const fuses = new Set(ring.map((e) => e.fuse));
    expect(fuses.size).toBe(1);
    const [fuse] = fuses;
    const dist = fuse * ring[0].speed();
    expect(dist).toBeGreaterThanOrEqual(spec.minDist - ring[0].speed());
    expect(dist).toBeLessThanOrEqual(spec.maxDist + ring[0].speed());
  });

  it('non-cluster echoes have no fuse', () => {
    const { pool, ctx } = setup();
    const b = shot(pool, NEEDLE);
    NORMAL.onHit(makeShield('normal', 40, 22), b, CX, CY, ctx);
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
      const s = makeShield('burst', 200, 22, threshold);
      const b = shot(pool, NEEDLE);
      b.power = threshold - 0.5;
      expect(BURST.onHit(s, b, CX, CY, ctx)).toBe('absorb');
      const c = shot(pool, NEEDLE);
      c.power = 0.5;
      expect(BURST.onHit(s, c, CX, CY, ctx)).toBe('burst');
      let ticks = 0;
      while (s.bursts.length > 0 && ticks++ < 1000) tickShield(s, CX, CY, ctx);
      expect(pool.count).toBe(BURST_COUNT * burstRings(threshold));
    }
  });
});

describe('spread volleys share one echo per shield', () => {
  function volley(pool: BulletPool, id: number, n = 5) {
    return Array.from({ length: n }, () => {
      const b = shot(pool, SPREAD);
      b.volley = id;
      return b;
    });
  }

  it('the first pellet is reflected as a fan; the rest of its volley just drain', () => {
    const { pool, ctx } = setup();
    const s = makeShield('normal', 40, 22);
    const pellets = volley(pool, 7);
    const results = pellets.map((b) => hitShield(s, b, CX, CY, ctx));
    expect(results).toEqual(['reflect', 'absorb', 'absorb', 'absorb', 'absorb']);
    expect(s.value).toBeCloseTo(40 - 5 * SPREAD.bullet.power);
    const echoes = pool.active.slice(0, pool.count).filter((b) => b.faction === 'enemy');
    expect(echoes).toHaveLength(SHOTS.spread.echo.count);
    expect(echoes.every((e) => e.volley === 0)).toBe(true);
  });

  it('the next volley gets its own fan, and other shields get theirs', () => {
    const { pool, ctx } = setup();
    const a = makeShield('normal', 40, 22);
    const b = makeShield('normal', 40, 22);
    const [p1, p2] = volley(pool, 1, 2);
    const [q1] = volley(pool, 2, 1);
    expect(hitShield(a, p1, CX, CY, ctx)).toBe('reflect');
    expect(hitShield(b, p2, CX, CY, ctx)).toBe('reflect');
    expect(hitShield(a, q1, CX, CY, ctx)).toBe('reflect');
  });

  it('only Spread merges; other weapons and Burst charging are unaffected', () => {
    const { pool, ctx } = setup();
    const s = makeShield('normal', 40, 22);
    const n1 = shot(pool, NEEDLE);
    const n2 = shot(pool, NEEDLE);
    n1.volley = n2.volley = 3;
    expect(hitShield(s, n1, CX, CY, ctx)).toBe('reflect');
    expect(hitShield(s, n2, CX, CY, ctx)).toBe('reflect');
    const burst = makeShield('burst', 100, 22);
    for (const p of volley(pool, 4)) hitShield(burst, p, CX, CY, ctx);
    expect(burst.charge).toBeCloseTo(5 * SPREAD.bullet.power);
  });
});


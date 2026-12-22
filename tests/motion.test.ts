import { describe, expect, it } from 'vitest';
import { Bullet, TRAIL_LEN } from '../src/bullets/bullet';
import { bounceEdges, distSqToBullet, pushTrail, wrapBottom, RETURN_CATCH, ricochet, RICOCHET_MIN_SLOPE, steerToward, stepBullet, stepReturn, wrapTop } from '../src/bullets/motion';
import { Rng } from '../src/core/rng';
import { Wind } from '../src/stage/wind';

const still = { x: 0, y: 0 };

function bullet(init: Partial<Bullet>): Bullet {
  return Object.assign(new Bullet(0), init);
}

describe('bouncing off the edges', () => {
  it('off the bottom as many times as it has bounces, lower each time, then falls off', () => {
    const b = bullet({ x: 240, y: 170, vx: 2, vy: 0, radius: 7, motion: 'boomerang', accel: 0.025, bounciness: 0.7, bounces: 3 });
    const tops: number[] = [];
    let top = Infinity;
    for (let t = 0; t < 2000 && b.y < 640 + 40; t++) {
      stepBullet(b, still);
      const before = b.bounces;
      bounceEdges(b, 480, 640);
      expect(b.x).toBeGreaterThan(0);
      expect(b.x).toBeLessThan(480);
      top = Math.min(top, b.y);
      if (b.bounces < before) {
        tops.push(top);
        top = Infinity;
      }
    }
    tops.push(top);
    expect(b.bounces).toBe(0);
    expect(b.y).toBeGreaterThan(640);
    // Where it started, then the top of each of the three bounces: all in the lower 40%.
    expect(tops).toHaveLength(4);
    for (let i = 1; i < 4; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1]);
    expect(tops[1]).toBeGreaterThan(640 * 0.6);
  });

  it('leaves other bullets alone', () => {
    const b = bullet({ x: 1, y: 639, vx: -2, vy: 2, radius: 5 });
    expect(bounceEdges(b, 480, 640)).toBe(false);
    expect([b.vx, b.vy]).toEqual([-2, 2]);
  });
});

describe('wind', () => {
  it('pushes bullets in proportion to windFactor, up to the wind speed', () => {
    const wind = { x: 2, y: 0 };
    const heavy = bullet({ windFactor: 1 });
    const light = bullet({ windFactor: 0.1 });
    const immune = bullet({ windFactor: 0 });
    for (let i = 0; i < 600; i++) [heavy, light, immune].forEach((b) => stepBullet(b, wind));
    expect(heavy.dx).toBeCloseTo(2, 2);
    expect(light.dx).toBeCloseTo(0.2, 2);
    expect(immune.x).toBe(0);
    expect(heavy.x).toBeGreaterThan(light.x * 5);
  });

  it('ramps smoothly to its target', () => {
    const w = new Wind();
    w.set(1.5, 0, 60);
    w.step();
    expect(w.x).toBeGreaterThan(0);
    expect(w.x).toBeLessThan(0.1);
    for (let i = 0; i < 100; i++) w.step();
    expect(w.x).toBeCloseTo(1.5);
  });
});

describe('motion', () => {
  it('straight moves by velocity', () => {
    const b = bullet({ vx: 1, vy: -2 });
    stepBullet(b, still);
    expect([b.x, b.y]).toEqual([1, -2]);
  });

  it('sine wobbles sideways but keeps net heading', () => {
    const b = bullet({ vy: -5, motion: 'sine', amp: 1.2, freq: 0.15 });
    let maxX = 0;
    for (let i = 0; i < 84; i++) {
      stepBullet(b, still);
      maxX = Math.max(maxX, Math.abs(b.x));
    }
    expect(maxX).toBeGreaterThan(3);
    expect(Math.abs(b.x)).toBeLessThan(maxX);
    expect(b.y).toBeCloseTo(-5 * 84);
  });

  it('accel speeds up to maxSpeed and no further', () => {
    const b = bullet({ vx: 1, motion: 'accel', accel: 0.5, maxSpeed: 4 });
    for (let i = 0; i < 20; i++) stepBullet(b, still);
    expect(b.speed()).toBeCloseTo(4);
  });

  it('boomerang reverses vertical direction', () => {
    const b = bullet({ vy: -4, motion: 'boomerang', accel: 0.2 });
    for (let i = 0; i < 40; i++) stepBullet(b, still);
    expect(b.vy).toBeGreaterThan(0);
  });
});

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const sa = Array.from({ length: 10 }, () => a.next());
    const sb = Array.from({ length: 10 }, () => b.next());
    const sc = Array.from({ length: 10 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(sa.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

describe('homing', () => {
  it('turns toward the target by at most turnRate a tick, keeping its speed', () => {
    const b = bullet({ vx: 3, vy: 0, turnRate: 0.1, homeTicks: 100 });
    steerToward(b, 0, 100); // target straight below: a quarter turn away
    expect(Math.atan2(b.vy, b.vx)).toBeCloseTo(0.1);
    expect(b.speed()).toBeCloseTo(3);
  });

  it('ends up flying at the target, and stops homing when its ticks run out', () => {
    const b = bullet({ x: 0, y: 0, vx: 0, vy: -2, turnRate: 0.08, homeTicks: 60 });
    for (let i = 0; i < 60; i++) {
      steerToward(b, 200, 0);
      stepBullet(b, still);
    }
    expect(b.homeTicks).toBe(0);
    const aim = Math.atan2(0 - b.y, 200 - b.x);
    expect(Math.abs(Math.atan2(b.vy, b.vx) - aim)).toBeLessThan(0.05);
    const before = { vx: b.vx, vy: b.vy };
    steerToward(b, -500, 500);
    expect({ vx: b.vx, vy: b.vy }).toEqual(before);
  });
});

describe('return flight', () => {
  it('slows, turns round, and comes back to a moving anchor', () => {
    const b = bullet({ x: 100, y: 500, vx: 0, vy: -8, motion: 'return', accel: 0.2, maxSpeed: 8, radius: 6 });
    const anchor = { x: 100, y: 500 };
    let topY = b.y;
    let arrived = -1;
    for (let t = 0; t < 400 && arrived < 0; t++) {
      anchor.x += 0.5; // the ship moves while the shot is out
      if (stepReturn(b, anchor.x, anchor.y)) arrived = t;
      else stepBullet(b, still);
      topY = Math.min(topY, b.y);
    }
    expect(topY).toBeLessThan(400); // went well out first
    expect(arrived).toBeGreaterThan(0); // and was caught on the way back
    expect(Math.hypot(b.x - anchor.x, b.y - anchor.y)).toBeLessThan(b.radius + RETURN_CATCH + 8);
  });

  it('never goes faster than maxSpeed on the way back', () => {
    const b = bullet({ x: 0, y: 0, vx: 1, vy: 0, motion: 'return', accel: 0.5, maxSpeed: 4 });
    for (let t = 0; t < 30; t++) {
      stepReturn(b, 1000, 0);
      expect(b.speed()).toBeLessThanOrEqual(4 + 1e-9);
    }
  });
});

describe('screen wrap', () => {
  it('brings a bullet that leaves the top back in from the bottom, once', () => {
    const b = bullet({ x: 120, y: -10, vy: -3, radius: 5, wraps: 1 });
    expect(wrapTop(b, 640)).toBe(true);
    expect(b.y).toBe(645);
    expect(b.x).toBe(120);
    expect(b.vy).toBe(-3);
    b.y = -10;
    expect(wrapTop(b, 640)).toBe(false);
  });

  it('waits until the bullet is fully off screen', () => {
    const b = bullet({ y: -3, radius: 5, wraps: 1 });
    expect(wrapTop(b, 640)).toBe(false);
  });
});

describe('lances', () => {
  it('measure distance to the whole line trailing behind the head', () => {
    // Head at (100, 200) moving down, 50 px long: the line runs from y=150 to y=200.
    const b = bullet({ x: 100, y: 200, vx: 0, vy: 3, length: 50 });
    expect(distSqToBullet(b, 100, 170)).toBeCloseTo(0);
    expect(distSqToBullet(b, 104, 160)).toBeCloseTo(16);
    expect(distSqToBullet(b, 100, 140)).toBeCloseTo(100); // 10 px beyond the tail
    expect(distSqToBullet(b, 100, 210)).toBeCloseTo(100); // 10 px ahead of the head
  });

  it('treats ordinary bullets as points', () => {
    const b = bullet({ x: 0, y: 0, vx: 1 });
    expect(distSqToBullet(b, 3, 4)).toBeCloseTo(25);
  });
});

describe('comet trails', () => {
  it('keep the last TRAIL_LEN positions, newest last', () => {
    const b = bullet({});
    for (let t = 0; t < TRAIL_LEN + 3; t++) {
      b.x = t;
      pushTrail(b);
    }
    expect(b.trailN).toBe(TRAIL_LEN);
    const newest = b.trailX[(b.trailI - 1 + TRAIL_LEN) % TRAIL_LEN];
    const oldest = b.trailX[b.trailI];
    expect(newest).toBe(TRAIL_LEN + 2);
    expect(oldest).toBe(3);
  });

  it('are cleared when a bullet wraps, so no tail is drawn across the screen', () => {
    const b = bullet({ y: -10, radius: 5, wraps: 1 });
    pushTrail(b);
    wrapTop(b, 640);
    expect(b.trailN).toBe(0);
  });

  it('are cleared when a slot is reused', () => {
    const b = bullet({});
    pushTrail(b);
    b.reset();
    expect(b.trailN).toBe(0);
  });
});

describe('wrapping a returning bullet', () => {
  it('moves its anchor by the same amount, so it comes back the way it came', () => {
    const b = bullet({ y: -10, radius: 5, wraps: 1 });
    b.motion = 'return';
    b.anchor = 'point';
    b.anchorX = 100;
    b.anchorY = 150;
    wrapTop(b, 640);
    expect(b.y).toBe(645);
    expect(b.anchorY).toBe(150 + 655);
  });
});

describe('wrapping off the bottom', () => {
  it('brings a bullet with bottom wraps back in at the top, once', () => {
    const b = bullet({ y: 650, radius: 5, wrapsBottom: 1 });
    expect(wrapBottom(b, 640)).toBe(true);
    expect(b.y).toBe(-5);
    expect(b.wrapsBottom).toBe(0);
    b.y = 650;
    expect(wrapBottom(b, 640)).toBe(false);
  });
});

describe('ricochet (Bounce)', () => {
  /** Flies it until it leaves the bottom of the screen; returns the ticks taken, or -1. */
  function fly(b: Bullet, max = 3000): number {
    for (let t = 1; t <= max; t++) {
      stepBullet(b, { x: 0, y: 0 });
      wrapTop(b, 640);
      ricochet(b, 480);
      expect(b.x).toBeGreaterThanOrEqual(b.radius - 10);
      expect(b.x).toBeLessThanOrEqual(490 - b.radius);
      if (b.y > 640 + b.radius) return t;
    }
    return -1;
  }

  it('bounces off the sides and the top at full speed, and falls off the bottom', () => {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + 0.01;
      const b = bullet({ x: 240, y: 300, vx: 7 * Math.cos(a), vy: 7 * Math.sin(a), radius: 7, ricochet: true });
      expect(fly(b)).toBeGreaterThan(0);
      expect(b.speed()).toBeCloseTo(7);
    }
  });

  it('one sent off level is tipped down at the first wall, so it does not stay for ever', () => {
    const b = bullet({ x: 240, y: 300, vx: 7, vy: 0, radius: 7, ricochet: true });
    expect(fly(b)).toBeGreaterThan(0);
    expect(b.vy).toBeCloseTo(7 * RICOCHET_MIN_SLOPE);
  });

  it('with a wrap left it goes out of the top and in from the bottom, then bounces', () => {
    const b = bullet({ x: 240, y: 30, vx: 0, vy: -3, radius: 7, ricochet: true, wraps: 1 });
    for (let t = 0; t < 20; t++) {
      stepBullet(b, { x: 0, y: 0 });
      wrapTop(b, 640);
      ricochet(b, 480);
    }
    expect(b.wraps).toBe(0);
    expect(b.y).toBeGreaterThan(500);
    expect(b.vy).toBeLessThan(0);
    expect(fly(b)).toBeGreaterThan(0);
  });

  it('leaves other bullets alone', () => {
    const b = bullet({ x: -5, y: -5, vx: -1, vy: -1 });
    expect(ricochet(b, 480)).toBe(false);
  });
});

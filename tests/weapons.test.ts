import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { SHOTS } from '../src/bullets/shots';
import { BOOMERANG, CLUSTER, LASER, NEEDLE, ORB, SEEKER, SPREAD, WEAPONS } from '../src/weapons/weapons';

function fire(w: typeof NEEDLE, focus = false) {
  const pool = new BulletPool(32);
  w.fire({ x: 100, y: 500, focus, pool });
  return pool.active.slice(0, pool.count);
}

describe('weapons', () => {
  it('fire upward as player bullets tagged with their shot type (Cluster: backward)', () => {
    for (const w of WEAPONS.filter((x) => x !== LASER)) {
      const shots = fire(w);
      expect(shots.length).toBeGreaterThan(0);
      for (const b of shots) {
        expect(b.faction).toBe('player');
        expect(b.shot).toBe(w.shot);
        if (w === CLUSTER) expect(b.vy).toBeGreaterThan(0);
        else expect(b.vy).toBeLessThan(0);
        expect(b.speed()).toBeCloseTo(w.bullet.speed);
      }
    }
  });

  it('needle fires two parallel fast thin shots', () => {
    const shots = fire(NEEDLE);
    expect(shots).toHaveLength(2);
    expect(shots.every((b) => b.vx === 0 || Math.abs(b.vx) < 1e-9)).toBe(true);
    expect(shots[0].radius).toBeLessThan(ORB.bullet.radius);
  });

  it('spread fires a 5-way fan that narrows in focus mode', () => {
    const wide = fire(SPREAD);
    const narrow = fire(SPREAD, true);
    expect(wide).toHaveLength(5);
    const width = (s: typeof wide) => Math.max(...s.map((b) => b.vx)) - Math.min(...s.map((b) => b.vx));
    expect(width(narrow)).toBeLessThan(width(wide));
  });

  it('orb is slow, big, heavy, and fully wind-driven', () => {
    const [b] = fire(ORB);
    expect(b.speed()).toBeLessThan(NEEDLE.bullet.speed);
    expect(b.radius).toBeGreaterThan(NEEDLE.bullet.radius * 2);
    expect(b.windFactor).toBe(1);
    expect(b.motion).toBe('sine');
  });

  it('has one weapon per shot type, seven in all', () => {
    expect(WEAPONS).toHaveLength(7);
    expect(new Set(WEAPONS.map((w) => w.shot)).size).toBe(7);
  });

  it('seeker fires two homing shots angled outward', () => {
    const shots = fire(SEEKER);
    expect(shots).toHaveLength(2);
    expect(shots[0].vx).toBeLessThan(0);
    expect(shots[1].vx).toBeGreaterThan(0);
    for (const b of shots) {
      expect(b.turnRate).toBe(SHOTS.seeker.homing!.turnRate);
      expect(b.homeTicks).toBe(SHOTS.seeker.homing!.ticks);
    }
  });

  it('seeker shots are fewer and bigger than needle shots, with a comet tail', () => {
    expect(SEEKER.fireInterval).toBeGreaterThan(NEEDLE.fireInterval * 2);
    expect(SEEKER.bullet.radius).toBeGreaterThan(NEEDLE.bullet.radius);
    expect(SHOTS.seeker.look).toBe('comet');
    expect(SHOTS.boomerang.look).toBe('boomerang');
  });

  it('boomerang flies out on a return path back to the ship, and rides the wind', () => {
    const [b] = fire(BOOMERANG);
    expect(b.motion).toBe('return');
    expect(b.anchor).toBe('player');
    expect(b.returning).toBe(false);
    expect(b.power).toBeGreaterThan(ORB.bullet.power);
    expect(b.windFactor).toBeGreaterThan(0.4);
  });

  it('cluster fires a wind-carried shell that bursts on impact, not in flight', () => {
    const [b] = fire(CLUSTER);
    expect(b.emit).toBeNull();
    expect(SHOTS.cluster.impact).toBeDefined();
    expect(b.windFactor).toBeGreaterThan(0.8);
  });

  it('laser fires no bullets: it is a beam', () => {
    expect(fire(LASER)).toHaveLength(0);
    expect(SHOTS.laser.beam).toBeDefined();
  });

  it('cluster fires backward from the tail, and may wrap once off the bottom', () => {
    const [b] = fire(CLUSTER);
    expect(b.y).toBeGreaterThan(500);
    expect(b.wrapsBottom).toBe(1);
    expect(b.wraps).toBe(0);
  });
});

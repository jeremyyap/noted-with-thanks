import { describe, expect, it } from 'vitest';
import { BulletPool } from '../src/bullets/pool';
import { SHOTS } from '../src/bullets/shots';
import { BOUNCE, SPAM, STREAM, PING, PAYLOAD, CHASER, BROADCAST, WEAPONS } from '../src/weapons/weapons';

function fire(w: typeof PING, focus = false) {
  const pool = new BulletPool(32);
  w.fire({ x: 100, y: 500, focus, pool });
  return pool.active.slice(0, pool.count);
}

describe('weapons', () => {
  it('fire upward as player bullets tagged with their shot type (Spam: backward)', () => {
    for (const w of WEAPONS.filter((x) => x !== STREAM)) {
      const shots = fire(w);
      expect(shots.length).toBeGreaterThan(0);
      for (const b of shots) {
        expect(b.faction).toBe('player');
        expect(b.shot).toBe(w.shot);
        if (w === SPAM) expect(b.vy).toBeGreaterThan(0);
        else expect(b.vy).toBeLessThan(0);
        expect(b.speed()).toBeCloseTo(w.bullet.speed);
      }
    }
  });

  it('needle fires two parallel fast thin shots', () => {
    const shots = fire(PING);
    expect(shots).toHaveLength(2);
    expect(shots.every((b) => b.vx === 0 || Math.abs(b.vx) < 1e-9)).toBe(true);
    expect(shots[0].radius).toBeLessThan(PAYLOAD.bullet.radius);
  });

  it('spread fires a 5-way fan that narrows in focus mode', () => {
    const wide = fire(BROADCAST);
    const narrow = fire(BROADCAST, true);
    expect(wide).toHaveLength(5);
    const width = (s: typeof wide) => Math.max(...s.map((b) => b.vx)) - Math.min(...s.map((b) => b.vx));
    expect(width(narrow)).toBeLessThan(width(wide));
  });

  it('orb is slow, big, heavy, and fully wind-driven', () => {
    const [b] = fire(PAYLOAD);
    expect(b.speed()).toBeLessThan(PING.bullet.speed);
    expect(b.radius).toBeGreaterThan(PING.bullet.radius * 2);
    expect(b.windFactor).toBe(1);
    expect(b.motion).toBe('sine');
  });

  it('has one weapon per shot type, seven in all', () => {
    expect(WEAPONS).toHaveLength(7);
    expect(new Set(WEAPONS.map((w) => w.shot)).size).toBe(7);
  });

  it('seeker fires two homing shots angled outward', () => {
    const shots = fire(CHASER);
    expect(shots).toHaveLength(2);
    expect(shots[0].vx).toBeLessThan(0);
    expect(shots[1].vx).toBeGreaterThan(0);
    for (const b of shots) {
      expect(b.turnRate).toBe(SHOTS.chaser.homing!.turnRate);
      expect(b.homeTicks).toBe(SHOTS.chaser.homing!.ticks);
    }
  });

  it('seeker shots are fewer and bigger than needle shots, with a comet tail', () => {
    expect(CHASER.fireInterval).toBeGreaterThan(PING.fireInterval * 2);
    expect(CHASER.bullet.radius).toBeGreaterThan(PING.bullet.radius);
    expect(SHOTS.chaser.look).toBe('comet');
    expect(SHOTS.bounce.look).toBe('wings');
  });

  it('boomerang flies out on a return path back to the ship, and rides the wind', () => {
    const [b] = fire(BOUNCE);
    expect(b.motion).toBe('return');
    expect(b.anchor).toBe('player');
    expect(b.returning).toBe(false);
    expect(b.power).toBeGreaterThan(PAYLOAD.bullet.power);
    expect(b.windFactor).toBeGreaterThan(0.4);
  });

  it('cluster fires a wind-carried shell that bursts on impact, not in flight', () => {
    const [b] = fire(SPAM);
    expect(b.emit).toBeNull();
    expect(SHOTS.spam.impact).toBeDefined();
    expect(b.windFactor).toBeGreaterThan(0.8);
  });

  it('laser fires no bullets: it is a beam', () => {
    expect(fire(STREAM)).toHaveLength(0);
    expect(SHOTS.stream.beam).toBeDefined();
  });

  it('cluster fires backward from the tail, and may wrap once off the bottom', () => {
    const [b] = fire(SPAM);
    expect(b.y).toBeGreaterThan(500);
    expect(b.wrapsBottom).toBe(1);
    expect(b.wraps).toBe(0);
  });
});

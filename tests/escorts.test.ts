import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { stepEmitter } from '../src/bullets/emitter';
import { canHit, laserStrength } from '../src/bullets/laser';
import { bounceEdges, growLance, stepBullet, stepReturn } from '../src/bullets/motion';
import { BulletPool } from '../src/bullets/pool';
import type { Bullet } from '../src/bullets/bullet';
import { Rng } from '../src/core/rng';
import type { Enemy } from '../src/enemies/enemy';
import type { Arena } from '../src/stage/arena';
import { ESCORTS } from '../src/stage/escorts';
import { Kit } from '../src/stage/squads';
import { galleryWave, waveGalleryFromUrl } from '../src/stage/waveGallery';

const PLAIN_SWARM_BULLET = 4;

/** Plays an escort on its own for `ticks`, calling `look` with every bullet on every tick. */
function watch(name: string, ticks: number, look: (b: Bullet, t: number) => void): void {
  const enemies: Enemy[] = [];
  const pool = new BulletPool(4000);
  const player = { x: W / 2, y: H - 80 };
  const a = { pool, rng: new Rng(1), wind: { x: 0, y: 0 }, player, spawn: (e: Enemy) => (enemies.push(e), e) } as unknown as Arena;
  ESCORTS.find((e) => e.name === name)!.build(new Kit(a, 2, 'plain', []));
  for (let t = 0; t < ticks; t++) {
    for (const e of enemies) {
      e.t++;
      e.move(e);
      e.script?.step();
    }
    for (let i = pool.count - 1; i >= 0; i--) {
      const b = pool.active[i];
      look(b, t);
      const back = b.motion === 'return' && stepReturn(b, b.anchorX, b.anchorY);
      stepBullet(b, a.wind);
      bounceEdges(b, W, H);
      growLance(b);
      const gone = b.y > H + 40 + b.length || b.y < -200 - b.length;
      if (b.arming > 0) b.arming--;
      if (back || gone || (b.life > 0 && --b.life === 0) || stepEmitter(b, pool, player)) pool.release(b);
    }
  }
}

describe('escorts', () => {
  it.each(ESCORTS.map((e) => e.name))('%s: fires, with bullets at least twice the size of a plain swarm bullet', (name) => {
    let seen = 0;
    watch(name, 900, (b) => {
      if (b.arming > 0) return;
      seen++;
      // A laser is as wide as it is thick, and very long.
      if (b.length === 0) expect(b.radius).toBeGreaterThanOrEqual(2 * PLAIN_SWARM_BULLET);
    });
    expect(seen).toBeGreaterThan(0);
  });

  it.each(['lawyer', 'micromanager'])('%s: a thin line shows for a second where each laser will be, then all of it fires at once', (name) => {
    const ends = new Map<Bullet, { angle: number; from: number }>();
    let fired = 0;
    watch(name, 330, (b, t) => {
      if (b.length === 0) return;
      const angle = Math.atan2(b.vy, b.vx);
      const line = b.age > 0 ? ends.get(b) : undefined;
      if (!line) {
        expect(b.arming).toBeGreaterThan(55);
        ends.set(b, { angle, from: t });
      } else if (b.arming === 0) {
        fired++;
        expect(t - line.from).toBeGreaterThan(55);
        expect(angle).toBeCloseTo(line.angle, 5);
        // Longer than the screen from the first moment.
        expect(b.length).toBeGreaterThanOrEqual(Math.hypot(W, H) - 1);
      }
    });
    expect(ends.size).toBeGreaterThanOrEqual(3);
    expect(fired).toBeGreaterThan(0);
  });

  it('a laser fades in and out, and can only hit you in between, for about as long as before (24 ticks)', () => {
    const seen: { strength: number; hits: boolean }[] = [];
    let laser: Bullet | null = null;
    watch('lawyer', 330, (b) => {
      if (b.length === 0 || (laser && b !== laser)) return;
      if (laser && b.age === 0) return;
      laser = b;
      seen.push({ strength: laserStrength(b), hits: canHit(b) });
    });
    const first = seen.slice(0, 110);
    expect(first.filter((s) => s.strength > 0 && s.strength < 1).length).toBeGreaterThan(20);
    expect(first.every((s) => s.hits === (s.strength === 1))).toBe(true);
    const window = first.filter((s) => s.hits).length;
    expect(window).toBeGreaterThanOrEqual(23);
    expect(window).toBeLessThanOrEqual(26);
  });

  it('the consultant never stops firing', () => {
    let last = 0;
    let longest = 0;
    watch('consultant', 1200, (b, t) => {
      if (b.age !== 0) return;
      if (last) longest = Math.max(longest, t - last);
      last = t;
    });
    expect(last).toBeGreaterThan(1180);
    expect(longest).toBeLessThan(12);
  });

  it("the lift operator's shots rise from the bottom, and the fire warden's come from both sides", () => {
    watch('lift operator', 600, (b) => {
      expect(b.vy).toBeLessThan(0);
      if (b.age === 0) expect(b.y).toBeGreaterThan(H);
    });
    const from = new Set<number>();
    watch('fire warden', 600, (b) => {
      if (b.age === 0) from.add(Math.sign(b.x));
      expect(Math.abs(b.vy)).toBeLessThan(1e-9);
    });
    expect(from).toEqual(new Set([-1, 1]));
  });

  it("the auditor's small bullets stay put for three seconds before they drift off", () => {
    const start = new Map<Bullet, number>();
    watch('auditor', 900, (b) => {
      if (b.radius > 10) return;
      if (b.age === 0) start.set(b, b.x);
      else if (b.age <= 180) expect(b.x).toBe(start.get(b));
    });
    expect(start.size).toBeGreaterThan(3);
  });

  it("the recycler's rings reach the bottom of the screen, then come back", () => {
    let lowest = 0;
    let returned = false;
    watch('recycler', 700, (b) => {
      lowest = Math.max(lowest, b.y);
      if (b.returning && Math.hypot(b.x - b.anchorX, b.y - b.anchorY) < 60) returned = true;
    });
    expect(lowest).toBeGreaterThan(H - 40);
    expect(returned).toBe(true);
  });

  it("none of the auditor's bullets vanish: they all fly off the screen", () => {
    watch('auditor', 900, (b) => expect(b.life).toBe(0));
  });

  it("the security guard's wall always leaves a way through", () => {
    const rows = new Map<number, number[]>();
    watch('security guard', 900, (b, t) => {
      if (b.age === 0) rows.set(t, [...(rows.get(t) ?? []), b.x]);
    });
    expect(rows.size).toBeGreaterThan(1);
    for (const xs of rows.values()) {
      xs.sort((x, y) => x - y);
      // Flush with both edges, and closed but for the one gap.
      expect(xs[0]).toBeLessThanOrEqual(10);
      expect(xs[xs.length - 1]).toBeGreaterThanOrEqual(W - 10);
      const gaps = xs.slice(1).map((x, i) => x - xs[i]).filter((d) => d > 20);
      expect(gaps).toHaveLength(1);
      expect(gaps[0]).toBeGreaterThan(140);
    }
  });
});

describe('previewing escorts', () => {
  it('?escort=all shows every one in turn, and a swarm can be added', () => {
    const g = waveGalleryFromUrl('?escort=all&swarm=v')!;
    const names = ESCORTS.map((e) => e.name);
    const waves = [...names, names[0]].map((_, n) => galleryWave(new Rng(n), g, [], n));
    expect(waves.map((w) => w.parts[1].name)).toEqual([...names, names[0]]);
    expect(waves.every((w) => w.parts[0].shape === 'v')).toBe(true);
  });

  it('?escort=lawyer shows only that one, Plain unless told otherwise', () => {
    const w = galleryWave(new Rng(1), waveGalleryFromUrl('?escort=lawyer')!);
    expect(w.parts.map((p) => p.name)).toEqual(['lawyer']);
    expect(w.main).toBe('plain');
    expect(galleryWave(new Rng(1), waveGalleryFromUrl('?escort=lawyer&shields=blitz')!).main).toBe('blitz');
    expect(waveGalleryFromUrl('?escort=nobody')).toBeNull();
  });
});

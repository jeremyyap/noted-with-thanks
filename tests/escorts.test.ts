import { describe, expect, it } from 'vitest';
import { H, W } from '../src/config';
import { stepEmitter } from '../src/bullets/emitter';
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
      if (back || gone || (b.life > 0 && --b.life === 0) || stepEmitter(b, pool, player)) pool.release(b);
    }
  }
}

describe('escorts', () => {
  it.each(ESCORTS.map((e) => e.name))('%s: fires, with bullets at least twice the size of a plain swarm bullet', (name) => {
    let seen = 0;
    watch(name, 900, (b) => {
      if (b.harmless) return;
      seen++;
      // A laser is as wide as it is thick, and very long.
      if (b.length === 0) expect(b.radius).toBeGreaterThanOrEqual(2 * PLAIN_SWARM_BULLET);
    });
    expect(seen).toBeGreaterThan(0);
  });

  it("the lawyer's lasers come a second after harmless lines that show where", () => {
    let warned = -1;
    let fired = -1;
    let line = 0;
    let laser = 0;
    watch('lawyer', 220, (b, t) => {
      const angle = Math.atan2(b.vy, b.vx);
      if (b.harmless && warned < 0) [warned, line] = [t, angle];
      if (!b.harmless && fired < 0) [fired, laser] = [t, angle];
    });
    expect(warned).toBeGreaterThanOrEqual(0);
    expect(fired - warned).toBe(60);
    expect(laser).toBeCloseTo(line, 5);
  });

  it("the recycler's shots turn round low on the screen and go back up", () => {
    let lowest = 0;
    let returned = false;
    watch('recycler', 700, (b) => {
      lowest = Math.max(lowest, b.y);
      if (b.returning && b.y < 150) returned = true;
    });
    expect(lowest).toBeGreaterThan(H * 0.75);
    expect(lowest).toBeLessThan(H);
    expect(returned).toBe(true);
  });

  it("the security guard's wall always leaves a way through", () => {
    const rows = new Map<number, number[]>();
    watch('security guard', 900, (b, t) => {
      if (b.age === 0) rows.set(t, [...(rows.get(t) ?? []), b.x]);
    });
    expect(rows.size).toBeGreaterThan(1);
    for (const xs of rows.values()) {
      const edges = [0, ...xs.sort((x, y) => x - y), W];
      expect(Math.max(...edges.slice(1).map((x, i) => x - edges[i]))).toBeGreaterThan(120);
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

import { describe, expect, it } from 'vitest';
import { GRID_COLS, GRID_GAP, GridField } from '../src/render/gridField';

const at = (x: number, y: number) => (y / GRID_GAP) * GRID_COLS + x / GRID_GAP;
const biggest = (f: GridField) => Math.max(...f.ox.map(Math.abs), ...f.oy.map(Math.abs));
const run = (f: GridField, ticks: number, pulls: Parameters<GridField['step']>[0] = []) => {
  for (let i = 0; i < ticks; i++) f.step(pulls);
};

describe('GridField', () => {
  it('stays flat with nothing on it', () => {
    const f = new GridField();
    run(f, 60);
    expect(biggest(f)).toBe(0);
  });

  it('bends toward an enemy and away from the ship', () => {
    const side = at(280, 320);
    const enemy = new GridField();
    run(enemy, 60, [{ x: 240, y: 320, reach: 90, force: 0.75, color: 0xff0000 }]);
    expect(enemy.ox[side]).toBeLessThan(-1);
    const ship = new GridField();
    run(ship, 60, [{ x: 240, y: 320, reach: 90, force: -0.7, color: 0xff0000 }]);
    expect(ship.ox[side]).toBeGreaterThan(1);
  });

  it('takes the colour of what is near, and only near', () => {
    const f = new GridField();
    const base = f.color[at(0, 0)];
    f.step([{ x: 240, y: 320, reach: 90, force: 0, color: 0xff0000 }]);
    expect(f.color[at(240, 320)] >> 16).toBeGreaterThan(200);
    expect(f.color[at(0, 0)]).toBe(base);
  });

  it('settles again after a shockwave, and stays within bounds under many', () => {
    const f = new GridField();
    f.push(240, 320, 2.5);
    run(f, 10);
    expect(biggest(f)).toBeGreaterThan(1);
    run(f, 400);
    expect(biggest(f)).toBeLessThan(0.1);
    for (let i = 0; i < 100; i++) f.push(240, 320, 5);
    run(f, 40);
    expect(Number.isFinite(biggest(f))).toBe(true);
  });
});

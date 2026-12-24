import { expect, it } from 'vitest';
import { drawOrder } from '../src/bullets/drawOrder';
import { BulletPool } from '../src/bullets/pool';

it('draws bigger bullets under smaller ones, and older ones under newer ones of the same size', () => {
  const pool = new BulletPool(8);
  const make = (radius: number, age: number) => Object.assign(pool.alloc()!, { radius, age });
  const [small, old, giant, young, twin] = [make(4, 90), make(10, 50), make(40, 1), make(10, 5), make(10, 5)];
  const right = [giant, old, young, twin, small];
  expect([small, old, giant, young, twin].sort(drawOrder)).toEqual(right);
  // Whatever order the pool has them in by now.
  expect([twin, young, small, giant, old].sort(drawOrder)).toEqual(right);
});

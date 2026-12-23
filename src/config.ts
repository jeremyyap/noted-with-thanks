/** Logical playfield size in pixels. Everything in the simulation uses these units. */
export const W = 480;
export const H = 640;

/** Simulation runs at a fixed 60 ticks per second; velocities are in px per tick. */
export const TICK_MS = 1000 / 60;

/**
 * How fast enemies' own bullets fly, as a share of the speeds written in their patterns
 * (src/enemies): the same paths, slower. Not lasers or pushback.
 */
export const ENEMY_PACE = 0.8;

export const PLAYER = {
  speed: 4.2,
  focusSpeed: 1.8,
  hitbox: 3,
  startX: W / 2,
  startY: H - 80,
  margin: 12,
  /** Lives at the start of a run; beating a boss gives one more. */
  lives: 3,
  invulnTicks: 120,
  /** Bombs at the start of a run, and again after losing a life. */
  bombs: 3,
  /** Ticks you can't be hit after using a bomb. */
  bombInvulnTicks: 90,
};

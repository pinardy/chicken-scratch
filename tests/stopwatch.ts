import { Box, World } from 'planck';

/*
 * For tests that something is cheap. How long it takes says as much about the machine as about the game, and the one
 * that publishes the game is shared. So a fixed piece of work is timed right before and after, and whatever that takes
 * too long is taken off. A limit still means milliseconds: those on the machine that the limits were set on.
 */

/** What the fixed piece of work takes there, with nothing else going on. */
const USUAL = 28;

/**
 * Piles of boxes that come down: the same sort of work as the game does, and none of its code. About as long as what is
 * timed, because a machine that is shared stops now and then, and something short would never notice.
 */
const piles = (): void => {
  for (let i = 0; i < 10; i++) pile();
};

function pile(): void {
  const world = new World({ gravity: { x: 0, y: -10 } });
  world.createBody().createFixture(new Box(10, 0.5));
  for (let i = 0; i < 20; i++) world.createDynamicBody({ position: { x: (i % 5) * 0.9, y: 1.2 + Math.floor(i / 5) * 1.1 }, angle: i }).createFixture(new Box(0.4, 0.4), 1);
  for (let i = 0; i < 30; i++) world.step(1 / 60);
}

function took(work: () => void): number {
  const from = performance.now();
  work();
  return performance.now() - from;
}

let warm = false;

export interface Stopwatch {
  /** Milliseconds of the quickest go so far. */
  best: number;
  time(work: () => void): void;
}

export function stopwatch(): Stopwatch {
  // The first few times are slow whatever the machine.
  if (!warm) for (let i = 0; i < 4; i++) piles();
  warm = true;
  return {
    best: Infinity,
    time(work) {
      const before = took(piles);
      const ms = took(work);
      const pace = (before + took(piles)) / 2 / USUAL;
      // A quick machine makes no limit stricter.
      this.best = Math.min(this.best, ms / Math.max(1, pace));
    },
  };
}

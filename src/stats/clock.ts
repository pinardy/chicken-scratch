import { addStats } from './store';

/*
 * Time played. The clock runs while there is a board on screen, in a page that is in sight, with no sheet over it. A
 * phone that was left lying on the table is not playing: a minute after the last touch, key or move of the mouse the
 * clock stops, and it goes on with the next. That minute counts, as thinking and watching are part of it.
 *
 * There is no timer behind it. How much there is to add is worked out whenever something happens.
 */

/** This long after the last sign of life the player still counts as playing (ms). */
export const LULL = 60_000;

/** The arithmetic of it, with the time as something it is told (ms). */
export class PlayClock {
  /** Up to when time has been counted. Null while the clock is stopped. */
  private from: number | null = null;
  private touched = 0;
  private kept = 0;

  start(now: number): void {
    if (this.from !== null) return;
    this.from = now;
    this.touched = now;
  }

  /** A sign of life. */
  touch(now: number): void {
    if (this.from === null) return;
    this.count(now);
    this.touched = now;
  }

  stop(now: number): void {
    this.count(now);
    this.from = null;
  }

  /** The whole seconds since this was last asked. What is left over waits for the next time. */
  take(now: number): number {
    this.count(now);
    const seconds = Math.floor(this.kept / 1000);
    this.kept -= seconds * 1000;
    return seconds;
  }

  private count(now: number): void {
    if (this.from === null || now <= this.from) return;
    this.kept += Math.max(0, Math.min(now, this.touched + LULL) - this.from);
    this.from = now;
  }
}

const clock = new PlayClock();

/** Seconds played that are not saved yet, for whoever is about to save something else as well. */
export const takeTime = (): number => clock.take(performance.now());

function saveTime(): void {
  const time = takeTime();
  if (time) addStats({ counts: { time } });
}

/** Whenever the page goes out of sight, which may be the last that is heard of it. */
export function onAway(fn: () => void): () => void {
  const look = () => document.hidden && fn();
  document.addEventListener('visibilitychange', look);
  window.addEventListener('pagehide', fn);
  return () => {
    document.removeEventListener('visibilitychange', look);
    window.removeEventListener('pagehide', fn);
  };
}

const LIFE = ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'wheel'] as const;

/** A board is on screen and can be played on. Returns what to call when that is over. */
export function runClock(): () => void {
  const go = () => {
    if (!document.hidden) clock.start(performance.now());
  };
  const halt = () => {
    clock.stop(performance.now());
    saveTime();
  };
  const touch = () => {
    // Back from the browser's own memory, a page may not hear that it is in sight again.
    go();
    clock.touch(performance.now());
  };
  go();
  const back = () => go();
  const unhook = onAway(halt);
  document.addEventListener('visibilitychange', back);
  for (const type of LIFE) window.addEventListener(type, touch, { capture: true, passive: true });
  return () => {
    halt();
    unhook();
    document.removeEventListener('visibilitychange', back);
    for (const type of LIFE) window.removeEventListener(type, touch, { capture: true });
  };
}

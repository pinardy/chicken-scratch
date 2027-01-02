import { expect } from 'vitest';
import type { Game } from '../src/game/engine';

/**
 * What an Attempt has over a Game, how far the current frame is between two steps, and the pen in the player's hand, which stays
 * the one it is when a shape is undone. None of them is state of the board.
 */
const NOT_STATE = new Set(['inputs', 'steps', 'waiting', 'holdAt', 'aims', 'acc', 'alpha', 'stops', 'askedTip', 'tippedAt', 'penPicked']);

/**
 * Everything there is to know about a game, physics engine and all: every object reachable from it, with every
 * number in full. Whatever a mechanic keeps in its Game is compared without this test knowing about it.
 */
export function stateOf(game: Game): string {
  const seen = new Map<object, number>();
  const out: string[] = [];
  const todo: object[] = [];
  const show = (v: unknown): string => {
    if (typeof v === 'function') return 'fn';
    if (typeof v !== 'object' || v === null) return Object.is(v, -0) ? '-0' : String(v);
    // Planck's stock of blank objects to reuse, which asking "can I draw here?" adds to. Nothing in it is read.
    if ('_allocateCount' in v) return 'pool';
    // Contacts come out of such a stock too, with old numbers in whatever they aren't using.
    if ('pointCount' in v && 'points' in v) {
      const { pointCount, points, ...rest } = v as { pointCount: number; points: object[] };
      return pointCount ? `${show(rest)}${points.slice(0, pointCount).map(show)}` : 'apart';
    }
    let id = seen.get(v);
    if (id === undefined) {
      seen.set(v, (id = seen.size));
      todo.push(v);
    }
    return `#${id}`;
  };
  show(game);
  for (let i = 0; i < todo.length; i++) {
    const o = todo[i];
    const parts =
      o instanceof Map
        ? [...o].map(([k, v]) => `${show(k)}=>${show(v)}`)
        : o instanceof Set
          ? [...o].map(show)
          : Object.entries(o).flatMap(([k, v]) => (o === game && NOT_STATE.has(k) ? [] : `${k}:${show(v)}`));
    out.push(`#${i} ${parts.join(' ')}`);
  }
  return out.join('\n');
}

/** Where they part, instead of two walls of text. */
export function expectSame(a: string, b: string, what: string): void {
  if (a === b) return;
  const [x, y] = [a.split('\n'), b.split('\n')];
  const i = x.findIndex((line, n) => line !== y[n]);
  expect(x[i], `${what}, object ${i}`).toBe(y[i]);
  expect(x.length, what).toBe(y.length);
}

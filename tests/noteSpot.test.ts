import { expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { clearTop } from '../src/game/noteSpot';
import type { PieceDef } from '../src/game/types';
import { board } from './board';

const shelf = (id: string, x: number, y: number, w: number): PieceDef => ({ id, shape: { kind: 'box', w, h: 0.4 }, x, y, fixed: true });
const NOTE = { top: 13.5, w: 7, h: 0.8 };

it('leaves the note at the top if it is in no one\u2019s way there', () => {
  expect(clearTop(board([shelf('a', 5, 11, 4), shelf('b', 0.5, 13, 0.8)]), 5, NOTE)).toBe(13.5);
});

it('goes below what it would cover, and between two of them if there is room', () => {
  const g = board([shelf('a', 5, 13, 4), shelf('b', 5, 10, 4)]);
  const top = clearTop(g, 5, NOTE);
  expect(top).toBeLessThan(12.8);
  expect(top - NOTE.h).toBeGreaterThan(10.2);
});

it('covers as little as it can if the board is full', () => {
  const rows = Array.from({ length: 13 }, (_, i) => shelf(`s${i}`, 5, 1 + i, i === 8 ? 0.4 : 9));
  const top = clearTop(board(rows), 5, NOTE);
  expect(top).toBeGreaterThan(9);
  expect(top - NOTE.h).toBeLessThan(9.5);
});

it('lies over a shelf rather than over a hen or her basket, where small boards leave no room that is clear', () => {
  const level = LEVELS.find((l) => l.id === 'triplets-crowd')!;
  for (const h of [1.35, 1.6]) {
    const top = clearTop(new Game(level), 5, { top: 13.6, w: 9, h });
    for (const { shape, y } of level.pieces) {
      if (shape.kind !== 'ball' && shape.kind !== 'cup') continue;
      const half = shape.kind === 'ball' ? shape.r : shape.h / 2;
      expect(y - half >= top || y + half <= top - h).toBe(true);
    }
  }
});

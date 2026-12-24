import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/game/levels';
import { neighbour } from '../src/game/neighbours';
import { isUnlocked } from '../src/game/storage';

const done = (...at: number[]) => Object.fromEntries(at.map((i) => [LEVELS[i].id, { stars: 1, time: 9, shapes: 1 }]));

describe('the arrows to the levels either side', () => {
  it('name the level they lead to', () => {
    expect(neighbour(LEVELS, 0, 'next', {})).toEqual({ index: 1, open: true, label: `Next level: 2, ${LEVELS[1].title}` });
    expect(neighbour(LEVELS, 1, 'prev', {}).label).toBe(`Previous level: 1, ${LEVELS[0].title}`);
  });

  it('say why a level is shut, and open once it is not', () => {
    const shut = neighbour(LEVELS, 1, 'next', {});
    expect(shut.open).toBe(false);
    expect(shut.label).toBe('Next level: 3, locked. Solve an earlier Easy level to open it');
    expect(neighbour(LEVELS, 1, 'next', done(1)).open).toBe(true);
  });

  it('go nowhere past either end', () => {
    expect(neighbour(LEVELS, 0, 'prev', {}).open).toBe(false);
    expect(neighbour(LEVELS, LEVELS.length - 1, 'next', done(...LEVELS.keys())).open).toBe(false);
  });

  it('keep to the same rule as the barn', () => {
    const progress = done(0, 3, 9, 40);
    for (let i = 1; i < LEVELS.length; i++) expect(neighbour(LEVELS, i - 1, 'next', progress).open).toBe(isUnlocked(i, LEVELS, progress));
  });
});

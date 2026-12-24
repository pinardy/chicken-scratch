import { describe, expect, it } from 'vitest';
import { CHEER_MS, cheerFor, scrapAt, throwConfetti } from '../src/game/cheer';
import type { Result } from '../src/game/types';
import { boast, fileName, fitTitle, plain, wrap } from '../src/share/words';

const result: Result = { time: 4.24, shapes: 1, stars: 3, underTime: true, underShapes: true };

describe('how much fuss a win gets', () => {
  it('goes all out for three stars that are new, or better than ever', () => {
    expect(cheerFor(3, undefined, false, false)).toBe('burst');
    expect(cheerFor(3, 2, true, false)).toBe('burst');
    expect(cheerFor(3, 3, true, false)).toBe('burst');
  });

  it('keeps it small for lesser wins and for three stars over again', () => {
    expect(cheerFor(1, undefined, false, false)).toBe('puff');
    expect(cheerFor(2, 1, true, false)).toBe('puff');
    expect(cheerFor(3, 3, false, false)).toBe('puff');
    expect(cheerFor(1, 3, false, true)).toBe('puff');
  });

  it('lets a win pass that got the player nowhere new', () => {
    expect(cheerFor(1, 1, false, false)).toBeNull();
    expect(cheerFor(2, 3, false, false)).toBeNull();
  });
});

describe('confetti', () => {
  const END = CHEER_MS / 1000;

  it('is gone in the end', () => {
    expect(END).toBeLessThanOrEqual(2.5);
    for (const s of throwConfetti('burst', 'behind', 10)) expect(scrapAt(s, END).alpha).toBe(0);
  });

  it('flies up from both bottom corners and is on its way down by the end', () => {
    const all = throwConfetti('burst', 'behind', 10);
    for (const side of [true, false]) expect(all.filter((s) => s.x < 5 === side).length).toBe(all.length / 2);
    for (const s of all) {
      const [early, late] = [scrapAt(s, 0.4), scrapAt(s, END)];
      expect(early.y).toBeGreaterThan(2);
      expect(scrapAt(s, END - 0.1).y).toBeGreaterThan(late.y);
      // High enough to be seen over the card, but not thrown away over the top of the board.
      expect(Math.max(...[0.5, 0.8, 1.1].map((t) => scrapAt(s, t).y))).toBeLessThan(15);
    }
  });

  it('only sends a little of it across the card', () => {
    for (const cheer of ['burst', 'puff'] as const) {
      expect(throwConfetti(cheer, 'front', 10).length).toBeLessThan(throwConfetti(cheer, 'behind', 10).length);
    }
  });
});

describe('the words that go with a picture', () => {
  it('names the level, how it went, and where to play', () => {
    expect(boast({ result, title: 'Seesaw', number: 12 })).toBe(
      'I solved Level 12, Seesaw, in Chicken Scratch: 3 stars with 1 shape in 4.2 s. https://pinardy.github.io/chicken-scratch/',
    );
    expect(boast({ result: { ...result, stars: 1, shapes: 2 }, title: 'Mine', link: () => 'https://x.test/#l=abc' })).toBe(
      'I solved the level \u201cMine\u201d in Chicken Scratch: 1 star with 2 shapes in 4.2 s. https://x.test/#l=abc',
    );
  });

  it('gives the file a name that is safe whatever the level is called', () => {
    expect(fileName(12)).toBe('chicken-scratch-level-12.png');
    expect(fileName()).toBe('chicken-scratch-win.png');
  });

  it('makes one plain line out of a stranger\u2019s title', () => {
    expect(plain('  a\n\tb\u202Ec\u0000 ')).toBe('a bc');
    const family = '\u{1F468}\u200D\u{1F467}';
    expect(plain(family)).toBe(family);
  });
});

describe('fitting a title into the frame', () => {
  // Every character is as wide as the font is high.
  const measure = (text: string, size: number) => [...text].length * size;
  const fits = (max: number) => (text: string) => [...text].length <= max;

  it('takes the largest size that fits on one line', () => {
    expect(fitTitle('abcde', [100, 50], 500, measure)).toEqual({ size: 100, lines: ['abcde'] });
    expect(fitTitle('abcdef', [100, 50], 500, measure)).toEqual({ size: 50, lines: ['abcdef'] });
    expect(fitTitle('hello wide world', [100, 50], 500, measure)).toEqual({ size: 50, lines: ['hello wide', 'world'] });
  });

  it('breaks between words, and ends with an ellipsis if there is more', () => {
    expect(wrap('one two three four', 2, fits(8))).toEqual(['one two', 'three f\u2026']);
    expect(wrap('one two', 2, fits(8))).toEqual(['one two']);
  });

  it('breaks a word that is too wide for a line, but never a character', () => {
    expect(wrap('aaaaaaaaaa', 2, fits(6))).toEqual(['aaaaaa', 'aaaa']);
    expect(wrap('\u{1F414}'.repeat(9), 2, fits(3))).toEqual(['\u{1F414}'.repeat(3), `${'\u{1F414}'.repeat(2)}\u2026`]);
  });

  it('copes with nothing, and with no room at all', () => {
    expect(wrap('', 2, fits(5))).toEqual([]);
    expect(wrap('abc', 2, fits(0)).length).toBeLessThanOrEqual(2);
  });
});

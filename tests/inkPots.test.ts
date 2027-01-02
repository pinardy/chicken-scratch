import { describe, expect, it } from 'vitest';
import { inkForKey, moreAt, potKey, POT, potLayout, scrollToPot, type PotLayout } from '../src/components/inkPots';
import { INK_IDS } from '../src/game/inks';
import { LEVELS } from '../src/game/levels';

/** How wide each pot comes out, at the least, in a layout that was given `width` pixels. */
function narrowest(layout: PotLayout, count: number, width: number, gap: number): number {
  if (layout.kind === 'strip') return layout.pot;
  const columns = layout.kind === 'rows' ? layout.columns : count;
  return (width - (columns - 1) * gap) / columns;
}

describe('which layout the pots of ink get', () => {
  it('keeps a few pots side by side, one tap away, on every screen', () => {
    // The room under the board of a 360 px phone, and beside the board of a phone on its side.
    for (const width of [344, 374, 352]) for (let n = 2; n <= 7; n++) expect(potLayout(n, width, 2.4)).toEqual({ kind: 'row' });
  });

  it('has every built-in level in one row on the narrowest phone', () => {
    const most = Math.max(...LEVELS.map((l) => l.inks?.length ?? 1));
    expect(potLayout(most, 344, 2.4).kind).toBe('row');
  });

  it('scrolls sideways under the board once they no longer fit', () => {
    expect(potLayout(8, 344, 2.2).kind).toBe('strip');
    expect(potLayout(9, 344, 2.2).kind).toBe('strip');
    expect(potLayout(9, 374, 2.3).kind).toBe('strip');
    // Eight still fit on a 390 px phone, only just.
    expect(potLayout(8, 374, 2.3)).toEqual({ kind: 'row' });
  });

  it('goes into even rows where there is height for them', () => {
    expect(potLayout(8, 352, 6.4, 2)).toEqual({ kind: 'rows', columns: 4 });
    expect(potLayout(9, 352, 6.4, 2)).toEqual({ kind: 'rows', columns: 5 });
    expect(potLayout(7, 352, 6.4, 2)).toEqual({ kind: 'row' });
    // Too narrow even for two rows: a strip after all.
    expect(potLayout(9, 200, 6.4, 2).kind).toBe('strip');
    expect(potLayout(9, 200, 6.4, 3)).toEqual({ kind: 'rows', columns: 3 });
  });

  it('never makes a pot narrower than a finger, whatever the room', () => {
    for (let width = 120; width <= 1400; width += 7) {
      for (let n = 2; n <= INK_IDS.length; n++) {
        for (const gap of [2, 4, 6.4]) {
          for (const rows of [1, 2]) {
            const layout = potLayout(n, width, gap, rows);
            const pot = narrowest(layout, n, width, gap);
            // A row is only chosen when it fits, so there the pots are at least this wide.
            expect(pot, `${n} pots in ${width} px, ${rows} rows`).toBeGreaterThanOrEqual(POT - 0.02);
          }
        }
      }
    }
  });

  it('cuts a pot in half at the edge of a strip, to show that there are more', () => {
    for (const [n, width, gap] of [[9, 344, 2.4], [9, 374, 4], [8, 344, 4], [9, 300, 2]] as const) {
      const layout = potLayout(n, width, gap);
      if (layout.kind !== 'strip') throw new Error('not a strip');
      const shown = (width + gap) / (layout.pot + gap);
      expect(shown % 1).toBeCloseTo(0.5, 1);
      expect(shown).toBeLessThan(n);
      // Wide enough for its name, not so wide that few are in reach.
      expect(layout.pot).toBeLessThan(POT * 1.3);
    }
  });

  it('waits for the page before deciding anything', () => {
    expect(potLayout(9, 0, 4)).toEqual({ kind: 'row' });
    expect(potLayout(1, 20, 4)).toEqual({ kind: 'row' });
  });
});

describe('a strip of pots', () => {
  // Nine pots of 50 px with 4 px between them, 6 px of padding at either end, in a window of 356 px.
  const view = (left: number) => ({ left, width: 356, total: 6 + 9 * 50 + 8 * 4 + 6 });
  const pot = (i: number) => ({ left: 6 + i * 54, width: 50 });

  it('leaves a pot that is in view where it is', () => {
    expect(scrollToPot(pot(0), view(0), 25)).toBe(0);
    expect(scrollToPot(pot(3), view(0), 25)).toBe(0);
    expect(scrollToPot(pot(4), view(100), 25)).toBe(100);
  });

  it('brings the picked pot into view with half of the next one, and no further', () => {
    // The seventh is cut off by the right edge: 6 + 6 * 54 + 50 = 380 > 356.
    const to = scrollToPot(pot(6), view(0), 25);
    expect(to).toBe(380 + 25 - 356);
    expect(pot(7).left).toBeLessThan(to + 356);
    // And back to the left again.
    expect(scrollToPot(pot(1), view(138), 25)).toBe(pot(1).left - 25);
  });

  it('stops at the ends', () => {
    const end = view(0).total - 356;
    expect(scrollToPot(pot(8), view(0), 25)).toBe(end);
    expect(scrollToPot(pot(0), view(end), 25)).toBe(0);
    // Everything fits: nowhere to go.
    expect(scrollToPot({ left: 300, width: 50 }, { left: 0, width: 400, total: 380 }, 25)).toBe(0);
  });

  it('gets to every pot from anywhere', () => {
    for (let from = 0; from < 9; from++) {
      for (let to = 0; to < 9; to++) {
        const at = scrollToPot(pot(from), view(0), 25);
        const then = scrollToPot(pot(to), view(at), 25);
        expect(pot(to).left).toBeGreaterThanOrEqual(then);
        expect(pot(to).left + 50).toBeLessThanOrEqual(then + 356);
      }
    }
  });

  it('marks the ends that have more beyond them', () => {
    const end = view(0).total - 356;
    expect(moreAt(view(0))).toEqual({ start: false, end: true });
    expect(moreAt(view(60))).toEqual({ start: true, end: true });
    expect(moreAt(view(end))).toEqual({ start: true, end: false });
    // Half a pixel off, as a zoomed page may be, is not more.
    expect(moreAt(view(end - 0.6))).toEqual({ start: true, end: false });
    expect(moreAt({ left: 0, width: 400, total: 400 })).toEqual({ start: false, end: false });
  });
});

describe('number keys', () => {
  it('pick the ink with that number, counting from 1, and 0 is the tenth, and then come -, =, `, [, ] and \\', () => {
    expect([...'1234567890-=`[]\\'].map((key) => inkForKey(key, INK_IDS))).toEqual([...INK_IDS]);
    expect(INK_IDS.map((_, i) => inkForKey(potKey(i), INK_IDS))).toEqual([...INK_IDS]);
    expect(inkForKey('2', ['normal', 'ice'])).toBe('ice');
  });

  it('do nothing where there is no such pot', () => {
    expect(inkForKey('3', ['normal', 'ice'])).toBeUndefined();
    expect(inkForKey('0', ['normal', 'ice'])).toBeUndefined();
    expect(inkForKey('-', ['normal', 'ice'])).toBeUndefined();
    expect(potKey(16)).toBe('');
    for (const key of ['a', 'F1', '10', ' ', 'Enter', '']) expect(inkForKey(key, INK_IDS)).toBeUndefined();
  });
});

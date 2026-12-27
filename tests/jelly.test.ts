import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { GIVE, MELTS, describeJelly, jellyOutline } from '../src/game/jelly';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board as still, run } from './board';
import { jumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const jelly = (x: number, y: number, wobbles = 5, w = 1.4, h = 1.4, id = 'jelly'): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, jelly: wobbles });
const bale = (x: number, y: number, w = 1.4, h = 1.4): PieceDef => ({ id: 'jelly', shape: { kind: 'box', w, h }, x, y, skin: 'hay' });
const shelf = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const egg = (x: number, y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'egg', fragile: 5 });
const at = (g: Game, id: string) => g.body(id)!.getPosition();
/** A board under way, with something drawn in the corner. */
const board = (pieces: PieceDef[], extra?: Partial<LevelDef>): Game => {
  const g = still(pieces, extra);
  expect(g.drawShape([[0.3, 13.6], [0.4, 13.6]])).toBe(true);
  return g;
};
/** Two shelves at 6 m with a gap between them. */
const gap = (wide: number) => [shelf('left', (4.9 - wide / 2) / 2 + 0.05, 5.85, 4.9 - wide / 2), shelf('right', 5 + wide / 2 + (4.9 - wide / 2) / 2, 5.85, 4.9 - wide / 2)];

describe('weight', () => {
  it('sinks in, the more so the softer it is, and comes out again when it is gone', () => {
    const sunk = [1, 5, 10].map((wobbles) => {
      const g = board([jelly(5, 0.5, wobbles, 1.6, 1), hen(5, 1.45)]);
      run(g, 5);
      const deep = at(g, 'jelly').y + 0.5 + 0.45 - at(g, 'hen').y;
      const low = at(g, 'jelly').y;
      g.body('hen')!.setActive(false);
      g.body('jelly')!.setAwake(true);
      run(g, 3);
      expect(at(g, 'jelly').y).toBeGreaterThanOrEqual(low);
      return deep;
    });
    expect(sunk[0]).toBeGreaterThan(0.02);
    expect(sunk[1]).toBeGreaterThan(sunk[0] * 1.3);
    expect(sunk[2]).toBeGreaterThan(sunk[1] * 1.5);
    expect(sunk[2]).toBeLessThan(GIVE);
  });

  it('never goes further than it gives, however much there is', () => {
    const iron = Array.from({ length: 4 }, (_, i): PieceDef => ({ id: `iron${i}`, shape: { kind: 'box', w: 1.4, h: 1 }, x: 5, y: 1.95 + i * 1.02, metal: true, density: 6 }));
    const g = board([shelf('l', 4.1, 3, 0.3, 6), shelf('r', 5.9, 3, 0.3, 6), jelly(5, 0.7, 10), ...iron]);
    let least = Infinity;
    run(g, 6, () => (least = Math.min(least, at(g, 'iron0').y - 0.5)));
    // Both from above and from below.
    expect(at(g, 'jelly').y).toBeGreaterThan(0.7 - GIVE * 1.4 - 0.06);
    expect(least).toBeGreaterThan(1.4 * (1 - 2 * GIVE) - 0.1);
  });

  it('comes to rest, and the board with it', () => {
    const g = board([jelly(2, 2, 1), jelly(5, 2, 5), jelly(8, 3, 10), jelly(5, 4, 3, 1.4, 1, 'top')]);
    run(g, 25);
    expect(g.isMoving()).toBe(false);
    expect(g.jellies!.busy).toBe(false);
  });
});

describe('a fall', () => {
  it('does an egg no harm from any height, onto jelly or with jelly on top of it', () => {
    for (const wobbles of [1, 5, 10]) {
      expect(run(board([jelly(5, 0.7, wobbles), egg(5, 13)]), 4).eggs!.spill, `onto ${wobbles}`).toBeNull();
      expect(run(board([egg(5, 0.35), jelly(5, 12, wobbles)]), 4).eggs!.spill, `under ${wobbles}`).toBeNull();
    }
    expect(run(board([bale(5, 0.7), egg(5, 13)]), 4).eggs!.spill).not.toBeNull();
    expect(run(board([egg(5, 0.35), bale(5, 12)]), 4).eggs!.spill).not.toBeNull();
    // On the grass next to it, an egg is as fragile as ever.
    expect(run(board([jelly(5, 0.7), egg(8, 5)]), 4).eggs!.spill).not.toBeNull();
  });

  it('breaks nothing under it either', () => {
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 1.2, h: 1.2 }, x: 5, y: 0.6, breaks: 5 };
    const pane: PieceDef = { id: 'crate', shape: { kind: 'box', w: 3, h: 0.2 }, x: 5, y: 3, fixed: true, skin: 'glass', breaks: 4 };
    for (const thing of [crate, pane]) {
      const broken = (p: PieceDef) => {
        const g = run(board([thing, p]), 3);
        return g.crates!.isBroken(g.body('crate')!);
      };
      expect(broken(jelly(5, 10))).toBe(false);
      expect(broken(bale(5, 10))).toBe(true);
    }
  });

  it('is given back by firm jelly, up to about half, and swallowed by the soft', () => {
    const [firm, soft] = [1, 10].map((wobbles) => {
      const g = board([jelly(5, 1, wobbles, 2.4, 2), hen(5, 2.45 + 8)]);
      let [hit, up] = [false, 0];
      run(g, 5, () => {
        const high = at(g, 'hen').y - 2.45;
        hit ||= high < 0;
        if (hit) up = Math.max(up, high);
      });
      return up;
    });
    expect(firm).toBeGreaterThan(2);
    expect(firm).toBeLessThan(5);
    expect(soft).toBeLessThan(0.3);
  });
});

describe('a gap', () => {
  const through = (piece: PieceDef, wide: number, load = false): boolean => {
    const g = board([...gap(wide), piece]);
    if (load) expect(g.drawShape([[4.3, 7.7], [5.7, 7.7], [5.7, 8], [4.3, 8], [4.3, 8.3], [5.7, 8.3]])).toBe(true);
    run(g, 12);
    return at(g, 'jelly').y < 3;
  };

  it('lets it through if it is soft enough, and with ink on top if it isn\u2019t quite', () => {
    expect(through(jelly(5, 6.75, 7), 0.95)).toBe(true);
    expect(through(jelly(5, 6.75, 3), 0.9)).toBe(false);
    expect(through(jelly(5, 6.75, 3), 0.9, true)).toBe(true);
    expect(through(bale(5, 6.75), 1.35, true)).toBe(false);
  });

  it('stops it if there is no room even for as flat as it gets', () => {
    expect(through(jelly(5, 6.75, 10), 1.4 * (1 - 2 * GIVE) - 0.05, true)).toBe(false);
  });

  it('is filled by it for good, with a hen going over the top', () => {
    const pit = [shelf('left', 2.2, 1, 4.4, 2), shelf('right', 7.8, 0.95, 4.4, 1.9), shelf('low', 5, 0.4, 1.2, 0.8)];
    const g = board([...pit, jelly(5, 3, 5, 1.4, 1.3), hen(1, 2.45)]);
    run(g, 4);
    expect(at(g, 'jelly').y).toBeLessThan(1.6);
    g.body('hen')!.setAwake(true);
    g.body('hen')!.setLinearVelocity({ x: 3, y: 0 });
    run(g, 4);
    expect(at(g, 'hen').x).toBeGreaterThan(6);
    expect(at(g, 'jelly').y).toBeGreaterThan(1.2);
  });
});

describe('meeting others', () => {
  it('melts by a fire, after a while, and nowhere else', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 3.6, y: 0.2, fixed: true, fire: true };
    const g = board([jelly(5, 0.7), fire, jelly(8.5, 0.7, 5, 1.4, 1.4, 'far')]);
    run(g, MELTS / 2);
    expect(g.ice!.isMelted(g.body('jelly')!)).toBe(false);
    const { w } = g.jellies!.of(g.body('jelly')!)!.def.shape as { w: number };
    expect(w).toBeLessThan(1.2);
    run(g, MELTS / 2 + 0.2);
    expect(g.ice!.isMelted(g.body('jelly')!)).toBe(true);
    expect(g.ice!.isMelted(g.body('far')!)).toBe(false);
  });

  it('is made bigger and smaller by mushrooms, and gives as much for its size', () => {
    for (const [mushroom, w] of [['grow', 1.5], ['shrink', 0.5]] as const) {
      const g = board([shelf('l', 3.2, 2, 0.3, 4), shelf('r', 6.8, 2, 0.3, 4), { id: 'cap', shape: { kind: 'box', w: 3, h: 0.6 }, x: 5, y: 0.3, fixed: true, mushroom }, jelly(5, 3, 5, 1, 1)]);
      run(g, 6);
      const now = g.jellies!.of(g.body('jelly')!)!.def.shape as { w: number };
      expect(Math.sign(now.w - 1), mushroom).toBe(Math.sign(w - 1));
      expect(g.isMoving()).toBe(false);
    }
  });

  it('floats, and keeps its place on a rope level', () => {
    const g = board([jelly(3, 5), jelly(7, 0.7, 8, 1.4, 1.4, 'dry')], { water: [{ x: 0, y: 0, w: 5, h: 3 }], inks: ['normal', 'rope'] });
    run(g, 10);
    expect(at(g, 'jelly').y).toBeGreaterThan(2);
    expect(at(g, 'jelly').y).toBeLessThan(3);
    expect(at(g, 'dry').y).toBeGreaterThan(0.5);
    expect(Math.abs(at(g, 'dry').x - 7)).toBeLessThan(0.1);
  });

  it('presses a button', () => {
    const g = board([{ id: 'button', shape: { kind: 'box', w: 1.6, h: 0.5 }, x: 5, y: 0.25, fixed: true, button: { opens: 'gate', load: 1.5 } }, { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 9, y: 1, fixed: true, gate: { to: [9, 4] } }, jelly(5, 2)]);
    run(g, 5);
    expect(at(g, 'gate').y).toBeGreaterThan(3.5);
  });

  it('keeps its head in a jumble', () => {
    for (let seed = 0; seed < 12; seed++) {
      const { level, pieces, shapes } = jumble(seed);
      const g = still([...pieces, jelly(3, 6, 1 + (seed % 10), 1.6, 1, 'j1'), jelly(6, 9, 10, 1, 1.4, 'j2'), jelly(7, 4, 1, 2, 0.6, 'j3')], level);
      shapes.forEach((s) => {
        g.inkPick = s.ink;
        g.drawShape(s.points);
        run(g, 1);
      });
      for (const id of ['j1', 'j2', 'j3']) {
        const { x, y } = at(g, id);
        expect(x > -3 && x < 13 && y > -0.2 && y < 40, `${id} of ${seed} at ${x}, ${y}`).toBe(true);
      }
    }
  });
});

describe('undo and replay', () => {
  const level = LEVELS.find((l) => l.id === 'jelly-fill-the-gap')!;
  const [first] = SOLUTIONS[level.id];
  const state = (g: Game) => [...['jelly', 'hen'].flatMap((id) => [at(g, id).x, at(g, id).y, g.body(id)!.getAngle()]), g.jellies!.plops, ...g.jellies!.jellies[0].dents, ...g.jellies!.jellies[0].sway];

  it('puts it back as it was, dents and wobbles and all', () => {
    const a = new Attempt(level);
    a.drawShape(first.points);
    run(a, 2);
    const before = state(a);
    expect(a.jellies!.jellies[0].dents.some((d) => d > 0.01)).toBe(true);
    a.drawShape([[0.6, 9], [0.7, 9]]);
    run(a, 3);
    expect(state(a)).not.toEqual(before);
    expect(state(new Rewinder().undo(a)!)).toEqual(before);
  });

  it('plays the same every time', () => {
    const ends = [0, 1].map(() => replay(level, SOLUTIONS[level.id]).game.time);
    expect(ends[0]).toBe(ends[1]);
  });
});

describe('its outline', () => {
  it('stays inside of what it is made of, dented where something presses on it', () => {
    const g = board([jelly(5, 0.5, 8, 2, 1), hen(5, 1.45)]);
    const free = jellyOutline(g.pieces.find((p) => p.def.jelly)!.def);
    expect(free.every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 0.5)).toBe(true);
    run(g, 4);
    const pressed = jellyOutline(g.jellies!.jellies[0].def, g.jellies!.jellies[0], false);
    const top = (pts: typeof free) => Math.max(...pts.filter(([x]) => Math.abs(x) < 0.2).map(([, y]) => y));
    expect(top(pressed)).toBeLessThan(top(free) - 0.035);
    expect(Math.max(...pressed.map(([, y]) => y))).toBeGreaterThan(top(pressed) + 0.03);
  });

  it('is told of in words', () => {
    expect(describeJelly(board([jelly(5, 1)]).jellies!)).toContain('a block of jelly');
    expect(describeJelly(board([jelly(3, 1), jelly(7, 1, 5, 1, 1, 'other')]).jellies!)).toContain('2 blocks');
  });
});

it('goes through a link, and loses what doesn\u2019t go with it', () => {
  const level = cleanLevel({ ...bare([{ ...jelly(5, 1, 7.5), skin: 'plank' } as PieceDef, hen(2, 0.45)]), title: 'Set', win: [{ type: 'above', a: 'hen', y: 5 }] })!;
  expect(level.pieces[0].skin).toBeUndefined();
  const back = (decodeLevel(encodeLevel(level)) as { level: LevelDef }).level;
  expect(back.pieces[0].jelly).toBe(7.5);
});

it('is cheap: five of them wedged in a shaft take a fraction of a millisecond a step', () => {
  const watch = stopwatch();
  for (let n = 0; n < 3; n++) {
    const g = board([shelf('l', 3, 4.5, 0.3, 9), shelf('r', 5.2, 4.5, 0.3, 9), ...Array.from({ length: 5 }, (_, i) => ({ ...jelly(4.1, 1 + i * 1.15, 3 + i, 1.9 + (i % 3) * 0.1, 1.1, `j${i}`), angle: i * 7 }))]);
    watch.time(() => {
      for (let i = 0; i < 400; i++) g.step();
    });
  }
  expect(watch.best / 400).toBeLessThan(0.6);
});

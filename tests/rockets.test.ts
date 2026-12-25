import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { TAIL, describeRockets, powerOf } from '../src/game/rockets';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = { fixed: true }): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fire = (x: number, y = 0.2, w = 0.8): PieceDef => box('fire', x, y, w, 0.4, { fixed: true, fire: true });
const rocket = (x: number, y = 0.75, more: Partial<PieceDef> = {}, push = 25, lasts = 1): PieceDef => box('rocket', x, y, 0.6, 1.5, { density: 1, rocket: { push, lasts }, ...more });
const hen = (x: number, y: number, r = 0.45): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r }, x, y, skin: 'hen' });
const DOT: Vec[] = [[9.6, 0.2]];
/** On fire from the start: it stands close enough to the campfire. */
const lit = (more: Partial<PieceDef> = {}, push?: number, lasts?: number): PieceDef[] => [fire(4.3), rocket(5, 0.75, more, push, lasts)];

const at = (g: Game, id: string) => g.body(id)!.getPosition();
const only = (g: Game) => g.rockets!.rockets[0];
/** How high something gets. */
function peak(g: Game, id: string, seconds = 5): number {
  let top = -Infinity;
  run(g, seconds, () => (top = Math.max(top, at(g, id).y)));
  return top;
}
function started(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  return g;
}

describe('a rocket', () => {
  it('stays where it is without fire', () => {
    const g = started([fire(1), rocket(5)]);
    run(g, 5);
    expect(at(g, 'rocket').y).toBeCloseTo(0.75, 1);
    expect(g.rockets!.count).toEqual({ fizzed: 0, launched: 0, burst: 0 });
    expect(board([fire(1)]).rockets).toBeNull();
  });

  it('fizzes for a moment, flies straight up, bursts, and comes down as an empty tube', () => {
    const g = started(lit());
    run(g, 0.5);
    expect(only(g).fuse).toBeGreaterThan(0);
    expect(g.check({ type: 'burning', a: 'rocket' })).toBe(true);
    expect(at(g, 'rocket').y).toBeLessThan(0.8);
    const weighed = g.body('rocket')!.getMass();
    expect(peak(g, 'rocket', 3)).toBeGreaterThan(8);
    expect(at(g, 'rocket').x).toBeCloseTo(5, 0);
    expect(only(g)).toMatchObject({ spent: true, flying: false, fuse: null });
    expect(g.body('rocket')!.getMass()).toBeLessThan(weighed / 2);
    expect(g.check({ type: 'burning', a: 'rocket' })).toBe(false);
    run(g, 6);
    expect(at(g, 'rocket').y).toBeLessThan(1);
    // Once only, though it may have come down on the fire.
    expect(g.rockets!.count).toEqual({ fizzed: 1, launched: 1, burst: 1 });
  });

  it('is lit by a line that burns towards it', () => {
    const g = board([fire(1.5), rocket(7)]);
    g.drawShape([[2, 1.3], [3.6, 0.5], [6.62, 0.35]]);
    expect(peak(g, 'rocket', 8)).toBeGreaterThan(6);
  });

  it('flies the way its cap points', () => {
    const rack = [box('rack', 3, 3, 4, 0.2, { fixed: true, angle: 30 })];
    const g = started([...rack, rocket(2.5, 3.15, { angle: -60 }), fire(9)]);
    run(g, 0.3);
    g.rockets!.light(g.body('rocket')!);
    run(g, 0.75);
    const from = at(g, 'rocket').clone();
    run(g, 0.6);
    const to = at(g, 'rocket');
    expect(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 180)).toBeCloseTo(30, -1);
  });

  it('is slowed down by what it carries, and too much keeps it on the ground', () => {
    const load = (density: number) => peak(started([...lit(), box('load', 5, 1.75, 0.8, 0.4, { density })]), 'load', 4);
    const free = peak(started(lit()), 'rocket', 4);
    expect(load(1)).toBeLessThan(free);
    expect(load(1)).toBeGreaterThan(3);
    expect(load(8)).toBeLessThan(2);
    // Nor does a weak one get anywhere.
    expect(peak(started(lit({}, 9)), 'rocket', 4)).toBeLessThan(1);
  });

  it('gets about as high as the editor says', () => {
    for (const [push, lasts] of [[18, 1], [25, 0.7], [40, 0.5]]) {
      const says = powerOf(rocket(5, 0.75, {}, push, lasts)).climb;
      expect(Math.abs(peak(started(lit({}, push, lasts)), 'rocket', 5) - 0.75 - says)).toBeLessThan(1);
    }
    expect(powerOf(rocket(5, 1, {}, 8))).toEqual({ climb: 0, lifts: 0 });
  });

  it('keeps the board from settling while it fizzes and flies', () => {
    const g = started([fire(4.3), rocket(5, 0.75, {}, 9, 3)]);
    run(g, 0.4);
    let moved = true;
    run(g, 3, () => (moved &&= g.isMoving()));
    expect(moved).toBe(true);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
  });

  it('tows a hen on a rope', () => {
    const g = board([fire(8.8), rocket(5.2, 0.75, {}, 34, 1.6), hen(2.2, 0.45)], { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    g.drawShape([[5, 0.6], [3.6, 1.2], [2.3, 0.8]]);
    run(g, 0.5);
    g.rockets!.light(g.body('rocket')!);
    expect(peak(g, 'hen', 3)).toBeGreaterThan(5);
  });
});

describe('the flame at its tail', () => {
  /** Lying on a shelf and held back by a block, so that the flame stays where it is. */
  const held = (behind: PieceDef[], extra: Partial<LevelDef> = {}) => {
    const g = started([fire(9), box('shelf', 5, 2, 6, 0.2), box('block', 6.6, 2.6, 0.3, 1), rocket(5.7, 2.4, { angle: -90 }, 25, 3), ...behind], extra);
    g.rockets!.light(g.body('rocket')!);
    return g;
  };

  it('lights hay at once, but only as far as it reaches', () => {
    // The tail is at 4.95.
    const hay = (x: number) => box('hay', x, 2.4, 0.6, 0.6, { fixed: true, burns: 3 });
    const near = run(held([hay(4.95 - 0.3 - TAIL + 0.2)]), 1.2);
    expect(near.check({ type: 'burning', a: 'hay' })).toBe(true);
    const far = run(held([hay(4.95 - 0.3 - TAIL - 0.3)]), 3);
    expect(far.check({ type: 'burning', a: 'hay' })).toBe(false);
    expect(only(near).flame).toBeLessThan(TAIL);
  });

  it('does not go through things', () => {
    const g = held([box('wall', 4.7, 2.5, 0.1, 0.8), box('hay', 4.4, 2.4, 0.4, 0.6, { fixed: true, burns: 3 })]);
    run(g, 3);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(false);
  });

  it('lights the next rocket, and a drawn line', () => {
    const g = held([box('next', 4, 2.4, 0.6, 1.2, { angle: 90, density: 1, rocket: { push: 25, lasts: 1 } })]);
    run(g, 1.2);
    expect(g.rockets!.count.fizzed).toBe(2);
    const line = held([]);
    line.drawShape([[3, 2.25], [4.6, 2.25]]);
    run(line, 1.2);
    expect(line.check({ type: 'touch', a: 'rocket', b: 'block' })).toBe(true);
    expect(line.fires!.busy).toBe(true);
  });

  it('is the end of a bird, which the fuse and the tube are not', () => {
    const behind = held([hen(4.4, 2.6)]);
    run(behind, 0.5);
    expect(behind.status).toBe('running');
    run(behind, 1);
    expect(behind.status).toBe('lost');
    expect(behind.lostMessage).toBe('That was too hot for the hen.');
    const onTop = started([...lit(), box('tray', 5, 1.6, 1.2, 0.12, { density: 0.3 }), hen(5, 2.1, 0.3)]);
    run(onTop, 1.2);
    expect(at(onTop, 'hen').y).toBeGreaterThan(2.2);
    expect(onTop.status).toBe('running');
  });
});

describe('water', () => {
  it('keeps it from being lit, and puts it out for good once it flies', () => {
    const wet = started([fire(8), rocket(5)], { water: [{ x: 4, y: 0, w: 2, h: 0.5 }] });
    wet.rockets!.light(wet.body('rocket')!);
    expect(wet.rockets!.count.fizzed).toBe(0);
    const dive = started([fire(9), rocket(3, 5, { angle: 180 }, 25, 3)], { water: [{ x: 1, y: 0, w: 5, h: 2.5 }] });
    dive.rockets!.light(dive.body('rocket')!);
    run(dive, 4);
    expect(only(dive)).toMatchObject({ spent: true, flying: false, burst: null });
    expect(dive.rockets!.count.burst).toBe(0);
  });
});

describe('undo, replay and links', () => {
  const level: LevelDef = { ...bare([fire(1.5), rocket(5), box('hay', 8, 0.4, 0.8, 0.8, { burns: 2 })]), win: [{ type: 'above', a: 'hay', y: 20 }] };
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };
  /** The second shape comes while it is in the air. */
  function play(): { a: Attempt; then: number[][] } {
    const a = new Attempt(level);
    a.drawShape([[2, 1], [3, 0.4], [4.6, 0.3]]);
    for (let i = 0; i < 900 && !a.rockets!.rockets[0].flying; i++) a.step();
    steps(a, 12);
    const then = look(a);
    a.drawShape([[4.4, 6], [5.4, 7.5]]);
    steps(a, 120);
    return { a, then };
  }

  it('goes back to a rocket in full flight, exactly', () => {
    const { a, then } = play();
    expect(a.rockets!.count.launched).toBe(1);
    const back = new Rewinder().undo(a)!;
    expect(look(back)).toEqual(then);
    expect(back.rockets!.rockets[0].flying).toBe(true);
  });

  it('plays again just as it was', () => {
    const { a } = play();
    const again = new Playback(a);
    for (let i = 0; i < 4000 && again.steps < a.steps; i++) again.step();
    expect(look(again)).toEqual(look(a));
  });

  it('fits in a link', () => {
    const made: LevelDef = { ...bare([{ id: 'p0', x: 5, y: 0.6, ...CATALOG.rocket.make() }]), win: [{ type: 'burning', a: 'p0' }] };
    const clean = cleanLevel(made)!;
    expect(clean.win).toEqual(made.win);
    const back = decodeLevel(encodeLevel(clean));
    if (!back.ok) throw new Error(back.why);
    expect(back.level.pieces[0].rocket).toEqual(made.pieces[0].rocket);
  });

  it('flies on when something is changed in free play', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: lit() }, lines: [] });
    game.go();
    for (let i = 0; i < 60; i++) game.step();
    expect(game.rockets!.rockets[0].flying).toBe(true);
    const board = game.board();
    const next = game.changed({ now: board, next: board });
    const where = (g: Game) => [at(g, 'rocket').x, at(g, 'rocket').y];
    for (const seconds of [0, 0.5, 2]) {
      for (let i = 0; i < seconds * 60; i++) [game, next].forEach((g) => g.step());
      expect(where(next)[1]).toBeCloseTo(where(game)[1], 6);
    }
    expect(next.rockets!.rockets[0].spent).toBe(true);
    expect(next.body('rocket')!.getMass()).toBeCloseTo(game.body('rocket')!.getMass(), 6);
  });
});

describe('what can be told of it', () => {
  it('is put into words', () => {
    expect(describeRockets(board([rocket(5)]).rockets!)).toBe('There is a rocket on the board. Once fire has reached it, it flies the way its cap points. The flame at its tail is hot, so keep birds out of it.');
    expect(describeRockets(board([rocket(5), { ...rocket(7), id: 'b' }]).rockets!)).toMatch(/^There are 2 rockets/);
  });

  it('is cheap, even wedged under a ceiling', () => {
    const g = started([fire(9), ...[1, 2.2, 3.4, 4.6, 5.8, 7].flatMap((x, i) => [{ ...rocket(x, 0.75, {}, 60, 10), id: `r${i}` }, box(`lid${i}`, x, 1.75, 1.1, 0.3)])]);
    for (const { body } of g.rockets!.rockets) g.rockets!.light(body);
    run(g, 1);
    // The quickest second of five, as the machine may be busy with something else.
    const took = [1, 2, 3, 4, 5].map(() => {
      const from = performance.now();
      run(g, 1);
      return (performance.now() - from) / 60;
    });
    expect(Math.min(...took)).toBeLessThan(1);
    expect(g.rockets!.rockets.every((r) => r.flying)).toBe(true);
  });
});

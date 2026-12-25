import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { defaultGoal, makeGoal } from '../src/editor/goals';
import { addPiece, finish, patch, setPiece, starter } from '../src/editor/ops';
import { Game } from '../src/game/engine';
import { FLINCH } from '../src/game/foxes';
import { Playback } from '../src/game/playback';
import { sfx } from '../src/game/sound';
import type { InkChoice, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];
const W = 2;
/** He stands 1.32 m tall. */
const fox = (x: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w: W }, x, y: 0.33 * W, fixed: true, ...extra });
const sly = (extra: Partial<PieceDef> = {}) => fox(1.2, { fixed: undefined, patrol: { to: 8.5 }, cunning: true, ...extra });
const block = (w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'block', shape: { kind: 'box', w, h }, x: 5, y: h / 2, density: 4, ...extra });
const bale = (y: number): PieceDef => ({ id: 'bale', shape: { kind: 'box', w: 1.1, h: 1.1 }, x: 5, y, skin: 'hay' });
const hen = (x: number, y = 0.45): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });

const theFox = (g: Game) => g.yard!.foxes[0];
const left = (g: Game) => theFox(g).scare!.left;
const x = (g: Game) => g.body('fox')!.getPosition().x;

/** How often he hops, and the furthest he gets, in his first walk to the right. */
function walk(g: Game, seconds = 9, shape = DOT) {
  g.drawShape(shape);
  let far = 0;
  run(g, seconds, () => (far = Math.max(far, x(g))));
  return { hops: g.yard!.hops, far, y: g.body('fox')!.getPosition().y };
}

describe('a cunning fox', () => {
  it('hops over what is no taller and no longer than he is, fixed or not', () => {
    expect(walk(board([sly(), block(1, 1)])).far).toBeCloseTo(8.5, 1);
    expect(walk(board([sly(), block(0.4, 1.25, { fixed: true })])).far).toBeCloseTo(8.5, 1);
    expect(walk(board([sly(), block(1.9, 1.2)])).far).toBeCloseTo(8.5, 1);
    expect(walk(board([sly()]), 6, [[4, 0.2], [5, 1.1], [6, 0.2]]).far).toBeGreaterThan(6.5);
  });

  it('turns round for anything bigger', () => {
    for (const b of [block(0.4, 1.6), block(2.8, 1), block(0.4, 1.6, { fixed: true })]) {
      const { hops, far } = walk(board([sly(), b]));
      expect(hops).toBe(0);
      expect(far).toBeLessThan(4.2);
    }
  });

  it('needs room over his head, and room to land before the end of his walk', () => {
    const roof: PieceDef = { id: 'roof', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 2.4, fixed: true };
    expect(walk(board([sly(), block(1, 1), roof])).hops).toBe(0);
    expect(walk(board([sly({ patrol: { to: 6 } }), block(1, 1)])).hops).toBe(0);
    expect(walk(board([sly(), block(0.5, 1), block(0.5, 1, { id: 'second', x: 7 })])).hops).toBe(0);
  });

  it('comes down where he left, and walks on if what was in his way has gone', () => {
    const g = board([sly(), block(1, 1)]);
    expect(walk(g, 6).y).toBeCloseTo(0.33 * W, 5);
    expect(theFox(g).hop).toBeNull();
    // A ball that rolls on while he is still thinking about it.
    const gone = board([sly(), { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 3, y: 0.4, metal: true }]);
    gone.drawShape(DOT);
    run(gone, 0.55);
    gone.body('ball')!.setLinearVelocity({ x: 5, y: 0 });
    run(gone, 1);
    expect([gone.yard!.hops, theFox(gone).dir]).toEqual([0, 1]);
  });

  it('catches a hen in the air, and doesn’t mistake her for a fence', () => {
    const up = board([sly(), block(1, 1), hen(5, 1.45)]);
    walk(up);
    expect([up.status, up.yard!.hops]).toEqual(['lost', 1]);
    const low = board([sly(), hen(6)]);
    walk(low);
    expect([low.status, low.yard!.hops]).toEqual(['lost', 0]);
  });

  it('does what it always did without the word for it', () => {
    expect(walk(board([sly({ cunning: undefined }), block(1, 1)])).hops).toBe(0);
  });
});

it('does not hop into a light that a cunning fox would not walk into', () => {
  // It begins right behind the block, so that he only gets to it in the air.
  const light: PieceDef = { id: 'lantern', shape: { kind: 'box', w: 0.5, h: 0.7 }, x: 9.2, y: 1.8, lamp: 3.6, fixed: true };
  const [night, day] = [true, false].map((dark) => walk(board([sly(), block(1, 1), light], { dark })));
  expect(day.hops).toBeGreaterThan(0);
  expect(night.hops).toBe(0);
  expect(night.far).toBeLessThan(4.6);
});

describe('a big fox’s nerve', () => {
  for (const inks of [['normal'], ['normal', 'rope'], ['normal', 'honey']] as InkChoice[][]) {
    it(`goes by weight times drop (${inks.join(' and ')})`, () => {
      const hit = (shape: Vec[], pieces: PieceDef[] = []) => {
        const g = board([fox(5, { nerve: 3 }), ...pieces], { inks });
        g.drawShape(shape);
        run(g, 3);
        return 3 - left(g);
      };
      const scribble = (y: number) => zigzag(4.4, 5.4, y, y + 0.6, 5);
      expect(hit(scribble(1.8))).toBe(0);
      expect(hit(scribble(5))).toBe(1);
      expect(hit([[5, 12]])).toBe(0);
      expect(hit(DOT, [bale(2.3)])).toBe(0);
      expect(hit(DOT, [bale(3.6)])).toBe(1);
      expect(hit(DOT, [{ id: 'iron', shape: { kind: 'ball', r: 0.4 }, x: 5, y: 3, metal: true }])).toBe(1);
    });
  }

  it('doesn’t count anything while he flinches, and throws off what lies on him', () => {
    const g = board([fox(5, { nerve: 3 })]);
    const rock = zigzag(4.4, 5.4, 4, 4.6, 5);
    g.drawShape(rock);
    run(g, 0.2);
    g.drawShape(rock);
    run(g, 0.9);
    expect(left(g)).toBe(2);
    run(g, FLINCH + 1);
    expect(left(g)).toBe(2);
    for (const d of g.drawn) expect(Math.abs(d.body.getWorldCenter().x - 5)).toBeGreaterThan(0.6);
    g.drawShape(rock);
    run(g, 1);
    expect(left(g)).toBe(1);
  });

  it('is rid of what comes to rest on him after his first shiver as well', () => {
    // It bounces off, so high that it is still in the air when he shakes himself, and then stays on his back.
    const g = board([fox(5, { nerve: 3 }), { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 4.8, y: 6, metal: true, density: 3, bounce: 0.4 }]);
    g.drawShape(DOT);
    run(g, 6);
    expect(left(g)).toBe(2);
    expect(g.body('ball')!.getPosition().y).toBeLessThan(0.6);
  });

  it('is not worn down by his own running about', () => {
    // A heavy load rides along on his back, over a fence and down again.
    const g = board([sly({ nerve: 3 }), block(0.5, 0.8)]);
    g.drawShape(zigzag(0.6, 1.4, 1.5, 2.1, 9));
    run(g, 9);
    expect(g.yard!.hops).toBeGreaterThan(0);
    expect(left(g)).toBe(3);
  });

  it('stops him in his walk for a moment', () => {
    const g = board([fox(3, { fixed: undefined, patrol: { to: 8 }, nerve: 2 }), { ...bale(3.4), x: 3.3 }]);
    g.drawShape(DOT);
    run(g, 0.9);
    const at = x(g);
    expect(left(g)).toBe(1);
    run(g, 0.5);
    expect(x(g)).toBe(at);
    run(g, 2);
    expect(x(g)).toBeGreaterThan(at + 0.5);
  });

  it('ends with him gone for good', () => {
    const g = board([fox(5, { nerve: 1, patrol: { to: 6 }, fixed: undefined }), bale(3.6), hen(8.5)]);
    expect(g.restless).toBe(true);
    g.drawShape(DOT);
    expect(g.check({ type: 'fled', a: 'fox' })).toBe(false);
    run(g, 0.8);
    expect(g.check({ type: 'fled', a: 'fox' })).toBe(true);
    expect(g.check({ type: 'above', a: 'fox', y: 0 })).toBe(false);
    expect([g.restless, g.isMoving()]).toEqual([false, true]);
    run(g, 6);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
    // The bale has come down to where he stood, and a hen may go there.
    expect(g.body('bale')!.getPosition().y).toBeLessThan(0.6);
    g.body('hen')!.setTransform({ x: 5, y: 2 }, 0);
    run(g, 2);
    expect(g.status).toBe('running');
  });
});

describe('undo and replay', () => {
  it('go through every hop and hit again', () => {
    const level = bare([sly({ nerve: 1 }), block(0.5, 0.8)], { win: [{ type: 'fled', a: 'fox' }], hold: 0.5 });
    const g = new Attempt(level);
    g.drawShape(DOT);
    run(g, 2.6);
    expect(theFox(g).hop).not.toBeNull();
    const rock = zigzag(5.7, 7.3, 6, 6.6, 7);
    g.drawShape(rock);
    const back = new Rewinder().undo(g)!;
    expect(back.body('fox')!.getPosition().y).toBe(g.body('fox')!.getPosition().y);
    back.drawShape(rock);
    run(g, 3);
    run(back, 3);
    expect(g.status).toBe('won');
    expect([back.status, back.time]).toEqual(['won', g.time]);
    const again = new Playback(g);
    for (let i = 0; i < 12 * 60 && again.status !== 'won'; i++) again.step();
    expect(again.time).toBe(g.time);
  });
});

describe('what is heard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is a hop, a yelp for a hit, and a longer one for the last', () => {
    const heard: string[] = [];
    vi.spyOn(sfx, 'leap').mockImplementation(() => void heard.push('hop'));
    vi.spyOn(sfx, 'yelp').mockImplementation((last) => void heard.push(last ? 'last' : 'yelp'));
    const g = board([sly({ nerve: 2 }), block(0.5, 0.8)]);
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    run(g, 4, sounds);
    for (let i = 0; i < 2; i++) {
      const at = x(g);
      g.drawShape(zigzag(at - 0.5, at + 0.5, 4, 4.6, 7));
      run(g, 2.5, sounds);
    }
    expect(heard).toEqual(['hop', 'yelp', 'last']);
  });
});

describe('in the editor', () => {
  it('can be the goal for as long as he has nerve to lose', () => {
    const { level, sel } = addPiece(starter(1), 'fox')!;
    expect(makeGoal(level, 'rout')).toBeNull();
    const big = finish(level, setPiece(level, sel, (p) => patch(p, { nerve: 3 })));
    const won = finish(big, { ...big, win: [makeGoal(big, 'rout')!] });
    expect(won.win).toEqual([{ type: 'fled', a: sel }]);
    expect(defaultGoal(won)).toBe('Scare off the fox.');
    expect(finish(won, setPiece(won, sel, (p) => patch(p, { nerve: undefined }))).win).toEqual([]);
  });
});

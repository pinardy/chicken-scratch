import { afterEach, describe, expect, it, vi } from 'vitest';
import { KINDS } from '../src/editor/catalog';
import { MOST } from '../src/editor/limits';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { setPiece } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame, type Line } from '../src/free/freeGame';
import { SCENES } from '../src/free/scenes';
import { loadBoard, saveBoard } from '../src/free/store';
import { blank, dropIn, noRoomFor, putIn, surprise, turned } from '../src/free/toys';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef } from '../src/game/types';

/** Always the same dice. */
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const yard = (pieces: PieceDef[] = [], lines: Line[] = [], more: Partial<LevelDef> = {}) => {
  const game = FreeGame.from({ level: { ...blank(1), pieces, ...more }, lines });
  game.go();
  return game;
};
const run = (game: FreeGame, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) game.step();
  return game;
};
const hen = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, skin: 'hen', x, y });
const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 4, fixed: true };
const same = (game: FreeGame) => {
  const now = game.board();
  return { now, next: now };
};
/** Where everything is, how fast it goes, and what is awake. */
const state = (game: FreeGame) =>
  [...game.pieces, ...game.drawn].map(({ body }) => {
    const { x, y } = body.getPosition();
    const v = body.getLinearVelocity();
    return [x, y, Math.cos(body.getAngle()), Math.sin(body.getAngle()), v.x, v.y, body.getAngularVelocity(), body.getMass()].map((n) => Number(n.toFixed(9)));
  });

describe('free play', () => {
  it('goes on whatever happens: nothing is won or lost', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 5, y: 0.53, fixed: true };
    const game = yard([hen('hen', 5, 6), fox, { ...hen('egg', 2, 9), skin: 'egg', fragile: 5 }]);
    const news: string[] = [];
    game.onNews = (n) => news.push(n);
    run(game, 6);
    expect(game.status).toBe('running');
    // The fox made her jump, and the egg broke for good.
    expect(news).toContain('cluck');
    expect(news).toContain('crack');
    expect(game.eggs!.mess).toHaveLength(1);
    expect(game.board().pieces.map((p) => p.id)).toEqual(['hen', 'fox']);
  });

  it('breaks one egg after another, and crates as well', () => {
    const egg = (id: string, x: number, y: number): PieceDef => ({ ...hen(id, x, y), skin: 'egg', fragile: 5 });
    const game = yard([egg('a', 2, 5), egg('b', 4, 9), { id: 'crate', shape: { kind: 'box', w: 1.2, h: 1.2 }, x: 7, y: 0.6, breaks: 6 }, { id: 'ball', shape: { kind: 'ball', r: 0.5 }, metal: true, x: 7, y: 13 }]);
    run(game, 4);
    expect(game.eggs!.mess).toHaveLength(2);
    expect(game.crates!.smashed).toBe(1);
  });

  it('carries on exactly where it was on a new board', () => {
    for (const scene of SCENES) {
      const game = FreeGame.from({ level: scene.level, lines: [] });
      game.go();
      run(game, 0.7);
      game.drawShape([[1, 12.5], [3, 13], [5, 12.4]]);
      game.inkPick = 'balloon';
      game.drawShape([[6, 13.5]]);
      run(game, 0.5);
      const next = game.changed(same(game));
      expect(state(next)).toEqual(state(game));
      expect(next.setup.lines).toEqual(game.setup.lines);
    }
  });

  it('brings along ropes, link for link and knot for knot', () => {
    let game = yard([shelf, { id: 'bucket', shape: { kind: 'cup', w: 1.6, h: 1.3, t: 0.15 }, metal: true, x: 5, y: 1.5 }]);
    game = game.changed({ ...same(game), roped: true });
    game.inkPick = 'rope';
    game.drawShape([[5, 3.8], [5.7, 3], [5.72, 2.1]]);
    expect(game.drawn[0].rope!.ties.every(Boolean)).toBe(true);
    run(game, 1);
    let next = game;
    for (let i = 0; i < 20; i++) next = next.changed(same(next));
    expect(state(next)).toEqual(state(game));
    expect(next.drawn[0].rope!.ties.every(Boolean)).toBe(true);
    const y = game.piece('bucket')!.body.getPosition().y;
    run(next, 3);
    expect(Math.abs(next.piece('bucket')!.body.getPosition().y - y)).toBeLessThan(0.3);
    // Turning the shelf a little does not undo the knot. Without it there is nothing to hang from.
    const now = next.board();
    const tilted = run(next.changed({ now, next: setPiece(now, 'shelf', (p) => turned(p, 1)) }), 1);
    expect(tilted.drawn[0].rope!.ties.every(Boolean)).toBe(true);
    expect(Math.abs(tilted.piece('bucket')!.body.getPosition().y - next.piece('bucket')!.body.getPosition().y)).toBeLessThan(0.3);
    const fallen = run(next.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p.id !== 'shelf') } }), 2);
    expect(fallen.drawn[0].rope!.ties[0]).toBeNull();
    expect(fallen.piece('bucket')!.body.getPosition().y).toBeLessThan(1);
  });

  it('keeps stuck what is stuck in honey, and changes nothing by it', () => {
    let game = yard([shelf, hen('hen', 4, 2.6), hen('chick', 8, 1), { id: 'hay', shape: { kind: 'box', w: 1, h: 1 }, x: 6, y: 2.4 }]);
    game.inkPick = 'honey';
    game.drawShape([[4, 3.7], [4, 3.2]]);
    game.drawShape([[6, 3.7], [6, 3.1]]);
    // Not near enough to stick now. It must not start to only because the board is a new one.
    game.inkPick = 'normal';
    game.drawShape([[8, 1.8], [9.5, 1.8]]);
    const names = (g: FreeGame) => g.honey!.welds.map((w) => g.pieces.find((p) => p.body === w.other)?.def.id);
    expect(names(game)).toEqual(['hen', 'shelf', 'hay', 'shelf'].sort((a, b) => names(game).indexOf(a) - names(game).indexOf(b)));
    run(game, 1);
    let next = game;
    for (let i = 0; i < 10; i++) next = next.changed(same(next));
    expect(state(next)).toEqual(state(game));
    expect(names(next)).toEqual(names(game));
    expect(next.honey!.welds.map((w) => w.braces.length)).toEqual(game.honey!.welds.map((w) => w.braces.length));
    // Drop in a toy, and it all still hangs there.
    const now = next.board();
    game = run(next.changed({ now, next: dropIn(next, now, 'egg', dice(3))!.level }), 3);
    expect(game.piece('hen')!.body.getPosition().y).toBeCloseTo(2.6, 1);
    expect(game.piece('hay')!.body.getPosition().y).toBeCloseTo(2.4, 1);
  });

  it('lifts things off honey, and they stick again where they touch it', () => {
    let game = yard([shelf, hen('hen', 4, 2.6)]);
    game.inkPick = 'honey';
    game.drawShape([[4, 3.7], [4, 3.2]]);
        expect(game.grab(game.piece('hen')!.body, [4, 2.6]), 'the shelf holds her').toBe(false);
    expect(game.grab(game.drawn[0].body, [4, 3.5])).toBe(false);
    // Off the board and back on, somewhere else.
    let now = game.board();
    const her = now.pieces.find((p) => p.id === 'hen')!;
    game = game.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p !== her) } });
    expect(game.honey!.welds).toHaveLength(1);
    now = game.board();
    game = run(game.changed({ now, next: { ...now, pieces: [...now.pieces, { ...her, x: 2 }] } }), 1);
    expect(game.piece('hen')!.body.getPosition().y).toBeLessThan(1);
    // Now the honey, put down on top of her.
    now = game.board();
    const [line] = game.drawn;
    const { game: hand, shape } = game.justThis(line);
    game = game.changed({ now, next: now, without: [line] });
    FreeGame.shift(shape, 2 - 4, 1.05 - 3.15);
    game = game.changed({ ...same(game), plus: { from: hand, shape } });
    expect(game.honey!.welds.map((w) => w.other)).toContain(game.piece('hen')!.body);
    // Both of them loose, so pulling one brings the other.
    expect(game.grab(game.piece('hen')!.body, [2, 0.45])).toBe(true);
    game.drag([1.5, 8]);
    run(game, 2);
    expect(game.honey!.welds).toHaveLength(1);
    expect(game.drawn[0].body.getPosition().y).toBeGreaterThan(7);
  });

  it('keeps hold of what is turned or grows, while honey still reaches it', () => {
    let game = yard([shelf, hen('hen', 4, 2.6), { id: 'corn', shape: { kind: 'star', r: 0.45 }, x: 4, y: 2 }]);
    game.inkPick = 'honey';
    game.drawShape([[4, 3.7], [4, 3.2]]);
    run(game, 0.1);
    game = run(game.fed()!, 1);
    expect(game.piece('hen')!.def.shape).toMatchObject({ r: 0.45 * 1.15 });
    // Bigger, but no lower than she was.
    expect(game.piece('hen')!.body.getPosition().y).toBeCloseTo(2.67, 1);
    const now = game.board();
    const far = run(game.changed({ now, next: setPiece(now, 'shelf', (p) => ({ ...p, y: 6 })) }), 2);
    expect(far.piece('hen')!.body.getPosition().y).toBeLessThan(1);
    const near = run(game.changed({ now, next: setPiece(now, 'shelf', (p) => ({ ...p, y: 4.05 })) }), 2);
    expect(near.piece('hen')!.body.getPosition().y).toBeCloseTo(2.67, 1);
  });

  it('is not spun round by a copy of something that has turned many times', () => {
    let game = yard([hen('hen', 3, 6)]);
    game.piece('hen')!.body.setAngle(15);
    game.inkPick = 'honey';
    game.drawShape([[3, 6.6], [3, 7.4]]);
    run(game, 3);
    const was = state(game);
    game = run(game.changed(same(game)), 1);
    state(game).flat().forEach((n, i) => expect(n).toBeCloseTo(was.flat()[i], 2));
    expect(game.honey!.welds.length).toBeGreaterThan(0);
  });

  it('lets fall what was asleep on something that is taken away', () => {
    const line: Line = { id: 'l', ink: 'normal', points: [[1, 0.1], [3, 0.1]] };
    const game = run(yard([shelf, hen('hen', 5, 4.6), hen('low', 2, 0.65)], [line]), 8);
    expect(game.isMoving()).toBe(false);
    const now = game.board();
    const bare = run(game.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p.id !== 'shelf') } }), 3);
    expect(bare.body('hen')!.getPosition().y).toBeLessThan(1);
    const rubbed = run(game.changed({ now, next: now, without: [game.drawn[0]] }), 3);
    expect(rubbed.body('low')!.getPosition().y).toBeCloseTo(0.45, 1);
    expect(rubbed.body('hen')!.getPosition().y).toBeCloseTo(4.6, 1);
  });

  it('keeps gates open and foxes on their way', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 2, y: 0.25, fixed: true, button: { opens: 'gate', load: 1.5 } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 5, y: 1, fixed: true, gate: { to: [5, 3.1] } };
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.2 }, x: 6.5, y: 0.4, fixed: true, patrol: { to: 9 } };
    const game = run(yard([button, gate, fox, hen('hen', 2, 1.4)]), 4.2);
    const { gates, yard: farm } = game;
    expect(gates!.gates[0].out).toBeGreaterThan(1);
    const next = game.changed(same(game));
    expect(next.gates!.gates[0].out).toBe(gates!.gates[0].out);
    expect(next.gates!.count.open).toBe(0);
    expect(next.yard!.foxes[0].dir).toBe(farm!.foxes[0].dir);
    expect(state(run(next, 1))[1][1]).toBeCloseTo(state(run(game, 1))[1][1], 3);
  });

  // More kinds than there is room for at once.
  it.each([KINDS.slice(0, KINDS.length / 2), KINDS.slice(KINDS.length / 2)])('drops in every kind of piece while things move: %s and on', (...kinds) => {
    const random = dice(5);
    let game = yard([hen('hen', 5, 6)]);
    for (const kind of kinds) {
      const now = game.board();
      const made = dropIn(game, now, kind, random);
      expect(made, kind).not.toBeNull();
      game = run(game.changed({ now, next: made!.level }), 0.4);
    }
    for (const p of game.pieces) expect(Number.isFinite(p.body.getPosition().x + p.body.getPosition().y)).toBe(true);
  }, 30_000);

  it('puts everything back where the player put it, lines and broken things too', () => {
    const game = yard([shelf, { ...hen('egg', 1, 10), skin: 'egg', fragile: 5 }, hen('hen', 5, 8)]);
    game.drawShape([[4, 12], [6, 12]]);
    run(game, 3);
    expect(game.board().pieces.map((p) => p.id)).toEqual(['shelf', 'hen']);
    // The shelf is moved meanwhile, and a chick comes along.
    const now = game.board();
    const made = putIn(setPiece(now, 'shelf', (p) => ({ ...p, y: 2 })), 'chick', [8, 3])!;
    const next = game.changed({ now, next: made.level });
    const back = FreeGame.from(next.setup);
    expect(back.status).toBe('ready');
    expect(back.pieces.map((p) => [p.def.id, p.def.x, p.def.y])).toEqual([['shelf', 5, 2], ['egg', 1, 10], ['hen', 5, 8], [made.id, 8, 3]]);
    expect(back.drawn).toHaveLength(1);
    expect(back.drawn[0].body.getPosition().y).toBeCloseTo(12, 1);
  });

  it('leaves an earlier board alone, so that it can be gone back to', () => {
    const game = yard([hen('hen', 5, 6)]);
    run(game, 0.2);
    const kept = game.copy();
    const was = state(kept);
    game.drawShape([[1, 1], [3, 2]]);
    run(game, 2);
    expect(state(kept)).toEqual(was);
    expect(kept.setup.lines).toHaveLength(0);
  });

  it('holds still when told to, and takes it slowly', () => {
    const game = yard([hen('hen', 5, 6)]);
    game.hold();
    game.drawShape([[1, 1], [3, 2]]);
    run(game, 1);
    expect(game.piece('hen')!.body.getPosition().y).toBe(6);
    game.go();
    game.slow = true;
    for (let i = 0; i < 60; i++) game.advance(1 / 60);
    expect(game.steps).toBeGreaterThan(17);
    expect(game.steps).toBeLessThan(22);
  });

  it('lets things be pulled about, but not what is nailed down', () => {
    const game = yard([shelf, hen('hen', 2, 1)]);
    expect(game.grab(game.piece('shelf')!.body, [5, 4])).toBe(false);
    expect(game.grab(game.piece('hen')!.body, [2, 1])).toBe(true);
    game.drag([2, 9]);
    run(game, 1.5);
    expect(game.piece('hen')!.body.getPosition().y).toBeGreaterThan(8.5);
    game.letGo();
    run(game, 2);
    expect(game.piece('hen')!.body.getPosition().y).toBeLessThan(1);
  });

  it('keeps hens in their bubbles when the board changes, and has them burst when somebody pulls', () => {
    const wand: PieceDef = { id: 'wand', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 5, y: 0.4, fixed: true, wand: { every: 20, first: 1, size: 0.6 } };
    const plain = yard([wand, hen('hen', 5, 1.26)]);
    let game = yard([wand, hen('hen', 5, 1.26)]);
    run(plain, 5);
    run(game, 3);
    const now = game.board();
    game = game.changed({ now, next: putIn(now, 'shelf', [1, 9])!.level });
    run(game, 2);
    const at = (g: FreeGame) => g.piece('hen')!.body.getPosition();
    expect(game.bubbles!.holds(game.piece('hen')!.body)).toBe(true);
    expect(at(game).y).toBeCloseTo(at(plain).y, 6);
    expect(game.grab(game.piece('hen')!.body, [at(game).x, at(game).y])).toBe(true);
    run(game, 0.1);
    expect(game.bubbles!.count.bubblesBurst).toBe(1);
  });

  it('feeds corn to hens, who grow by it', () => {
    let game = yard([hen('hen', 5, 6), { id: 'corn', shape: { kind: 'star', r: 0.45 }, x: 5, y: 3 }]);
    let fed = 0;
    game.onFed = () => fed++;
    run(game, 1);
    expect(fed).toBe(1);
    game = game.fed()!;
    const [p, ...rest] = game.board().pieces;
    expect(rest).toHaveLength(0);
    expect(p.shape).toMatchObject({ kind: 'ball', r: 0.45 * 1.15 });
    // It is back with everything else.
    expect(game.setup.level.pieces).toHaveLength(2);
  });

  it('has chicks that follow the hens, whatever becomes of them', () => {
    const made = putIn(blank(1), 'chick', [2, 0.35])!;
    const chick = made.level.pieces[0];
    expect(chick.follows).toBeGreaterThan(0);
    const x = (g: FreeGame, id: string) => g.piece(id)!.body.getPosition().x;
    const beside = (g: FreeGame) => Math.abs(x(g, 'hen') - x(g, chick.id)) < 1.1;

    // Changing the board halfway makes no difference, nor does it once they are together.
    const pieces = [chick, hen('hen', 7, 0.45)];
    const plain = yard(pieces);
    let game = yard(pieces);
    for (let i = 0; i < 5; i++) {
      run(plain, 1);
      run(game, 1);
      game = game.changed(same(game));
      expect(x(game, chick.id)).toBeCloseTo(x(plain, chick.id), 3);
      expect(x(game, 'hen')).toBeCloseTo(7, 3);
      expect(game.followers!.followers[0].there).toBe(plain.followers!.followers[0].there);
    }
    expect(beside(game)).toBe(true);
    expect([game.followers!.setOffs, game.followers!.arrivals]).toEqual([1, 1]);

    // She is dragged off.
    game.grab(game.piece('hen')!.body, [x(game, 'hen'), 0.45]);
    game.drag([2, 1]);
    run(game, 2);
    expect(x(game, 'hen')).toBeCloseTo(2, 1);
    expect(beside(game)).toBe(true);
    // Let go, she rolls off its back and all the way to the wall, and it trots after her.
    game.letGo();
    run(game, 12);
    expect(x(game, 'hen')).toBeGreaterThan(8);
    expect(beside(game)).toBe(true);

    // She hops, eats, and is somewhere else altogether.
    game.poke('hen');
    run(game, 3);
    expect(beside(game)).toBe(true);
    const now = game.board();
    const corn: PieceDef = { id: 'corn', shape: { kind: 'star', r: 0.45 }, x: x(game, 'hen'), y: 0.5 };
    game = game.changed({ now, next: { ...now, pieces: [...now.pieces, corn] } });
    run(game, 0.1);
    game = game.fed()!;
    run(game, 2);
    expect(beside(game)).toBe(true);
    const then = game.board();
    game = run(game.changed({ now: then, next: setPiece(then, 'hen', (p) => ({ ...p, x: 1.5 })) }), 10);
    expect(x(game, 'hen')).toBeLessThan(3);
    expect(beside(game)).toBe(true);

    // And without her it stays where it is.
    const last = game.board();
    game = game.changed({ now: last, next: { ...last, pieces: last.pieces.filter((p) => p.id !== 'hen') } });
    const at = x(game, chick.id);
    expect(x(run(game, 2), chick.id)).toBeCloseTo(at, 1);
  });

  describe('with fire', () => {
    const campfire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.6, h: 0.4 }, x: 5, y: 2.6, fixed: true, fire: true };
    const post = (id: string, x: number): PieceDef => ({ id, shape: { kind: 'box', w: 0.3, h: 2.8 }, x, y: 1.4, fixed: true });
    const hay: PieceDef = { id: 'hay', shape: { kind: 'box', w: 0.8, h: 0.8 }, skin: 'hay', x: 5, y: 3.3, burns: 2 };
    const line = (ink: Line['ink'], y = 2.95): Line => ({ id: 'line:1', ink, points: [[1.4, y], [5, y], [8.6, y]] });
    /** As `state`, and how far everything has burnt. */
    const burning = (game: FreeGame) => ({
      state: state(game),
      rest: game.drawn.filter((d) => !d.gone).map((d) => bodiesOf(d).map((b) => [b.getPosition().x, b.getPosition().y].map((n) => Number(n.toFixed(9))))),
      kindling: game.fires!.kindling.map((k) => [k.def.id, k.litAt !== null, Number(k.left.toFixed(6)), k.doused]),
      bits: game.fires!.fuses.filter((f) => f.bits.length).map((f) => f.bits.map((b) => b.litAt?.toFixed(6))),
      ropes: game.fires!.fuses.map((f) => f.ropes.length),
    });

    it.each(['normal', 'rope'] as const)('burns on over a new board, in as many pieces as it is in: %s', (ink) => {
      const game = yard([campfire, post('a', 1.6), post('b', 8.4)], [line(ink)]);
      // Lit, and burnt through.
      for (const seconds of [0.8, 1.6]) {
        run(game, seconds);
        const copy = game.changed(same(game));
        const { rest, bits, ropes } = burning(copy);
        expect({ rest, bits, ropes }).toEqual((({ rest, bits, ropes }) => ({ rest, bits, ropes }))(burning(game)));
        run(copy, 12);
        expect(copy.drawn.every((d) => d.gone)).toBe(true);
        expect(copy.fires!.busy).toBe(false);
      }
      expect(bodiesOf(game.drawn[0]).length).toBeGreaterThan(1);
    });

    it('keeps half-burnt hay half burnt, and has it back with undo and "Again"', () => {
      const game = yard([campfire, hay]);
      run(game, 1.4);
      const before = game.copy();
      expect(burning(before)).toEqual(burning(game));
      expect(before.fires!.kindling[1].left).toBeLessThan(1.5);
      run(game, 2);
      expect(game.board().pieces.map((p) => p.id)).toEqual(['fire']);
      const after = game.changed(same(game));
      expect(after.pieces.map((p) => p.def.id)).toEqual(['fire']);
      expect(before.board().pieces).toHaveLength(2);
      const again = FreeGame.from(after.setup);
      expect(again.board().pieces).toHaveLength(2);
      expect(again.fires!.kindling[1].left).toBe(2);
    });

    it('burns on when the fire that lit it is taken away', () => {
      const game = yard([campfire, hay]);
      run(game, 1);
      const now = game.board();
      const next = game.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p.id !== 'fire') } });
      run(next, 3);
      expect(next.board().pieces).toEqual([]);
    });

    it('only startles birds, one after another, and leaves eggs alone', () => {
      const game = yard([{ ...campfire, shape: { kind: 'box', w: 3, h: 0.4 }, y: 0.2 }, hen('a', 4.4, 1.5), hen('b', 5.6, 1.5), { ...hen('egg', 5, 3), skin: 'egg' }]);
      let clucks = 0;
      game.onNews = (n) => (clucks += n === 'cluck' ? 1 : 0);
      run(game, 1);
      expect(clucks).toBeGreaterThan(1);
      expect(game.status).toBe('running');
      expect(game.fires!.scorched).toBeNull();
    });

    it('takes a burning line out of the hand when it falls in two', () => {
      const game = yard([campfire, post('a', 1.6), post('b', 8.4)], [line('normal')]);
      run(game, 0.5);
      expect(game.grab(game.drawn[0].body, [2, 2.95])).toBe(true);
      run(game, 3);
      game.drag([2, 6]);
      game.letGo();
      run(game, 10);
      expect(game.drawn[0].gone).toBe(true);
    });

    it('has dry hay on the shelf', () => {
      expect(putIn(blank(1), 'hay', [5, 5])!.level.pieces[0].burns).toBeGreaterThan(0);
    });
  });

  it('has an end to the toys', () => {
    let level = blank(1);
    let n = 0;
    while (!noRoomFor(level, 'hen')) {
      level = putIn(level, 'hen', [5, 5])!.level;
      n++;
    }
    expect(n).toBeLessThan(MOST.pieces);
    expect(putIn(level, 'hen', [5, 5])).toBeNull();
    expect(putIn(level, 'shelf', [5, 5])).not.toBeNull();
  });

  it('turns by notches', () => {
    expect(turned({ ...shelf, angle: 20 }, 1).angle).toBe(30);
    expect(turned({ ...shelf, angle: -15 }, 1).angle).toBeUndefined();
  });
});

describe('boards to start from', () => {
  it('are all in order, and can be made into levels', () => {
    expect(SCENES.length).toBeGreaterThanOrEqual(5);
    for (const { id, level } of SCENES) {
      expect(cleanLevel(level, { draft: true }), id).not.toBeNull();
      expect(decodeLevel(encodeLevel(level), { draft: true }).ok, id).toBe(true);
      const game = FreeGame.from({ level, lines: [] });
      game.go();
      run(game, 5);
      for (const p of game.pieces) expect(p.body.getPosition().y, `${id} ${p.def.id}`).toBeGreaterThan(-0.2);
    }
  });

  it('can be made up on the spot', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const level = surprise(dice(seed * 7919));
      expect(level.pieces.length, `${seed}`).toBeGreaterThan(5);
      expect(cleanLevel(level, { draft: true }), `${seed}`).not.toBeNull();
    }
  });
});

describe('the saved board', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  afterEach(() => store.clear());

  it('comes back as it was', () => {
    const lines: Line[] = [{ id: 'line:1', ink: 'ice', points: [[1, 2], [3, 4]] }, { id: 'line:2', ink: 'normal', points: [[5, 5]] }];
    saveBoard({ level: SCENES[1].level, lines });
    const back = loadBoard()!;
    expect(back.lines).toEqual(lines);
    expect(back.level.pieces).toHaveLength(SCENES[1].level.pieces.length);
    expect(back.level.water).toEqual(SCENES[1].level.water);
  });

  it('is not trusted', () => {
    const key = 'chicken-scratch.free.v1';
    const code = encodeLevel(SCENES[0].level);
    for (const bad of ['', 'nonsense', '{}', '[]', '{"code":7}', '{"code":"abc"}']) {
      store.set(key, bad);
      expect(loadBoard()).toBeNull();
    }
    const lines = [['normal', [[1, 1], [2, 'x']]], ['tar', [[1, 1]]], 5, null, ['ice', []], ['ice', [[-50, 1e9], [1, 1]]], ['rope', [[1, 1], [1, 1]]]];
    store.set(key, JSON.stringify({ code, lines }));
    const back = loadBoard()!;
    expect(back.lines.map((l) => [l.ink, l.points])).toEqual([['ice', [[0, 14], [1, 1]]], ['rope', [[1, 1]]]]);
    expect(() => run(FreeGame.from(back), 1)).not.toThrow();
  });
});

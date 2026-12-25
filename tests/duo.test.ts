import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TOGETHER_IDS, comesNext, duoBest, loadDuo, solvedTogether, wonMatch } from '../src/fair/duo/best';
import { DuoGame, type DuoBoard, type Stroke } from '../src/fair/duo/duoGame';
import { ROUNDS_TO_WIN, boardIn, foxIn, henIn, newMatch, nextFrom, scored, winnerOf, wonBy, type Match } from '../src/fair/duo/match';
import { TOGETHER, sharedStars, tallyOf } from '../src/fair/duo/togetherBoards';
import { canLetGo, canPass, canUndo, letGo, over, pass, ready, sitDown } from '../src/fair/duo/turns';
import { VERSUS, flipped, flippedBoard } from '../src/fair/duo/versusBoards';
import { LEVELS } from '../src/game/levels';
import type { Vec } from '../src/game/types';
import { anyPlay, answer, dice, draw, duel } from './duoBot';
import { DUO_SOLUTIONS } from './duoSolutions';

const board = (id: string): DuoBoard => [...TOGETHER, ...VERSUS].find((b) => b.level.id === id)!;
const gap = board('gap');
const LINE: Vec[] = [[3.4, 8], [5, 8.4]];
const SHORT: Vec[] = [[6, 9], [7, 9]];

describe('a board for two', () => {
  it('stands still while they draw, and runs once they let go', () => {
    const game = new DuoGame(gap, 0);
    const before = game.body('hen')!.getPosition().x;
    game.drawShape(LINE);
    for (let i = 0; i < 60; i++) game.step();
    expect(game.status).toBe('ready');
    expect(game.body('hen')!.getPosition().x).toBe(before);
    const run = new DuoGame(gap, null, game.strokes);
    expect(run.start()).toBe(true);
    expect(run.start()).toBe(false);
    for (let i = 0; i < 60; i++) run.step();
    expect(run.body('hen')!.getPosition().x).toBeGreaterThan(before);
  });

  it('can only be drawn on by the hand whose turn it is, out of its own pot', () => {
    const fox = new DuoGame(gap, 0);
    fox.drawShape(LINE);
    expect(fox.strokes).toHaveLength(1);
    expect(fox.inkLeft).toBeCloseTo(gap.kits[0].metres - fox.used(0));
    const hen = new DuoGame(gap, 1, fox.strokes);
    expect(hen.inkLeft).toBe(gap.kits[1].metres);
    hen.drawShape(SHORT);
    expect(hen.strokes.map((s) => s.hand)).toEqual([0, 1]);
    expect(hen.used(0)).toBe(fox.used(0));
    const run = new DuoGame(gap, null, hen.strokes);
    expect(run.drawShape([[1, 4], [2, 4]])).toBe(false);
    run.start();
    expect(run.beginStroke([1, 4])).toBe(false);
    expect(run.strokes).toHaveLength(2);
  });

  it('gives each hand its own ink and keeps it out of the other’s part', () => {
    const hop = board('hop');
    const shape = DUO_SOLUTIONS.hop[1][0];
    const clover = new DuoGame(hop, 0);
    expect(clover.drawShape(shape)).toBe(false);
    clover.drawShape(DUO_SOLUTIONS.hop[0][0]);
    const berry = new DuoGame(hop, 1, clover.strokes);
    berry.drawShape(shape);
    expect(berry.strokes.map((s) => s.ink)).toEqual(['bouncy', 'normal']);
  });

  it('never takes more than there is in the pot', () => {
    const game = new DuoGame(gap, 0);
    for (let y = 7; y < 9; y += 0.4) game.drawShape([[3.4, y], [7.6, y]]);
    expect(game.used(0)).toBeLessThanOrEqual(gap.kits[0].metres + 1e-6);
  });

  it('runs the same way every time, however often it was laid out again', () => {
    const [a, b] = DUO_SOLUTIONS.meet;
    const strokes = draw(board('meet'), 1, draw(board('meet'), 0, [], a), b);
    const again = new DuoGame(board('meet'), 1, new DuoGame(board('meet'), 0, strokes).strokes).strokes;
    expect(DuoGame.run(board('meet'), again).time).toBe(DuoGame.run(board('meet'), strokes).time);
  });

  it('always comes to an end', () => {
    const rnd = dice(3);
    for (const b of [...TOGETHER, ...VERSUS]) {
      for (let i = 0; i < 4; i++) {
        const game = DuoGame.run(b, draw(b, 1, draw(b, 0, [], anyPlay(b, 0, rnd)), anyPlay(b, 1, rnd)));
        expect(['won', 'lost']).toContain(game.status);
        // It may go on for a moment while she is settling in.
        expect(game.time).toBeLessThan(b.seconds + b.level.hold! + 0.1);
        if (game.status === 'lost') expect(game.lostMessage).toBeTruthy();
      }
    }
  });
});

describe('turns', () => {
  const S = { hand: 0 } as Stroke;
  const B = { hand: 1 } as Stroke;

  it('has a moment to hand over before every turn', () => {
    let t = sitDown();
    expect(t).toMatchObject({ phase: 'handover', hand: 0, turns: 1 });
    expect(canUndo(t, [S])).toBe(false);
    t = pass(ready(t), { once: true }, [S]);
    expect(t).toMatchObject({ phase: 'handover', hand: 1, turns: 2, laid: [S] });
  });

  it('undoes only what was drawn in this turn', () => {
    const t = ready(pass(ready(sitDown()), { once: false }, [S]));
    expect(canUndo(t, [S])).toBe(false);
    expect(canUndo(t, [S, B])).toBe(true);
    const back = ready(pass(t, { once: false }, [S, B]));
    expect(back.hand).toBe(0);
    expect(canUndo(back, [S, B])).toBe(false);
  });

  it('gives the hen the last word: fox, hen, go', () => {
    const rules = { once: true };
    const fox = ready(sitDown());
    expect(canLetGo(fox, rules, [S])).toBe(false);
    const hen = ready(pass(fox, rules, [S]));
    expect(canPass(hen, rules)).toBe(false);
    expect(pass(hen, rules, [S])).toBe(hen);
    expect(canLetGo(hen, rules, [S])).toBe(true);
    const run = letGo(hen, rules, [S, B]);
    expect(run.phase).toBe('run');
    expect(over(run).phase).toBe('over');
    expect(over(hen)).toBe(hen);
  });

  it('goes to and fro together, and lets go only once both have drawn', () => {
    const rules = { once: false };
    const first = ready(sitDown());
    expect(canLetGo(first, rules, [S])).toBe(false);
    expect(letGo(first, rules, [S])).toBe(first);
    const second = ready(pass(first, rules, [S]));
    expect(canLetGo(second, rules, [S])).toBe(true);
    // The first has left it to the other to begin.
    expect(canLetGo(ready(pass(sitDown(), rules, [])), rules, [B])).toBe(false);
  });
});

describe('a match of hen against fox', () => {
  const play = (match: Match, homes: boolean[]) => homes.reduce(scored, match);

  it('changes sides every round and turns the board round for it', () => {
    let match = newMatch(1, 4);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push([foxIn(match), boardIn(match, 6).board, boardIn(match, 6).flipped]);
      expect(henIn(match)).not.toBe(foxIn(match));
      match = scored(match, i % 2 === 0);
    }
    expect(seen).toEqual([[1, 4, false], [0, 4, true], [1, 5, false], [0, 5, true]]);
  });

  it('gives the round to whoever got what they were after, and the match to the first with three', () => {
    const match = play(newMatch(1, 0), [true, false, true]);
    // Clover is the hen, then the fox, then the hen again.
    expect(match.rounds).toEqual([0, 0, 0]);
    expect(wonBy(match, 0)).toBe(ROUNDS_TO_WIN);
    expect(winnerOf(match)).toBe(0);
    expect(scored(match, true)).toBe(match);
    expect(winnerOf(play(newMatch(0, 0), [true, true, true, true]))).toBeNull();
    expect(play(newMatch(0, 0), [true, true, true, true, true]).rounds).toHaveLength(5);
    expect(winnerOf(play(newMatch(0, 0), [true, true, true, true, true]))).toBe(1);
  });

  it('goes on with fresh boards in the next one', () => {
    expect(nextFrom(play(newMatch(0, 2), [true, false, true]))).toBe(4);
    expect(nextFrom(play(newMatch(0, 2), [true, true, true, true]))).toBe(4);
  });
});

describe('what is kept', () => {
  let shelf: Record<string, string>;
  beforeEach(() => {
    shelf = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => shelf[k] ?? null, setItem: (k: string, v: string) => (shelf[k] = v) });
    return () => vi.unstubAllGlobals();
  });

  it('keeps the most stars, the matches and the next board', () => {
    expect(duoBest()).toBeNull();
    solvedTogether('meet', 3);
    solvedTogether('meet', 1);
    solvedTogether('ride', 2);
    expect(loadDuo().stars).toEqual({ meet: 3, ride: 2 });
    expect(duoBest()).toBe('2 of 6 boards together');
    wonMatch(1);
    comesNext(3);
    expect(duoBest()).toBe('2 of 6 boards together, 1 match played');
    wonMatch(0);
    expect(loadDuo()).toMatchObject({ matches: 2, wins: [1, 1], next: 3 });
  });

  it('makes do with junk, and with no storage at all', () => {
    for (const junk of ['', '{', 'null', '[]', '7', '{"stars":[1],"wins":3,"next":"x"}', '{"stars":{"meet":-1,"nope":3,"toString":1},"wins":[1e99,null],"next":-4}']) {
      shelf['chicken-scratch.duo.v1'] = junk;
      expect(loadDuo().stars).toEqual({});
      expect(Number.isInteger(loadDuo().matches)).toBe(true);
      expect(loadDuo().next).toBe(0);
    }
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } });
    expect(duoBest()).toBeNull();
    expect(solvedTogether('fair', 2).stars).toEqual({ fair: 2 });
  });
});

describe('side by side', () => {
  it('has six boards of its own', () => {
    expect(TOGETHER.map((b) => b.level.id)).toEqual([...TOGETHER_IDS]);
    const ids = new Set(LEVELS.map((l) => l.id));
    for (const { level } of [...TOGETHER, ...VERSUS]) {
      expect(ids.has(level.id)).toBe(false);
      expect(level.goal).toBeTruthy();
    }
    for (const { level } of TOGETHER) expect(level.hint).toBeTruthy();
  });

  it.each(TOGETHER_IDS.map((id) => [id]))('%s takes both pens, and gives three stars for a tidy job', (id) => {
    const b = TOGETHER.find((t) => t.level.id === id)!;
    const [clover, berry] = DUO_SOLUTIONS[id];
    const first = draw(b, 0, [], clover);
    const both = draw(b, 1, first, berry);
    expect(both).toHaveLength(clover.length + berry.length);
    const game = DuoGame.run(b, both);
    expect(game.status).toBe('won');
    expect(sharedStars(b, game)).toBe(3);
    expect(DuoGame.run(b, first).status).toBe('lost');
    expect(DuoGame.run(b, draw(b, 1, [], berry)).status).toBe('lost');
    expect(DuoGame.run(b, []).status).toBe('lost');
  });

  it.each(TOGETHER_IDS.map((id) => [id]))('%s forgives a hand that is not quite steady', (id) => {
    const b = TOGETHER.find((t) => t.level.id === id)!;
    const rnd = dice(8);
    const off = (shapes: Vec[][]) =>
      shapes.map((s) => {
        const [dx, dy] = [(rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12];
        return s.map(([x, y]): Vec => [x + dx, y + dy]);
      });
    let won = 0;
    for (let i = 0; i < 10; i++) if (DuoGame.run(b, draw(b, 1, draw(b, 0, [], off(DUO_SOLUTIONS[id][0])), off(DUO_SOLUTIONS[id][1]))).status === 'won') won++;
    expect(won).toBeGreaterThanOrEqual(8);
  });

  it('takes a star off for more shapes and for more ink', () => {
    const b = TOGETHER[0];
    const both = draw(b, 1, draw(b, 0, [], DUO_SOLUTIONS.meet[0]), DUO_SOLUTIONS.meet[1]);
    const more = draw(b, 1, both, [[[6, 1], [7.2, 1]]]);
    const game = DuoGame.run(b, more);
    expect(game.status).toBe('won');
    expect(tallyOf(b, game)).toMatchObject({ shapes: { had: 3, ok: false }, ink: { ok: false } });
    expect(sharedStars(b, game)).toBe(1);
    expect(sharedStars(b, DuoGame.run(b, []))).toBe(0);
  });
});

describe('hen against fox', () => {
  it('has six boards, with wire round the hen and the nest, and more ink for the hen', () => {
    expect(VERSUS).toHaveLength(6);
    for (const { level, kits } of VERSUS) {
      expect(kits[1].metres).toBeGreaterThan(kits[0].metres);
      expect(kits[1].ink).toBe(kits[0].ink);
      const spots = level.pieces.filter((p) => p.id === 'hen' || p.id === 'nest');
      expect(spots).toHaveLength(2);
      for (const { x, y } of spots) expect(level.noDraw!.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)).toBe(true);
    }
  });

  it('plays the second round on the same board the other way round', () => {
    const [first, second] = [VERSUS[0], flippedBoard(0)];
    expect(flippedBoard(0)).toBe(second);
    const x = (b: DuoBoard, id: string) => new DuoGame(b, 0).body(id)!.getPosition().x;
    expect(x(second, 'hen')).toBeCloseTo(10 - x(first, 'hen'));
    expect(x(second, 'nest')).toBeCloseTo(10 - x(first, 'nest'));
    const hop = flipped(board('hop'));
    expect(hop.kits[0].wire![0].x).toBeCloseTo(0);
  });

  it('lets the fox put no lid on the nest', () => {
    for (const { level, kits } of VERSUS) {
      const { x, y, shape } = level.pieces.find((p) => p.id === 'nest')!;
      const [w, h] = 'w' in shape && 'h' in shape ? [shape.w, shape.h] : [0, 0];
      const over = kits[0].wire!.find((r) => r.x <= x - w / 2 && r.x + r.w >= x + w / 2)!;
      expect(over.y).toBeLessThan(y + h / 2);
      expect(over.y + over.h).toBe(14);
      expect(kits[1].wire).toBeUndefined();
    }
  });

  it.each(VERSUS.map((b, i) => [b.level.id, i]))('%s is a fair one', (_id, i) => {
    // A sample of random plays, so the bounds are wide. With fewer foxes there may be no good one among them. Neither side has it in the bag, though.
    const { share } = duel(VERSUS[i as number], 24, 48, 11);
    expect(share(12)).toBeGreaterThan(0.2);
    expect(share(12)).toBeLessThan(0.8);
  }, 120_000);

  it.each(VERSUS.map((b, i) => [b.level.id, i]))('%s always leaves the hen a way', (_id, i) => {
    const b = VERSUS[i as number];
    const rnd = dice(21);
    for (let n = 0; n < 3; n++) expect(answer(b, anyPlay(b, 0, rnd), rnd, 600).answers).toHaveLength(1);
  }, 120_000);
});

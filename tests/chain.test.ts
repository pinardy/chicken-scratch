import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chainBest } from '../src/fair/chain/best';
import { CHAIN_BOARDS } from '../src/fair/chain/boards';
import { ChainGame, restless } from '../src/fair/chain/chainGame';
import { button, corn, crate, domino, dominoes, gate, hen, makeBoard, mill, shelf } from '../src/fair/chain/kit';
import { MEDALS, medalsFor } from '../src/fair/chain/medals';
import { ChainScore, POINTS } from '../src/fair/chain/score';
import { loadChain, saveChain, seedOf, surpriseId, withScore } from '../src/fair/chain/store';
import { surpriseBoard } from '../src/fair/chain/surprise';
import { pathLength } from '../src/game/geometry';
import type { LevelDef, Vec } from '../src/game/types';
import { GOLD_LINES } from './chainLines';

function play(level: LevelDef, line: Vec[]): ChainGame {
  const game = new ChainGame(level);
  game.drawShape(line);
  expect(game.drawn.length, `${level.id}: the line landed`).toBe(1);
  for (let i = 0; !game.done; i++) {
    expect(i).toBeLessThan(61 * 60);
    game.step();
  }
  return game;
}
const told = (game: ChainGame) => game.score.hits.map((h) => `${h.what.id} ${h.verb} ${h.points}`);

describe('the boards', () => {
  it('are ten, each with its medals in order', () => {
    expect(CHAIN_BOARDS.map((b) => b.id).sort()).toEqual(Object.keys(MEDALS).sort());
    for (const [bronze, silver, gold] of Object.values(MEDALS)) expect(bronze < silver && silver < gold).toBe(true);
  });

  it.each(CHAIN_BOARDS.map((b) => [b.id, b] as const))('%s stands still until the line lands', (_, board) => {
    expect(restless(board)).toEqual([]);
  });

  it.each(CHAIN_BOARDS.map((b) => [b.id, b] as const))('%s has a gold in it', (id, board) => {
    const line = GOLD_LINES[id];
    expect(pathLength(line)).toBeLessThanOrEqual(board.inkLimit!);
    const game = play(board, line);
    expect(medalsFor(id, game.score.total)).toBe(3);
    // And the same line does the same again.
    expect(told(play(board, line))).toEqual(told(game));
  });
});

describe('the score', () => {
  /** Three planks in a row on the floor, tipped over by a line that falls against the first. */
  const row = makeBoard('row', { title: '', metres: 3 }, dominoes(3, 4.4, 3, 0));
  const push: Vec[] = [[2.4, 0.1], [2.7, 1.8]];

  it('goes up by a link for each thing down the chain', () => {
    const { score } = play(row, push);
    expect(told(play(row, push))).toEqual(['p0 moved 10', 'p1 moved 20', 'p2 moved 30']);
    expect(score.total).toBe(60);
    expect(ChainScore.chainTo(score.longest).map((l) => l.what!.id)).toEqual(['p0', 'p1', 'p2']);
    expect([score.setOff.size, score.things]).toEqual([3, 3]);
  });

  it('counts what happens to a thing once for each kind of thing', () => {
    // She goes over the edge, and what she lands on goes to pieces.
    const board = makeBoard('drop', { title: '', metres: 2 }, shelf(3, 7, 2), hen(3.7, 7), crate(4.4, 0, 1, 3));
    const { score } = play(board, [[3, 8.6], [3.2, 7.2], [3.2, 8.6]]);
    const verbs = score.hits.map((h) => `${h.what.id} ${h.verb}`);
    expect(new Set(verbs).size).toBe(verbs.length);
    expect(score.total).toBe(score.hits.reduce((sum, h) => sum + POINTS[h.verb] * h.link.n, 0));
  });

  it('hands the chain on from a button to its gate', () => {
    const board = makeBoard('press', { title: '', metres: 3 }, button(3, 0, 'door', 1, 2), gate('door', 7, 1, 0.3, 2, [7, 3]));
    const { hits } = play(board, [[2.4, 1], [3.6, 1], [2.4, 1.2], [3.6, 1.2]]).score;
    expect(hits.map((h) => `${h.what.id} ${h.verb} ${h.link.n}`)).toEqual(['p0 pressed 1', 'door opened 2']);
  });

  it('gives corn to birds only, and takes it off the board', () => {
    const board = makeBoard('corn', { title: '', metres: 3 }, corn(5, 6), corn(2, 3), hen(2, 0));
    const missed = play(board, [[4.8, 9], [5.2, 9]]);
    expect(missed.score.total).toBe(0);
    expect(missed.pieces.length).toBe(3);

    const falls = makeBoard('peck', { title: '', metres: 3 }, shelf(4, 6, 1), hen(4.4, 6), corn(5, 2.5));
    const fed = play(falls, [[3.2, 8], [4.2, 6.9]]);
    expect(told(fed)).toEqual(['p1 moved 10', 'p2 eaten 100']);
    expect(fed.pieces.some((p) => p.def.id === 'p2')).toBe(false);
  });

  it('is over even where a mill never rests, and nothing scores by itself', () => {
    const board = makeBoard('mill', { title: '', metres: 2 }, mill(5, 5, 1.5, 90), domino(9, 0));
    const game = play(board, [[1, 1], [2, 1]]);
    expect(game.score.total).toBe(0);
    expect(game.time).toBeLessThan(12);
  });

  it('takes one line only', () => {
    const game = new ChainGame(row);
    game.drawShape(push);
    expect(game.beginStroke([8, 8])).toBe(false);
    expect(game.status).toBe('running');
  });
});

describe('surprise boards', () => {
  /** Lines anybody would try first: up against the first thing on the top shelf. */
  function tip(level: LevelDef): number {
    const top = level.pieces.filter((p) => !p.fixed && p.y > 11).sort((a, b) => a.x - b.x);
    // The one on the box is what they all fall towards.
    const right = top[top.length - 1].y > 12 || top[top.length - 2].y > 12;
    const [first, way] = right ? [top[0], 1] : [top[top.length - 1], -1];
    return Math.max(
      ...[[0.44, 0.2, 13], [0.6, 0.16, 12.9], [0.7, 0.2, 13.1], [0.5, 0.25, 12.4]].map(([foot, head, y]) => {
        const game = new ChainGame(level);
        game.drawShape([[first.x - way * foot, 11.25], [first.x - way * head, y]]);
        while (game.drawn.length && !game.done) game.step();
        return game.score.total;
      }),
    );
  }

  it('are the same for the same number, and differ otherwise', () => {
    expect(surpriseBoard(1234)).toEqual(surpriseBoard(1234));
    expect(surpriseBoard(1234).pieces).not.toEqual(surpriseBoard(1235).pieces);
  });

  it('stand still until the line lands, all of them', () => {
    for (let seed = 1; seed <= 9999; seed += 199) expect(restless(surpriseBoard(seed), 6), `no. ${seed}`).toEqual([]);
  });

  it('have a good score in them', () => {
    const scores = Array.from({ length: 16 }, (_, i) => tip(surpriseBoard(3 + 611 * i))).sort((a, b) => a - b);
    expect(scores[2]).toBeGreaterThan(300);
    expect(scores[8]).toBeGreaterThan(1000);
  });
});

describe('what is kept', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  });
  const KEY = 'chicken-scratch.chain.v1';
  const line: Vec[] = [[1, 2], [3, 4]];

  it('is the best on each board, with its line', () => {
    let log = withScore({ best: {} }, 'knock', 300, line);
    expect(withScore(log, 'knock', 300, [[5, 5]])).toBe(log);
    log = withScore(log, 'knock', 700, [[1.23456, 14.02], [3, 4]]);
    saveChain({ ...log, last: 'knock' });
    expect(loadChain()).toEqual({ best: { knock: { score: 700, line: [[1.23, 14], [3, 4]] } }, last: 'knock' });
  });

  it('comes back without whatever is wrong with it', () => {
    const bad = {
      best: {
        knock: { score: 300, line },
        nowhere: { score: 300, line },
        __proto__: { score: 300, line },
        farm: { score: 1.5, line },
        scrap: { score: 1e9, line },
        mills: { score: 300, line: [[1, 99]] },
        burrows: { score: 300, line: [] },
        'surprise-7': { score: 50, line },
        'surprise-0': { score: 50, line },
        'surprise-007': { score: 50, line },
      },
      last: 'nowhere',
    };
    localStorage.setItem(KEY, JSON.stringify(bad));
    expect(loadChain()).toEqual({ best: { knock: { score: 300, line }, 'surprise-7': { score: 50, line } } });
    for (const junk of ['{', '7', 'null', '[]', '{"best":3}']) {
      localStorage.setItem(KEY, junk);
      expect(loadChain()).toEqual({ best: {} });
    }
  });

  it('has room for the last thirty surprise boards', () => {
    let log = withScore({ best: {} }, 'knock', 300, line);
    for (let n = 1; n <= 35; n++) log = withScore(log, surpriseId(n), 10 * n, line);
    const kept = Object.keys(log.best).map(seedOf).filter((n) => n !== null);
    expect(kept.sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 6));
    expect(log.best.knock.score).toBe(300);
  });

  it('is what the hub tells', () => {
    expect(chainBest()).toBeNull();
    saveChain(withScore({ best: {} }, 'surprise-12', 1234, line));
    expect(chainBest()).toBe('Best score 1,234');
    saveChain({ best: { knock: { score: MEDALS.knock[2], line }, farm: { score: MEDALS.farm[0], line } } });
    expect(chainBest()).toBe('2 medals, 1 of them gold');
    saveChain({ best: { knock: { score: MEDALS.knock[2], line } } });
    expect(chainBest()).toBe('1 gold medal');
  });

  it('is told without the engine', () => {
    const seen = new Set<string>();
    const follow = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const text = readFileSync(file, 'utf8');
      for (const [, path] of text.matchAll(/^import (?!type).*from '(.+)';/gm)) follow(new URL(`${path}.ts`, `file://${file}`).pathname);
    };
    follow(new URL('../src/fair/chain/best.ts', import.meta.url).pathname);
    expect([...seen].map((f) => f.split('/').pop()).sort()).toEqual(['best.ts', 'medals.ts', 'store.ts', 'types.ts']);
  });
});

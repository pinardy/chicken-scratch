import { describe, expect, it, vi } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { FreeGame } from '../src/free/freeGame';
import { loadBoard, saveBoard } from '../src/free/store';
import { ELASTIC_LEVELS } from '../src/game/chapters/elastic';
import { DRAWN, MOST, stretchOf } from '../src/game/elastic';
import type { Game } from '../src/game/engine';
import { dist } from '../src/game/geometry';
import { INK_CHOICES, INK_IDS } from '../src/game/inks';
import { MAX_ROPE, worldOf } from '../src/game/rope';
import { Playback } from '../src/game/playback';
import { Attempt, Rewinder } from '../src/game/undo';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { board, run } from './board';
import { replay } from './replay';
import { loop, zigzag, type ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

const yard = (pieces: PieceDef[] = [], more: Partial<LevelDef> = {}): Game => board(pieces, { ink: 'elastic', ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });
const block = (id: string, x: number, y: number, w: number, h: number): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const crate = (x: number, y: number, size = 1, density = 1): PieceDef => ({ id: 'crate', shape: { kind: 'box', w: size, h: size }, x, y, density });
const beam = block('beam', 5, 12, 3, 0.3);
const posts = [block('p1', 2.5, 2.5, 0.5, 5), block('p2', 7.5, 2.5, 0.5, 5)];
const NET: Vec[] = [[2.7, 5], [7.3, 5]];
const at = (g: Game, id: string): Vec => {
  const p = g.body(id)!.getPosition();
  return [p.x, p.y];
};
const tiedTo = (g: Game, i = 0) => g.drawn[i].rope!.ties.map((t) => t?.body ?? null);
const ends = (g: Game, i = 0): [Vec, Vec] => {
  const { links } = g.drawn[i].rope!;
  const last = links[links.length - 1];
  return [worldOf({ body: links[0].body, local: links[0].a }), worldOf({ body: last.body, local: last.b })];
};
/** Where a hen comes to hang on a line of this length, and how far she drops first and then comes back up. */
const bungee = (length: number, density = 1) => {
  const g = yard([beam, { ...hen(5, 11.8 - length - 0.4), density }]);
  g.drawShape([[5, 11.7], [5, 11.7 - length]]);
  return g;
};

describe('how elastic pulls', () => {
  it('pulls what it holds together as soon as it is drawn', () => {
    const g = bungee(6);
    const low = at(g, 'hen')[1];
    run(g, 0.7);
    expect(at(g, 'hen')[1]).toBeGreaterThan(low + 2);
  });

  it('wants to be half as long as it was drawn', () => {
    const g = yard();
    g.drawShape([[2, 3], [8, 3]]);
    run(g, 4);
    // It lands in a bit of a crumple.
    expect(dist(...ends(g))).toBeGreaterThan(2);
    expect(dist(...ends(g))).toBeLessThan(6 / DRAWN + 0.2);
    expect(stretchOf(g.drawn[0].rope!)).toBeCloseTo(1, 1);
  });

  it('stretches by the same share under the same weight, however long it is', () => {
    const share = (length: number) => stretchOf(run(bungee(length), 16).drawn[0].rope!);
    // The long one has more of itself to carry.
    expect(share(6) / share(3)).toBeGreaterThan(0.95);
    expect(share(6) / share(3)).toBeLessThan(1.15);
  });

  it('stretches further under more weight, in step', () => {
    const past = (density: number) => stretchOf(run(bungee(4, density), 20).drawn[0].rope!) - 1;
    expect(past(3) / past(1)).toBeGreaterThan(2);
    expect(past(3) / past(1)).toBeLessThan(3.2);
  });

  it('is the same wherever the points of the stroke happen to fall', () => {
    const height = (points: Vec[]) => {
      const g = yard([beam, hen(5, 5)]);
      g.drawShape(points);
      let most = 0;
      run(g, 4, () => (most = Math.max(most, at(g, 'hen')[1])));
      return most;
    };
    const few = height([[5, 11.7], [5, 5.4]]);
    expect(height([[5, 11.7], [5, 11.6], [5, 11.5], [5, 11], [5, 8], [5, 7.9], [5, 5.4]])).toBeCloseTo(few, 1);
    expect(height(Array.from({ length: 64 }, (_, i): Vec => [5, 11.7 - (i * 6.3) / 63]))).toBeCloseTo(few, 1);
  });

  it('gives no further than about twice as long as it was drawn', () => {
    const g = yard([beam, crate(5, 9, 1.6, 4)]);
    g.drawShape([[5, 11.7], [5, 9.7]]);
    let most = 0;
    run(g, 6, () => (most = Math.max(most, stretchOf(g.drawn[0].rope!))));
    expect(most).toBeGreaterThan(DRAWN);
    expect(most).toBeLessThan(MOST * 1.35);
  });

  it('weighs what it was drawn to, and carries its own weight', () => {
    const mass = (points: Vec[]) => {
      const g = yard();
      g.drawShape(points);
      return g.drawn[0].rope!.links.reduce((sum, l) => sum + l.body.getMass(), 0);
    };
    expect(mass([[2, 5], [8, 5]]) / mass([[2, 5], [5, 5]])).toBeCloseTo(2, 1);
  });

  it('can be no longer than rope can', () => {
    const g = yard();
    g.drawShape(zigzag(1, 9, 2, 12, 6));
    expect(g.drawn[0].rope!.links.length).toBeLessThan(60);
    expect(MAX_ROPE).toBe(12);
  });
});

describe('a net', () => {
  it('sags under a hen and throws her back up, less high each time, until she lies still', () => {
    const g = yard([...posts, hen(5, 8.5)]);
    g.drawShape(NET);
    const y: number[] = [];
    run(g, 14, () => y.push(at(g, 'hen')[1]));
    const tops = y.filter((v, i) => i > 30 && v > y[i - 1] && v >= (y[i + 1] ?? 99));
    expect(Math.min(...y)).toBeLessThan(5.1);
    expect(tops[0]).toBeGreaterThan(6.2);
    expect(tops[0]).toBeLessThan(8.5);
    for (let i = 1; i < Math.min(4, tops.length); i++) expect(tops[i]).toBeLessThan(tops[i - 1]);
    expect(g.isMoving()).toBe(false);
  });

  it('catches even a small, heavy, fast ball', () => {
    for (const x of [4.2, 4.55, 5, 5.3]) {
      const g = yard([...posts, { id: 'hen', shape: { kind: 'ball', r: 0.2 }, x, y: 13, density: 4 }]);
      g.drawShape(NET);
      // It may well roll off the end later. The first bounce has to come from above.
      let low = 99;
      let turned = false;
      run(g, 3, () => {
        const y = at(g, 'hen')[1];
        if (!turned && y > low + 0.02) turned = true;
        if (!turned) low = Math.min(low, y);
      });
      expect(low, `from ${x}`).toBeGreaterThan(0.6);
    }
  });

  it('bears a crate that is far too heavy without blowing up', () => {
    const g = yard([...posts, crate(5, 9, 2, 3)]);
    g.drawShape(NET);
    let fastest = 0;
    run(g, 15, () => {
      for (const l of g.drawn[0].rope!.links) fastest = Math.max(fastest, l.body.getLinearVelocity().length());
    });
    expect(fastest).toBeLessThan(40);
    expect(g.isMoving()).toBe(false);
  });

  it('is gentle with an egg that plain ink and rope would break', () => {
    const cracked = (ink: LevelDef['ink']) => {
      const g = yard([...posts, { id: 'egg', shape: { kind: 'ball', r: 0.38 }, x: 5, y: 10.4, skin: 'egg', fragile: 5 }], { ink });
      g.drawShape(NET);
      return run(g, 4).status === 'lost';
    };
    expect(cracked('elastic')).toBe(false);
    expect(cracked('rope')).toBe(true);
  });
});

describe('its ends', () => {
  it('hold on to what they are drawn over, also when that is where the line begins', () => {
    const g = yard([beam, hen(5, 8)]);
    expect(g.beginStroke([5, 8.1])).toBe(true);
    for (let y = 8.2; y < 12; y += 0.1) g.extendStroke([5, y]);
    expect(g.knots.every(Boolean)).toBe(true);
    expect(g.endStroke()).toBe(true);
    expect(tiedTo(g)).toEqual([g.body('hen'), g.body('beam')]);
  });

  it('spring back when they hold nothing', () => {
    const g = yard([beam]);
    g.drawShape([[5, 11.7], [5, 6]]);
    expect(tiedTo(g)).toEqual([g.body('beam'), null]);
    run(g, 3);
    expect(ends(g)[1][1]).toBeGreaterThan(8);
  });

  it('hold on to each other if there is nothing else: a rubber band', () => {
    const g = yard([hen(5, 5)]);
    g.drawShape(loop(5, 5, 1.2));
    expect(g.drawn[0].rope!.band!.ring).toBe(true);
    run(g, 5);
    // It has closed around her.
    const [x, y] = at(g, 'hen');
    for (const l of g.drawn[0].rope!.links) expect(dist([x, y], [l.body.getPosition().x, l.body.getPosition().y])).toBeLessThan(1);
    expect(g.isMoving()).toBe(false);
  });

  it('don\u2019t close a loop that hangs from something', () => {
    const g = yard([beam]);
    g.drawShape([[5, 11.7], [6, 10.5], [5, 9.5], [4, 10.5], [4.9, 11.7]]);
    expect(g.drawn[0].rope!.band!.ring).toBe(false);
  });

  it('make a dot of a tap, like any other ink', () => {
    const g = yard();
    g.drawShape([[5, 5]]);
    expect(g.drawn).toHaveLength(1);
    expect(g.drawn[0].rope).toBeUndefined();
  });
});

describe('elastic that is cut, burnt or rubbed out', () => {
  const cut = (g: Game) => {
    const [a, b] = ends(g, 0);
    return dist(a, b);
  };

  it('snaps back on either side of the scissors', () => {
    const snips: PieceDef = { id: 'snips', shape: { kind: 'box', w: 2, h: 0.9 }, x: 4.5, y: 4.45, angle: -90, fixed: true, snips: { every: 9, first: 0.5 } };
    const g = yard([block('p1', 1, 2, 0.5, 4), block('p2', 9, 2, 0.5, 4), snips]);
    expect(g.drawShape([[1.4, 3.8], [8.6, 3.8]])).toBe(true);
    run(g, 1.6);
    expect(g.snips!.count.snipped).toBeGreaterThan(0);
    expect(cut(g)).toBeLessThan(3.2);
    expect(g.ropes!.count.twangs).toBeGreaterThan(0);
  });

  it('opens a rubber band where it is cut', () => {
    const snips: PieceDef = { id: 'snips', shape: { kind: 'box', w: 2, h: 0.9 }, x: 3.55, y: 4, fixed: true, snips: { every: 9, first: 0.6 } };
    const g = yard([snips, { ...hen(5, 4), fixed: true }]);
    expect(g.drawShape(loop(5, 4, 1.1))).toBe(true);
    expect(g.drawn[0].rope!.band!.ring).toBe(true);
    run(g, 0.6);
    expect(g.drawn.filter((d) => !d.gone && d.rope?.band?.ring)).toHaveLength(0);
    expect(g.drawn.filter((d) => !d.gone).length).toBeGreaterThan(0);
  });

  it('burns, and lets go', () => {
    const g = yard([beam, hen(5, 4), { id: 'fire', shape: { kind: 'box', w: 1, h: 0.6 }, x: 5.3, y: 8, fixed: true, fire: true }]);
    g.drawShape([[5, 11.7], [5, 4.4]]);
    run(g, 12);
    expect(tiedTo(g).filter(Boolean).length).toBeLessThan(2);
    expect(at(g, 'hen')[1]).toBeLessThan(1);
  });

  it('throws what it held when it is rubbed out as it pulls', () => {
    const g = yard([beam, hen(5, 5)], { erasers: 1 });
    g.drawShape([[5, 11.7], [5, 5.4]]);
    run(g, 0.4);
    const [, y] = at(g, 'hen');
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.3);
    expect(at(g, 'hen')[1]).toBeGreaterThan(y + 0.8);
    run(g, 4);
    expect(at(g, 'hen')[1]).toBeLessThan(0.6);
  });
});

describe('elastic together with other things', () => {
  it('stays where it is pinned', () => {
    const g = yard([], { pins: 1 });
    g.drawShape([[2, 8], [8, 8]]);
    g.togglePin(g.aimPin([5, 8])!);
    g.start();
    run(g, 6);
    const low = Math.max(...ends(g).map(([, y]) => y));
    expect(low).toBeGreaterThan(5);
    expect(low).toBeLessThan(8);
  });

  it('is drawn in the mirror too', () => {
    const g = yard([block('a', 2, 9, 2, 0.3), block('b', 8, 9, 2, 0.3)], { mirror: true });
    g.drawShape([[2, 8.8], [2, 5]]);
    expect(g.drawn).toHaveLength(2);
    expect(tiedTo(g, 1)).toEqual([g.body('b'), null]);
    expect(ends(g, 1)[0][0]).toBeCloseTo(8, 1);
  });

  it('hangs upwards where things fall up, and pulls as hard on the moon', () => {
    const up = yard([block('low', 5, 1, 3, 0.3), hen(5, 4)], { upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    up.drawShape([[5, 1.2], [5, 3.6]]);
    run(up, 16);
    expect(at(up, 'hen')[1]).toBeGreaterThan(2);
    const hop = (moon: boolean) => {
      const g = yard([beam, hen(5, 3)], { moon });
      g.drawShape([[5, 11.7], [5, 3.4]]);
      return at(run(g, 0.4), 'hen')[1];
    };
    expect(hop(true)).toBeGreaterThan(hop(false));
  });

  it('lets a balloon tug at it', () => {
    const g = board([block('low', 5, 0.5, 2, 1)], { inks: ['elastic', 'balloon'] });
    g.inkPick = 'balloon';
    g.drawShape(zigzag(3.5, 6.5, 5, 6, 5));
    g.inkPick = 'elastic';
    g.drawShape([[5, 1.1], [5, 4.9]]);
    expect(tiedTo(g, 1).every(Boolean)).toBe(true);
    run(g, 14);
    const y = g.drawn[0].body.getPosition().y;
    expect(y).toBeGreaterThan(2);
    expect(y).toBeLessThan(11);
  });

  it('is told apart by name', () => {
    expect(INK_IDS).toHaveLength(9);
    expect(INK_CHOICES.elastic.label).toBe('Elastic ink');
  });

  it('is cheap', () => {
    let best = Infinity;
    for (let n = 0; n < 4; n++) {
      const g = yard([...posts, hen(5, 8.5), crate(3.8, 7)]);
      for (const y of [5, 4, 3]) g.drawShape([[2.7, y], [7.3, y]]);
      const t = performance.now();
      run(g, 2);
      best = Math.min(best, (performance.now() - t) / 120);
    }
    expect(best).toBeLessThan(4);
  });
});

describe('playing it again', () => {
  const script: ScriptedShape[] = [
    { at: 0, points: NET },
    { at: 1.2, points: loop(5, 9, 0.9) },
    { at: 2, points: [[1, 9], [2.5, 4]] },
  ];
  const level = { ...yard([...posts, hen(5, 8.5)]).level };
  const state = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

  it('goes the same way every time', () => {
    expect(state(replay(level, script, 8).game)).toEqual(state(replay(level, script, 8).game));
  });

  it('comes back from an undo exactly as it was, and from a replay too', () => {
    const g = new Attempt(level);
    g.drawShape(NET);
    run(g, 2.3);
    const was = state(g);
    g.drawShape(loop(2, 9, 0.9));
    run(g, 1);
    const back = new Rewinder().undo(g)!;
    expect(state(back)).toEqual(was);
    const once = replay(level, [script[0]], 2.3).game;
    for (const x of [back, once]) {
      x.drawShape([[1, 9], [2, 10]]);
      run(x, 3);
    }
    expect(state(back)).toEqual(state(once));

    const boss = ELASTIC_LEVELS.at(-1)!;
    const won = new Attempt(boss);
    for (const s of SOLUTIONS[boss.id]) {
      won.drawShape(s.points);
      for (const p of s.pins ?? []) won.tapPin(p);
    }
    won.start();
    for (let i = 0; i < 1200 && won.status === 'running'; i++) won.step();
    expect(won.status).toBe('won');
    const again = new Playback(won);
    for (let i = 0; i < 1200 && again.status !== 'won'; i++) again.step();
    expect(again.time).toBe(won.time);
  });

  it('comes through the editor and a link', () => {
    for (const l of ELASTIC_LEVELS) {
      const { id: _, chapter: __, ...def } = l;
      const back = decodeLevel(encodeLevel({ ...def, id: 'x' } as LevelDef));
      expect('level' in back && back.level?.ink, l.id).toBe('elastic');
    }
  });

  it('goes on in free play as stretched as it was, on a new board and out of the store', () => {
    const lines = [{ id: 'line:1', ink: 'elastic' as const, points: NET }, { id: 'line:2', ink: 'elastic' as const, points: loop(8.8, 9, 0.8) }];
    const g = FreeGame.from({ level: { ...level, pieces: [...posts, hen(5, 8.5)] }, lines });
    g.go();
    run(g, 6);
    const loose = (x: FreeGame) => x.drawn.map((d) => stretchOf(d.rope!));
    expect(loose(g)[0]).toBeGreaterThan(1.8);
    expect(loose(g)[1]).toBeLessThan(1.2);
    expect(g.drawn[1].rope!.band!.ring).toBe(true);

    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.drawn[1].rope!.band!.ring).toBe(true);
    loose(next).forEach((v, i) => expect(v).toBeCloseTo(loose(g)[i], 6));
    expect(at(next, 'hen')[1]).toBeCloseTo(at(g, 'hen')[1], 6);

    // A line that is moved is put down as it is by then. The rubber band must not be tightened by that.
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    saveBoard({ level: next.setup.level, lines: next.drawn.map((d, i) => next.lineNow(d, `line:${i + 1}`)) });
    const later = FreeGame.from(loadBoard()!);
    vi.unstubAllGlobals();
    expect(later.drawn[1].rope!.band!.ring).toBe(true);
    loose(later).forEach((v, i) => expect(Math.abs(v - loose(next)[i])).toBeLessThan(0.15));
  });
});

describe('the levels', () => {
  it('need elastic: the same solution fails with rope and with plain ink', () => {
    for (const l of ELASTIC_LEVELS) {
      for (const ink of ['rope', undefined] as const) expect(replay({ ...l, ink }, SOLUTIONS[l.id], 14).game.status, `${l.id} with ${ink ?? 'plain ink'}`).not.toBe('won');
    }
  });

  it('start easy and end on a boss', () => {
    expect(ELASTIC_LEVELS.map((l) => l.difficulty)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'expert']);
    expect(ELASTIC_LEVELS.at(-1)!.boss).toBe(true);
  });
});

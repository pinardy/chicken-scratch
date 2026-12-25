import { describe, expect, it } from 'vitest';
import { addPiece, moveTo, shift } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn, turned } from '../src/free/toys';
import { flipShape, mirrored } from '../src/game/daily/twist';
import type { PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

/** His feet on the floor, facing right. */
const goat = (more: Partial<PieceDef> = {}, w = 1.6): PieceDef => ({ id: 'goat', shape: { kind: 'goat', w }, x: 3, y: 0.425 * w, fixed: true, butts: 8, faces: 'right', ...more });
const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const crow = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'crow', shape: { kind: 'crow', w: 1 }, x: 5, y: 8, fixed: true, drops: [8, 4], ...more });
const chick = (x: number, y = 0.3, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'chick', skin: 'chick', shape: { kind: 'ball', r: 0.3 }, x, y, ...more });
/** Out of everyone's way and too long for the crow, only to set the clock going. */
const go = (g: ReturnType<typeof board>) => (g.drawShape([[0.2, 13], [0.2, 11.3]]), g);

describe('goat', () => {
  it('butts what is in front of him after a warning, up and away, and settles', () => {
    const g = go(board([goat(), hen(4.35)]));
    let warned = 0;
    let top = 0;
    run(g, 0.38, () => (warned += g.goats!.goats[0].mood === 'horns' ? 1 : 0));
    expect(warned).toBeGreaterThan(18);
    expect(g.pieces[1].body.getPosition().x).toBeCloseTo(4.35, 1);
    run(g, 0.5);
    expect(g.goats!.count).toEqual({ grumbles: 1, butts: 1 });
    run(g, 6, () => (top = Math.max(top, g.pieces[1].body.getPosition().y)));
    // v²/4g above where she was.
    expect(top).toBeGreaterThan(1.8);
    expect(top).toBeLessThan(2.3);
    expect(g.pieces[1].body.getPosition().x).toBeGreaterThan(7.5);
    run(g, 60);
    expect(g.isMoving()).toBe(false);
  });

  it('leaves alone what is behind him, on his back or too far away', () => {
    const g = go(board([goat(), hen(1.7), hen(2.8, 1.35, { id: 'up' }), hen(5.2, 0.45, { id: 'far' })]));
    run(g, 3);
    expect(g.goats!.count.grumbles).toBe(0);
    expect(g.pieces[2].body.getPosition().y).toBeGreaterThan(1.2);
  });

  it('sends heavy things off slower, and ignores the heaviest and what is held', () => {
    const box = (w: number): PieceDef => ({ id: 'box', shape: { kind: 'box', w, h: 0.8 }, x: 3.95 + w / 2, y: 0.4 });
    const speed = (p: PieceDef) => {
      const g = go(board([goat(), p]));
      run(g, 0.7);
      return g.pieces[1].body.getLinearVelocity().x;
    };
    const [light, mid] = [speed(box(0.6)), speed(box(1.6))];
    expect(light).toBeGreaterThan(5);
    expect(mid).toBeLessThan(0.8 * light);
    expect(mid).toBeGreaterThan(2);
    expect(Math.abs(speed(box(4.2)))).toBeLessThan(0.1);
    expect(Math.abs(speed({ ...box(1), pivot: [4.45, 0.4] }))).toBeLessThan(0.1);
  });

  it('cannot get at anything through a wall', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.06, h: 1.4 }, x: 3.84, y: 0.7, fixed: true };
    expect(run(go(board([goat(), wall, hen(4.33)])), 3).goats!.count.grumbles).toBe(0);
  });

  it('breaks an egg if he butts hard', () => {
    const egg = (butts: number) => run(go(board([goat({ butts }), { ...hen(4.25, 0.35), shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 6 }])), 0.7);
    expect(egg(10).eggs!.spill).toBeTruthy();
    expect(egg(3).eggs!.spill).toBeFalsy();
  });

  it('gives up on what keeps coming back', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.2, h: 14 }, x: 5.3, y: 7, fixed: true };
    const g = run(go(board([goat(), wall, hen(4.4)])), 60);
    expect(g.goats!.count.butts).toBeLessThanOrEqual(8);
    expect(g.isMoving()).toBe(false);
  });
});

describe('crow', () => {
  it('fetches a small thing, drops it where he is told to and goes home', () => {
    const g = board([crow(), chick(2)]);
    run(g, 1);
    expect(g.crows!.busy).toBe(false);
    run(go(g), 12);
    const c = g.crows!.crows[0];
    expect(c.mood).toBe('sits');
    expect(c.at).toEqual([5, 8]);
    expect(c.solid).toBe(true);
    expect(g.pieces[1].body.getPosition().x).toBeCloseTo(8, 0);
    expect(g.pieces[1].body.getMass()).toBeGreaterThan(0.2);
    expect(g.crows!.count).toEqual({ caws: 1, grabs: 1, letGos: 1 });
    expect(g.isMoving()).toBe(false);
  });

  it('goes for metal first, then for the nearest, and never for a hen', () => {
    const g = go(board([crow(), hen(5), chick(4), chick(1, 0.25, { id: 'ball', skin: undefined, metal: true, shape: { kind: 'ball', r: 0.2 } })]));
    run(g, 0.6);
    expect(g.crows!.crows[0].prey).toBe(g.pieces[3].body);
    run(g, 20);
    expect(g.crows!.count.grabs).toBe(2);
    expect(g.pieces[1].body.getPosition().x).toBeCloseTo(5, 1);
  });

  it('does not see through a lid, but picks up a dot', () => {
    const lid: PieceDef = { id: 'lid', shape: { kind: 'box', w: 3, h: 0.2 }, x: 2, y: 1.4, fixed: true };
    expect(run(go(board([crow(), chick(2), lid])), 4).crows!.count.grabs).toBe(0);
    const g = board([crow()]);
    g.drawShape([[2, 0.2]]);
    run(g, 12);
    expect(g.drawn[0].body.getPosition().x).toBeCloseTo(8, 0);
  });

  it('leaves things that are tied, long, heavy or in the water', () => {
    const none = (pieces: PieceDef[], extra = {}) => expect(run(go(board([crow(), ...pieces], extra)), 6).crows!.count.grabs).toBe(0);
    none([{ id: 'box', shape: { kind: 'box', w: 0.8, h: 0.9 }, x: 2, y: 0.45 }]);
    none([{ id: 'stick', shape: { kind: 'box', w: 1.4, h: 0.15 }, x: 2, y: 0.08 }]);
    none([{ ...chick(2), pivot: [2, 0.4] }]);
    none([chick(2)], { water: [{ x: 0, y: 0, w: 4, h: 3 }] });
  });

  it('goes home without a thing that is gone, and what lay on his back falls', () => {
    const g = go(board([crow(), chick(2), hen(5, 8.9)]));
    run(g, 0.5);
    expect(g.pieces[2].body.getPosition().y).toBeGreaterThan(8.4);
    while (g.crows!.crows[0].mood !== 'out') g.step();
    g.pieces[1].body.setActive(false);
    run(g, 3);
    expect(g.crows!.count.grabs).toBe(0);
    expect(g.crows!.crows[0].mood).toBe('sits');
  });

  it('lets go above what is in the way, and comes to an end however full it is there', () => {
    const post: PieceDef = { id: 'post', shape: { kind: 'box', w: 1, h: 5 }, x: 8, y: 2.5, fixed: true };
    const g = go(board([crow(), chick(2), post]));
    let low = 0;
    run(g, 12, () => {
      if (g.crows!.count.letGos && !low) low = g.pieces[1].body.getPosition().y;
    });
    expect(low).toBeGreaterThan(5.2);
    expect(low).toBeLessThan(5.6);
    const full = go(board([crow(), chick(2), { ...post, y: 7, shape: { kind: 'box', w: 1, h: 14 } }]));
    run(full, 20);
    expect(full.crows!.crows[0].mood).toBe('sits');
  });

  it('carries through everything without touching it', () => {
    const g = go(board([crow({ drops: [8, 0.5] }), chick(2), hen(5), { id: 'wall', shape: { kind: 'box', w: 0.3, h: 6 }, x: 6.5, y: 3, fixed: true }]));
    run(g, 12);
    expect(g.pieces[2].body.getPosition().x).toBeCloseTo(5, 1);
    expect(g.pieces[1].body.getPosition().x).toBeCloseTo(8, 0);
  });
});

describe('goat and crow with the rest of the farm', () => {
  const where = (g: ReturnType<typeof board>) => g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y]);

  it('hands a thing on: what the crow drops in front of the goat gets butted', () => {
    const g = run(go(board([goat(), crow({ drops: [4.1, 2] }), chick(7)])), 9);
    expect(g.crows!.count.grabs).toBe(1);
    expect(g.goats!.count.butts).toBeGreaterThan(0);
  });

  it('sees only what is lit at night', () => {
    const lamp: PieceDef = { id: 'lamp', shape: { kind: 'box', w: 1.1, h: 0.9 }, x: 2, y: 0.45, lamp: 1.6 };
    const g = go(board([crow(), chick(7.5), chick(3, 0.3, { id: 'lit' }), lamp], { dark: true }));
    run(g, 1);
    expect(g.crows!.crows[0].prey).toBe(g.pieces[2].body);
  });

  it('lets go of what is pinned while he carries it, and pulls things out of the mud', () => {
    const g = board([crow()], { pins: 1, mud: [{ x: 1, y: 0, w: 3, h: 1 }] });
    g.drawShape([[2, 1.2], [2.6, 1.2]]);
    g.start();
    while (!g.crows!.count.grabs && g.time < 12) g.step();
    run(g, 0.9);
    const { body } = g.drawn[0];
    expect(body.getPosition().y).toBeGreaterThan(1.5);
    expect(g.tapPin([body.getPosition().x, body.getPosition().y])).toBe('pinned');
    run(g, 0.1);
    expect(g.crows!.crows[0].mood).toBe('home');
    expect(body.isDynamic()).toBe(true);
  });

  it('is taken back by undo in the middle of a flight', () => {
    const level = bare([crow(), chick(2), goat({ x: 6 }), hen(8)]);
    const play = (g: Attempt) => {
      g.drawShape([[0.2, 13], [0.2, 11.3]]);
      for (let i = 0; i < 200; i++) g.step();
      return g;
    };
    const g = play(new Attempt(level));
    expect(g.crows!.carries(g.pieces[1].body) || g.crows!.crows[0].mood === 'out').toBe(true);
    g.drawShape([[9, 12]]);
    for (let i = 0; i < 90; i++) g.step();
    const again = new Rewinder().undo(g)!;
    expect(where(again)).toEqual(where(play(new Attempt(level))));
    expect(again.crows!.crows[0].at).toEqual(play(new Attempt(level)).crows!.crows[0].at);
  });

  it('plays the same in a mirror', () => {
    const level = bare([crow(), chick(2), goat({ x: 6 }), hen(8)]);
    const line = { at: 0, points: [[0.2, 13], [0.2, 11.3]] as [number, number][] };
    const [a, b] = [board(level.pieces), board(mirrored(level).pieces)];
    a.drawShape(line.points);
    b.drawShape(flipShape(line).points);
    run(a, 6);
    run(b, 6);
    where(a).forEach(([x, y], i) => {
      expect(where(b)[i][0]).toBeCloseTo(10 - x, 1);
      expect(where(b)[i][1]).toBeCloseTo(y, 1);
    });
  });

  it('goes on in free play when the board changes in mid-flight', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: [crow(), chick(2), goat({ x: 6 }), hen(8)] }, lines: [] });
    game.go();
    while (!game.crows!.carries(game.pieces[1].body)) game.step();
    for (let i = 0; i < 60; i++) game.step();
    const now = game.board();
    expect(now.pieces[1].y).toBeGreaterThan(1);
    const next = game.changed({ now, next: now });
    for (let i = 0; i < 240; i++) {
      game.step();
      next.step();
    }
    where(next).flat().forEach((v, i) => expect(v).toBeCloseTo(where(game).flat()[i], 4));
    expect(next.crows!.count.letGos).toBe(1);
    // Without the crow it simply falls.
    const kept = { ...now, pieces: now.pieces.filter((p) => p.id !== 'crow') };
    const fallen = game.changed({ now, next: kept });
    expect(fallen.crows).toBeNull();
    expect(fallen.pieces[0].body.isDynamic()).toBe(true);
  });

  it('comes with a place to drop things that goes where he goes, and stays on the board', () => {
    const made = addPiece({ ...blank(1), pieces: [] }, 'crow')!;
    const find = (l: typeof made.level) => l.pieces.find((p) => p.id === made.sel)!;
    const p = find(made.level);
    expect(Math.hypot(p.drops![0] - p.x, p.drops![1] - p.y)).toBeGreaterThan(2);
    const moved = find(moveTo(made.level, made.sel, p.x - 1, p.y + 1));
    expect([moved.drops![0] - moved.x, moved.drops![1] - moved.y]).toEqual([p.drops![0] - p.x, p.drops![1] - p.y]);
    expect(shift(p, 9.5, 1).drops).toEqual([9.7, 0.3]);
    const put = putIn({ ...blank(1), pieces: [] }, 'crow', [9, 8])!.level.pieces[0];
    expect(put.drops![0]).toBeLessThan(7);
    expect(turned(crow({ drops: [7, 4] }), 1).drops).toEqual([3, 4]);
    expect(turned(goat(), 1).faces).toBe('left');
  });
});

describe('goat and crow, together with the rest', () => {
  it('stop working once they stand in a flood', () => {
    const wading = go(board([goat(), hen(8)], { flood: { to: 1.2, speed: 4 } }));
    run(wading, 1);
    wading.pieces[1].body.setTransform({ x: 4.35, y: 1.3 }, 0);
    run(wading, 2);
    expect(wading.goats!.count.butts).toBe(0);

    const g = go(board([crow({ y: 3 }), hen(1), chick(8.5, 6.3), { id: 'shelf', shape: { kind: 'box', w: 1, h: 0.2 }, x: 8.5, y: 5.9, fixed: true }], { flood: { to: 4, speed: 5 } }));
    run(g, 6);
    const [c] = g.crows!.crows;
    expect(c.mood).toBe('off');
    expect(c.solid).toBe(false);
    expect(c.at[1]).toBeGreaterThan(g.height);
    expect(g.crows!.busy).toBe(false);
  });

  it('lets a crow put down what he carries before the flood sends him off', () => {
    const g = go(board([crow({ y: 3, drops: [8, 9] }), chick(2, 2.3), { id: 'ledge', shape: { kind: 'box', w: 1, h: 0.2 }, x: 2, y: 1.9, fixed: true }, { id: 'shelf', shape: { kind: 'box', w: 1.5, h: 0.2 }, x: 8, y: 8, fixed: true }], { flood: { to: 4, speed: 1, after: 1 } }));
    run(g, 8);
    expect(g.crows!.count.letGos).toBe(1);
    expect(g.pieces[1].body.getPosition().y).toBeGreaterThan(8);
    expect(g.crows!.crows[0].mood).toBe('off');
  });

  it('lets a crow fetch half a plank and a small block of ice, but no lit rocket', () => {
    const post = (x: number): PieceDef => ({ id: `post${x}`, shape: { kind: 'box', w: 0.2, h: 0.6 }, x, y: 0.3, fixed: true });
    const g = go(board([crow(), post(2.4), post(3.6), { id: 'plank', shape: { kind: 'box', w: 1.4, h: 0.15 }, x: 3, y: 0.675, density: 0.3, snaps: 3 }, hen(3, 5)]));
    const taken = new Set<string>();
    run(g, 12, () => g.pieces.forEach((p) => g.crows!.carries(p.body) && taken.add(p.def.id)));
    expect(g.pieces.length).toBe(7);
    expect([...taken].some((id) => id.startsWith('plank~'))).toBe(true);

    const ice = go(board([crow(), { id: 'ice', shape: { kind: 'box', w: 0.5, h: 0.5 }, x: 3, y: 0.25, melts: 1.5, density: 0.5 }]));
    let carried = false;
    run(ice, 20, () => (carried ||= ice.crows!.carries(ice.pieces[1].body)));
    expect(carried).toBe(true);
    expect(ice.crows!.crows[0].mood).toBe('sits');
    expect(ice.isMoving()).toBe(false);

    const rocket: PieceDef = { id: 'rocket', shape: { kind: 'box', w: 0.3, h: 0.7 }, x: 3, y: 0.35, density: 0.4, rocket: { push: 11, lasts: 2 } };
    const lit = go(board([crow(), rocket]));
    lit.rockets!.light(lit.pieces[1].body);
    run(lit, 1.4, () => expect(lit.crows!.crows[0].prey).toBe(null));
  });

  it('lets go of ink that vanishes in his claws', () => {
    const g = board([crow({ drops: [9, 12] })], { inks: ['vanish'] });
    g.drawShape([[1, 0.3], [1.4, 0.3]]);
    let carried = false;
    run(g, 8, () => (carried ||= g.crows!.crows[0].mood === 'carries'));
    expect(carried).toBe(true);
    expect(g.crows!.crows[0].mood).toBe('sits');
    expect(g.drawn[0].gone).toBe(true);
  });

  it('butts four times as far on the moon', () => {
    const far = (moon: boolean) => {
      const g = go(board([goat({ x: 1, butts: 4 }), hen(2.35, 0.45, { friction: 0 })], { moon }));
      let x = 0;
      let landed = false;
      run(g, 5, () => {
        const p = g.pieces[1].body.getPosition();
        if (g.goats!.count.butts && !landed && p.y > 0.6) x = p.x;
        else if (x) landed = true;
      });
      return x - 2.35;
    };
    expect(far(true) / far(false)).toBeGreaterThan(3);
  });
});

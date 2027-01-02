import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { aboutParts } from '../src/components/partNotes';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { isHen } from '../src/game/followers';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { isRival } from '../src/game/rival';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { isOnFeet } from '../src/game/walkers';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { stopwatch } from './stopwatch';

const rooster = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'rooster', shape: { kind: 'ball', r: 0.45 }, x, y, rival: { speed: 1, to: 'corn' }, ...more });
const corn = (x: number, y = 0.4): PieceDef => ({ id: 'corn', shape: { kind: 'star', r: 0.4 }, x, y });
const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });

/** Out of everybody's way. */
const AWAY: Vec[] = [[0.3, 13.5]];

function play(pieces: PieceDef[], seconds = 10, shape: Vec[] = AWAY, extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(shape)).toBe(true);
  return run(g, seconds);
}
const x = (g: Game, id = 'rooster') => g.body(id)!.getPosition().x;
const y = (g: Game, id = 'rooster') => g.body(id)!.getPosition().y;

describe('a rival rooster', () => {
  it('waits for the first shape, then walks to what he is after, and that is the level lost', () => {
    const g = board([rooster(1), corn(7)]);
    run(g, 2);
    expect(x(g)).toBe(1);
    g.drawShape(AWAY);
    run(g, 2);
    // A metre a second, once he is off.
    expect(x(g)).toBeGreaterThan(2.7);
    expect(x(g)).toBeLessThan(3.1);
    expect(g.status).toBe('running');
    run(g, 4);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The rooster got there first.');
    // And there he stays.
    const at = x(g);
    run(g, 2);
    expect(x(g)).toBeCloseTo(at, 1);
  });

  it('loses nothing for anybody who is no rooster: a hen that rolls into the same corn is nobody\u2019s loss', () => {
    const pieces = (who: PieceDef) => [box('slide', 2, 1, 4, 0.3, { angle: -8 }), who, corn(8)];
    const rolled = board(pieces(hen(1, 1.75, { id: 'rooster' })));
    rolled.drawShape(AWAY);
    let touched = false;
    run(rolled, 8, () => (touched ||= rolled.check({ type: 'touch', a: 'rooster', b: 'corn' })));
    expect(touched).toBe(true);
    expect(rolled.status).toBe('running');
    expect(rolled.rivals).toBeNull();
    expect(play(pieces(rooster(1, 1.75)), 8).status).toBe('lost');
  });

  it('goes the other way when it is on the other side, and walks off an edge on the way', () => {
    const g = play([box('ledge', 8, 2, 4, 0.3), rooster(9, 2.6), corn(1.5)], 9);
    expect(g.status).toBe('lost');
    expect(y(g)).toBeLessThan(0.6);
  });

  it('pushes over a line that only stands there, and is held for good by one that he stands on himself', () => {
    const stick = play([rooster(1), corn(8)], 9, [[4, 0.2], [4, 2]]);
    expect(stick.status).toBe('lost');
    const ell = play([rooster(1), corn(8)], 14, [[4, 2], [4, 0.2], [3, 0.2]]);
    expect(ell.status).toBe('running');
    expect(x(ell)).toBeLessThan(4);
    expect(x(ell)).toBeGreaterThan(3);
    // He leans on it and the board comes to rest: nothing is going to happen any more.
    expect(ell.isMoving()).toBe(false);
    expect(ell.settledFor).toBeGreaterThan(3);
  });

  it('walks over a line that lies flat and up a ramp, and no higher than a step of a hand\u2019s width', () => {
    expect(play([rooster(1), corn(8)], 9, [[3, 0.2], [5, 0.2]]).status).toBe('lost');
    const low = play([rooster(1), corn(8), box('curb', 4, 0.08, 0.4, 0.16)], 9);
    expect(low.status).toBe('lost');
    const high = play([rooster(1), corn(8), box('curb', 4, 0.15, 0.4, 0.3)], 9);
    expect(high.status).toBe('running');
    expect(x(high)).toBeLessThan(3.8);
    expect(high.isMoving()).toBe(false);
    // Up a ramp to a ledge that the corn is on.
    const ramp = play([rooster(1), box('ledge', 8, 0.7, 4, 1.4), corn(8, 1.8)], 12, [[3.4, 0.2], [6.1, 1.6]]);
    expect(ramp.status).toBe('lost');
    const none = play([rooster(1), box('ledge', 8, 0.7, 4, 1.4), corn(8, 1.8)], 12);
    expect(none.status).toBe('running');
    expect(none.isMoving()).toBe(false);
  });

  it('walks on when what was in his way is gone', () => {
    const g = board([rooster(1), corn(8)], { erasers: 1 });
    g.drawShape([[4, 2], [4, 0.2], [3, 0.2]]);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
    expect(g.rubOut(g.shapes[0])).toBe(true);
    run(g, 6);
    expect(g.status).toBe('lost');
  });

  it('stops right below what he can\u2019t reach, and the board settles', () => {
    const g = play([rooster(1), box('shelf', 6, 3, 2, 0.3), corn(6, 3.6)], 9);
    expect(g.status).toBe('running');
    expect(x(g)).toBeCloseTo(6, 0);
    expect(g.isMoving()).toBe(false);
  });

  it('stands still with nowhere to go, or once it is gone', () => {
    const lost = play([rooster(1, 0.45, { rival: { speed: 1, to: 'nothing' } }), corn(7)], 4);
    expect(x(lost)).toBeCloseTo(1, 1);
    expect(lost.isMoving()).toBe(false);
  });

  it('is heavy enough for a button, and pushes a hen along', () => {
    const door = box('door', 9, 1, 0.3, 2, { gate: { to: [9, 3.2] } });
    const button = box('button', 5, 0.1, 1.2, 0.2, { button: { opens: 'door', load: 2 } });
    const g = board([box('ramp', 3.9, 0.1, 1, 0.2, { shape: { kind: 'poly', points: [[-0.5, -0.1], [0.5, -0.1], [0.5, 0.1]] } }), button, door, rooster(1), corn(8)]);
    g.drawShape(AWAY);
    let pressed = false;
    run(g, 6, () => (pressed ||= g.body('door')!.getPosition().y > 2));
    expect(pressed).toBe(true);
    const pushed = play([rooster(1), hen(3), corn(9.3, 5)], 5);
    expect(x(pushed, 'hen')).toBeGreaterThan(5.5);
    expect(pushed.status).toBe('running');
  });

  it('has his own two feet on a conveyor belt and on ice', () => {
    const belt = (speed: number) => box('belt', 5, 0.25, 10, 0.5, { belt: speed });
    const after = (speed: number) => x(play([belt(speed), rooster(2, 0.95), corn(9.5, 6)], 2));
    expect(after(1)).toBeGreaterThan(5.3);
    expect(after(-1)).toBeCloseTo(2, 0);
    expect(after(-2)).toBeLessThan(1);
    const ice = play([box('rink', 5, 0.15, 10, 0.3, { coat: 'ice' }), rooster(2, 0.75), corn(9.5, 6)], 3);
    expect(x(ice)).toBeLessThan(3.6);
  });
});

describe('no hen', () => {
  it('is told apart by everybody who counts hens', () => {
    const def = rooster(1);
    expect(isRival(def)).toBe(true);
    expect(isHen(def)).toBe(false);
    expect(isOnFeet(def)).toBe(true);
    expect(isRival(hen(1))).toBe(false);
  });

  it('no chick follows him, and no whistle calls him', () => {
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 1, y: 0.35, skin: 'chick', density: 0.6, follows: 1.2 };
    const g = play([chick, rooster(3), corn(9)], 3, AWAY, { whistles: 3 });
    expect(x(g, 'chick')).toBeCloseTo(1, 1);
    const before = x(g);
    expect(g.whistle([x(g), y(g)])).toBe(false);
    expect(x(g)).toBe(before);
  });

  it('does not win a level that wants a bird in the basket, though it is the basket he is after', () => {
    const basket: PieceDef = { id: 'basket', shape: { kind: 'cup', w: 1.6, h: 1, t: 0.15 }, x: 7, y: 0.5, fixed: true };
    const g = board([rooster(7, 2, { rival: { speed: 1, to: 'basket' } }), basket], { zones: [{ id: 'in', x: 6.3, y: 0.15, w: 1.4, h: 0.9 }], win: [{ type: 'inZone', a: 'rooster', zone: 'in' }], hold: 0.2 });
    g.drawShape(AWAY);
    run(g, 3);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The rooster got there first.');
  });

  it('fire does not end the attempt for him, as it does for a hen', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.6, h: 0.4 }, x: 4, y: 0.2, fixed: true, fire: true };
    const g = play([rooster(1), fire, corn(9, 6)], 6);
    expect(g.status).toBe('running');
    const henToo = play([hen(3.2), fire, rooster(1), corn(9, 6)], 6);
    expect(henToo.status).toBe('lost');
    expect(henToo.lostMessage).not.toBe('The rooster got there first.');
  });
});

describe('a fox and a rooster', () => {
  const fox = (at: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: at, y: 0.462, fixed: true, faces: 'left', ...more });

  it('the fox runs off with him for good, which is nobody\u2019s loss, and the hen walks through', () => {
    const g = board([rooster(1), fox(5), hen(0.5, 3, { id: 'hen' }), box('slide', 1.5, 2.2, 3, 0.3, { angle: -4 }), corn(9)], { win: [{ type: 'touch', a: 'hen', b: 'corn' }], hold: 0.2 });
    g.drawShape(AWAY);
    let took = 0;
    run(g, 5, () => (took ||= g.rivals!.roosters[0].taken ? g.time : 0));
    expect(took).toBeGreaterThan(2);
    expect(g.rivals!.count.rivalSnatched).toBe(1);
    expect(g.body('rooster')!.isActive()).toBe(false);
    expect(g.body('fox')!.isActive()).toBe(false);
    expect(g.yard!.foxes[0].scare?.fled).toBe(true);
    run(g, 12);
    expect(g.status).toBe('won');
  });

  it('a sleeping fox lets him by', () => {
    const g = play([rooster(1), fox(5, { y: 3, x: 5 }), box('perch', 5, 2.4, 2, 0.3), corn(9)], 10);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The rooster got there first.');
  });

  it('comes to rest once both are gone', () => {
    const g = play([rooster(1), fox(5), corn(9)], 10);
    expect(g.status).toBe('running');
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(2);
  });
});

describe('meetings', () => {
  it('a rooster in a pond sinks, and walks along the bottom to what he is after', () => {
    const pond = board([rooster(2, 2.45), corn(8), box('bank', 2, 1, 3, 2)], { water: [{ x: 3.5, y: 0, w: 6.5, h: 1.8 }] });
    pond.drawShape(AWAY);
    run(pond, 4);
    expect(y(pond)).toBeLessThan(1);
    expect(pond.status).toBe('running');
    run(pond, 10);
    expect(pond.status).toBe('lost');
  });

  it('a wall of vanishing ink holds him up only for as long as it lasts', () => {
    const g = board([rooster(1), corn(8)], { ink: 'vanish' });
    g.drawShape([[4, 2], [4, 0.2], [3, 0.2]]);
    run(g, 3.5);
    expect(x(g)).toBeLessThan(4);
    const held = x(g);
    run(g, 0.4);
    expect(x(g)).toBeCloseTo(held, 1);
    run(g, 6);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The rooster got there first.');
  });

  it('two roosters who meet head on hold each other up, and the board settles', () => {
    const g = play([rooster(2, 0.45, { rival: { speed: 1, to: 'right' } }), rooster(7, 0.45, { id: 'cock', rival: { speed: 1, to: 'left' } }), corn(9.5, 0.4), { ...corn(0.5), id: 'left' }, { ...corn(9.5, 3), id: 'right' }], 12);
    expect(g.status).toBe('running');
    expect(g.isMoving()).toBe(false);
  });
});

describe('undo and replay', () => {
  const level = bare([rooster(1), corn(9, 1.8), box('ledge', 7, 0.7, 6, 1.4)], { win: [{ type: 'touch', a: 'drawn', b: 'corn' }], hold: 0 });
  const trace = (g: Game) => g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getLinearVelocity().x]).concat([[g.rivals!.roosters[0].walked, g.rivals!.roosters[0].dir, g.rivals!.count.rivalStruts]]);

  it('has him just where he was', () => {
    const g = new Attempt(level);
    g.drawShape([[2.6, 0.2], [2.6, 1.4]]);
    run(g, 2);
    const then = trace(g);
    g.drawShape([[6, 5], [6.5, 5.5]]);
    run(g, 2);
    const back = new Rewinder().undo(g)!;
    expect(trace(back)).toEqual(then);
  });

  it('plays a loss and a win again to the same end', () => {
    const lost = new Attempt(bare([rooster(1), corn(7)]));
    lost.drawShape(AWAY);
    run(lost, 8);
    expect(lost.status).toBe('lost');
    const won = new Attempt(level);
    won.drawShape([[2.6, 1.8], [2.6, 0.2], [1.8, 0.2]]);
    run(won, 1);
    won.drawShape([[8.6, 3], [9.2, 3]]);
    run(won, 3);
    expect(won.status).toBe('won');
    const again = new Playback(won);
    for (let i = 0; i < 12 * 60 && again.status !== 'won'; i++) again.step();
    expect(again.time).toBe(won.time);
  });

  it('comes through a jumble the same twice', () => {
    for (const seed of [9, 25, 32, 34]) expect(tumble(seed, 5), `seed ${seed}`).toBe(tumble(seed, 5));
  });
});

describe('the editor', () => {
  it('keeps him through a share link, and makes no sense of one who is after nothing', () => {
    const level = bare([rooster(1, 0.45, { rival: { speed: 1.4, to: 'corn' } }), corn(7)], { win: [{ type: 'touch', a: 'corn', b: 'floor' }] });
    const back = decodeLevel(encodeLevel(cleanLevel(level)!));
    if (!back.ok) throw new Error('unreadable');
    expect(back.level.pieces.find((p) => p.rival)?.rival).toEqual({ speed: 1.4, to: back.level.pieces.find((p) => p.shape.kind === 'star')!.id });
    expect(cleanLevel({ ...level, pieces: [rooster(1, 0.45, { rival: { speed: 1, to: 'nobody' } }), corn(7)] })).toBeNull();
  });
});

describe('what is said and heard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a screen reader is told which way he goes and what for', () => {
    const g = board([rooster(8), corn(2)]);
    expect(aboutParts(g).filter(Boolean).join(' ')).toMatch(/A rival rooster walks to the left, towards the corn\. If he gets there, the level is lost\./);
  });

  it('two clucks as he sets off, a crow when he gets there, and a squawk for the fox', () => {
    const heard: string[] = [];
    for (const name of ['strut', 'gloat', 'squawk'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([rooster(1), corn(5)]);
    const sounds = gameSounds(g);
    g.drawShape(AWAY);
    run(g, 6, sounds);
    expect(heard).toEqual(['strut', 'gloat']);
    heard.length = 0;
    const eaten = board([rooster(1), { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 4, y: 0.462, fixed: true, faces: 'left' }, corn(9)]);
    const more = gameSounds(eaten);
    eaten.drawShape(AWAY);
    run(eaten, 6, more);
    expect(heard).toEqual(['strut', 'squawk']);
  });
});

describe('the chapter', () => {
  const mine = LEVELS.filter((l) => l.chapter === 'rival');

  it('has a rooster in every level, and never more than the editor allows', () => {
    expect(mine).toHaveLength(6);
    for (const l of mine) {
      const n = l.pieces.filter((p) => p.rival).length;
      expect(n, l.id).toBeGreaterThan(0);
      expect(n, l.id).toBeLessThanOrEqual(2);
    }
  });
});

describe('what it costs', () => {
  it('a step with two roosters at a wall is far under a millisecond', () => {
    const g = play([rooster(2), rooster(8, 0.45, { id: 'cock' }), corn(5)], 1, [[5, 0.2], [5, 2.5], [4.2, 0.2], [5.8, 0.2]]);
    const watch = stopwatch();
    for (let k = 0; k < 5; k++) watch.time(() => run(g, 5));
    expect(watch.best / 300).toBeLessThan(0.25);
  });

  it('a board with one who waits asks for no more repaints', () => {
    const g = play([rooster(1), box('curb', 4, 0.15, 0.4, 0.3), corn(8)], 9);
    expect(g.rivals!.stirring).toBe(false);
    expect(g.rivals!.busy).toBe(false);
    const notch = g.rivals!.notch;
    run(g, 2);
    expect(g.rivals!.notch).toBe(notch);
  });
});

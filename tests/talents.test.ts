import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { introOfParts } from '../src/components/partNotes';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { AIR, CLING, TALENTS, TIMES } from '../src/game/talents';
import type { LevelDef, PieceDef, Talent, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const hen = (talent: Talent | undefined, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...(talent && { talent }), ...more });
const slab = (id: string, x: number, y: number, w: number, h = 0.3, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
const DOT: Vec[] = [[9.6, 0.13]];
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity();
const holds = (g: Game, id = 'hen') => g.talents!.clingsTo(g.body(id)!);

function start(pieces: PieceDef[], level?: Partial<LevelDef>, line: Vec[] = DOT): Game {
  const g = board(pieces, level);
  expect(g.drawShape(line)).toBe(true);
  return g;
}
/** Run until this is so, and say how long it took (s). */
function until(g: Game, so: () => boolean, most = 20): number {
  let steps = 0;
  while (!so() && steps < most * 60) {
    g.step();
    steps++;
  }
  expect(so()).toBe(true);
  return steps / 60;
}

describe('a talent', () => {
  it('is only there on levels where a hen has one', () => {
    expect(board([hen(undefined, 5, 5)]).talents).toBeNull();
    expect(board([hen('sticky', 5, 5)]).talents!.stickies).toHaveLength(1);
  });

  it('makes her heavier or lighter, and no bigger', () => {
    const mass = (talent?: Talent) => board([hen(talent, 5, 5)]).body('hen')!.getMass();
    expect(mass('heavy') / mass()).toBeCloseTo(TIMES.heavy);
    expect(mass('feather') / mass()).toBeCloseTo(TIMES.feather);
    expect(mass('sticky')).toBe(mass());
    expect(TIMES).toMatchObject({ heavy: 5, feather: 0.1 });
  });

  it('leaves her a hen wherever one is meant', () => {
    for (const talent of TALENTS) {
      // In a basket, at the corn, and for the fox.
      const basket = run(start([hen(talent, 5, 3), make('basket', { id: 'cup', x: 5, y: 0.85 })], { win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }], hold: 1 }), 5);
      expect(basket.status, talent).toBe('won');
      const corn = run(start([hen(talent, 5, 3), make('corn', { id: 'corn', x: 5, y: 1.2 })], { win: [{ type: 'touch', a: 'hen', b: 'corn' }], hold: 0 }), 3);
      expect(corn.status, talent).toBe('won');
      expect(run(start([hen(talent, 5, 3), make('fox', { id: 'fox', x: 5, y: 0.53 })]), 3).status, talent).toBe('lost');
      // A chick goes after her.
      const chick = start([hen(talent, 5, 0.45), make('chick', { id: 'chick', x: 2, y: 0.35, follows: 1.5 })]);
      run(chick, 2);
      expect(at(chick, 'chick').x, talent).toBeGreaterThan(3.2);
      // She hops, and listens to the whistle.
      const hop = run(start([hen(talent, 5, 0.45)], { hops: 1 }), 0.5);
      expect(hop.hop([5, 0.45]), talent).toBe(true);
      let top = 0;
      run(hop, 1, () => (top = Math.max(top, at(hop).y)));
      expect(top, talent).toBeGreaterThan(1);
      const whistle = run(start([hen(talent, 5, 9)], { whistles: 1 }), 0.3);
      expect(whistle.whistle([at(whistle).x, at(whistle).y]), talent).toBe(true);
      const { y } = at(whistle);
      run(whistle, 1);
      expect(at(whistle).y, talent).toBeCloseTo(y, 1);
    }
  });
});

describe('the heavy hen', () => {
  const thin = (h: PieceDef, frail: PieceDef) => run(start([h, frail]), 2);

  it('goes through what is thin, and it takes nothing off her speed', () => {
    for (const frail of [slab('it', 5, 5, 4, 0.2, { snaps: 60, skin: 'plank' }), slab('it', 5, 5, 4, 0.2, { breaks: 60, skin: 'glass' }), make('iceblock', { id: 'it', x: 5, y: 5, fixed: true })]) {
      const g = start([hen('heavy', 5, 5.98), frail]);
      until(g, () => at(g).y < 3);
      const fell = 5.98 - at(g).y;
      expect(-speed(g).y).toBeGreaterThan(0.97 * Math.sqrt(20 * fell) - 0.1);
      // Anybody else stays on top.
      for (const other of [undefined, 'feather', 'sticky'] as const) expect(at(thin(hen(other, 5, 5.98), frail)).y, `${other}`).toBeGreaterThan(5);
    }
  });

  it('breaks a line from the thin pen, and no other', () => {
    const over = (pen: 'thin' | 'normal', talent?: Talent) => {
      const g = board([slab('a', 2, 5, 2), slab('b', 8, 5, 2), hen(talent, 5, 5.9)], { pens: ['normal', 'thin'] });
      g.penPick = pen;
      expect(g.drawShape([[2.2, 5.3], [7.8, 5.3]])).toBe(true);
      return at(run(g, 3)).y;
    };
    expect(over('thin', 'heavy')).toBeLessThan(1);
    expect(over('normal', 'heavy')).toBeGreaterThan(4);
    expect(over('thin')).toBeGreaterThan(4);
    expect(over('thin', 'feather')).toBeGreaterThan(4);
  });

  it('breaks nothing else just by standing on it', () => {
    const g = run(start([hen('heavy', 5, 1.7), make('crate', { id: 'crate', x: 5, y: 0.6 })]), 3);
    expect(g.crates!.isBroken(g.body('crate')!)).toBe(false);
    expect(at(g).y).toBeGreaterThan(1.5);
  });

  it('goes through them near an end, too, where a half might have held her', () => {
    for (const x of [3.3, 6.7]) {
      const plank = run(start([hen('heavy', x, 6), slab('it', 5, 5, 4, 0.2, { snaps: 60, skin: 'plank' })]), 4);
      expect(at(plank).y, `${x}`).toBeLessThan(1);
    }
    const g = board([slab('a', 2, 5, 2), slab('b', 8, 5, 2), hen('heavy', 3.6, 5.9)], { pens: ['thin'] });
    expect(g.drawShape([[2.2, 5.3], [7.8, 5.3]])).toBe(true);
    expect(at(run(g, 4)).y).toBeLessThan(1);
  });

  it('presses what takes more than a hen, and tips a seesaw with one on the other end', () => {
    const pressed = (talent?: Talent) => {
      const g = run(start([hen(talent, 5, 1.2), make('button', { id: 'button', x: 5, y: 0.25, button: { opens: 'gate', load: 12 } }), make('gate', { id: 'gate', x: 8, y: 1, gate: { to: [8, 4] } })]), 4);
      return at(g, 'gate').y > 3.5;
    };
    expect([pressed('heavy'), pressed(), pressed('feather'), pressed('sticky')]).toEqual([true, false, false, false]);
    const tipped = run(start([hen(undefined, 3.2, 3), hen('heavy', 6.2, 3, { id: 'her' }), make('seesaw', { id: 'seesaw', x: 5, y: 2, pivot: [5, 2] })]), 2);
    expect(tipped.body('seesaw')!.getAngle()).toBeLessThan(-0.2);
  });

  it('sinks like a stone', () => {
    const down = (talent?: Talent) => {
      const g = start([hen(talent, 5, 6)], { water: [{ x: 0, y: 0, w: 10, h: 6 }] });
      return until(g, () => at(g).y < 0.6);
    };
    expect(down('heavy')).toBeLessThan(0.5 * down());
  });
});

describe('the hen as light as a feather', () => {
  const fan = slab('fan', 0.45, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 1 } });

  it('goes with a wind that others hardly feel', () => {
    const blown = (talent?: Talent) => at(run(start([hen(talent, 2, 0.45), fan]), 1)).x - 2;
    expect(blown('feather')).toBeGreaterThan(2);
    expect(blown()).toBeLessThan(1);
    expect(blown('heavy')).toBeLessThan(0.3);
  });

  it('falls as fast as anybody in still air', () => {
    const fall = (talent?: Talent) => at(run(start([hen(talent, 5, 12)]), 1)).y;
    expect(fall('feather')).toBeCloseTo(fall(), 5);
  });

  it('hangs still over a fan that blows up, however hard', () => {
    for (const push of [3, 40]) {
      const g = run(start([hen('feather', 5, 3), { ...fan, x: 5, y: 0.35, angle: 90, wind: { reach: 9, push } }]), 14);
      expect(at(g).y).toBeGreaterThan(6);
      expect(speed(g).length()).toBeLessThan(0.05);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('floats high, where others sink', () => {
    const level = { water: [{ x: 0, y: 0, w: 10, h: 4 }] };
    expect(at(run(start([hen('feather', 5, 6)], level), 6)).y).toBeGreaterThan(4);
    expect(at(run(start([hen(undefined, 5, 6)], level), 9)).y).toBeLessThan(0.6);
  });

  it('breaks nothing, from any height', () => {
    for (const frail of [slab('it', 5, 1, 4, 0.2, { breaks: 2, skin: 'glass' }), slab('it', 5, 1, 4, 0.2, { snaps: 1, skin: 'plank' }), make('crate', { id: 'it', x: 5, y: 0.6, breaks: 2 })]) {
      const broke = (talent?: Talent) => {
        const g = run(start([hen(talent, 5, 13), frail]), 3);
        return g.crates!.isBroken(g.body('it')!);
      };
      expect([broke('feather'), broke()]).toEqual([false, true]);
    }
  });
});

describe('the sticky hen', () => {
  const wall = slab('wall', 2, 7, 0.4, 10);

  it('clings to the first thing she touches for two seconds: a ceiling, a wall', () => {
    for (const [x, y] of [[5, 9.4], [2.65, 8]]) {
      const g = start([hen('sticky', x, y), slab('bar', 5, 10, 2), wall]);
      expect(until(g, () => !holds(g) && g.talents!.count.bootPops > 0)).toBeCloseTo(CLING, 1);
      expect(Math.hypot(at(g).x - x, at(g).y - y)).toBeLessThan(0.08);
      run(g, 1);
      expect(at(g).y).toBeLessThan(y - 3);
    }
  });

  it('stops dead where she hits a wall, and drops straight down it', () => {
    const g = start([hen('sticky', 7, 9), wall]);
    g.body('hen')!.setLinearVelocity({ x: -9, y: 0 });
    until(g, () => holds(g) === g.body('wall'));
    const { x, y } = at(g);
    run(g, CLING - 0.1);
    expect([at(g).x, at(g).y]).toEqual([expect.closeTo(x, 1), expect.closeTo(y, 1)]);
  });

  it('can do so again after a moment in the air, and not before', () => {
    // From one bar onto a shelf not far below it, and onto one that is.
    const again = (drop: number) => {
      const g = start([hen('sticky', 5, 9.4), slab('bar', 5, 10, 2), slab('shelf', 5, 9.4 - 0.45 - drop - 0.15, 2, 0.3, { angle: 20 })]);
      until(g, () => g.talents!.count.bootPops === 1);
      run(g, 0.8);
      return holds(g) === g.body('shelf');
    };
    expect([again(0.2), again(1.5)]).toEqual([false, true]);
    expect(AIR).toBe(0.3);
  });

  it('goes where that goes: a gate, a line, a mill', () => {
    const gate = start([hen('sticky', 5, 7.4), slab('gate', 5, 8, 2, 0.3, { gate: { to: [8, 8] } }), make('button', { id: 'button', x: 1, y: 0.25, button: { opens: 'gate', load: 1 } })], {}, [[0.6, 0.7], [1.4, 0.7], [0.6, 1], [1.4, 1]]);
    run(gate, CLING - 0.1);
    expect(at(gate).x - at(gate, 'gate').x).toBeCloseTo(0, 1);
    expect(at(gate).x).toBeGreaterThan(7);
    // A steep line that she lands on, where others would slide off: both lie on the floor.
    const line = start([hen('sticky', 5, 11.4), slab('bar', 5, 12, 1)], {}, [[3, 0.2], [5, 3], [7, 0.2]]);
    until(line, () => line.talents!.count.bootClings === 2);
    expect(holds(line)).toBe(line.drawn[0].body);
    const mill = start([hen('sticky', 5, 7.2), make('mill', { id: 'mill', x: 5, y: 5, turn: 90 })]);
    until(mill, () => holds(mill) === mill.body('mill'));
    const from = at(mill).clone();
    run(mill, 1);
    expect(Math.hypot(at(mill).x - from.x, at(mill).y - from.y)).toBeGreaterThan(1);
  });

  it('falls with what she clings to when that goes, and lets go of what is gone', () => {
    const g = board([hen('sticky', 5, 11.4), slab('bar', 5, 12, 1), slab('a', 3, 5, 1), slab('b', 7, 5, 1)], { erasers: 1 });
    expect(g.drawShape([[2.7, 5.4], [7.3, 5.4]])).toBe(true);
    until(g, () => holds(g) === g.drawn[0]?.body);
    expect(g.rubOut(g.shapes[0])).toBe(true);
    run(g, 0.1);
    expect(holds(g)).toBeNull();
    run(g, 1);
    expect(at(g).y).toBeLessThan(2);
  });

  it('gets no hold on ice', () => {
    const on = (coat?: 'ice') => {
      const g = start([hen('sticky', 5, 7), slab('slope', 5, 5, 4, 0.3, { angle: 30, ...(coat && { coat }) })]);
      run(g, 1.5);
      return holds(g) === g.body('slope');
    };
    expect([on(), on('ice')]).toEqual([true, false]);
  });

  it('weighs as much on a button as if she stood there, and on no more than that', () => {
    const open = (talent: Talent | undefined, load: number, y: number) => {
      const g = run(start([hen(talent, 5, y), slab('button', 5, 0.25, 1.4, 0.5, { button: { opens: 'gate', load } }), make('gate', { id: 'gate', x: 8, y: 1, gate: { to: [8, 4] } })]), CLING - 0.1);
      return at(g, 'gate').y > 1.2;
    };
    for (const load of [3, 3.8]) expect([open('sticky', load, 0.96), open(undefined, load, 0.96)], `${load}`).toEqual([true, true]);
    expect([open('sticky', 5, 0.96), open(undefined, 5, 0.96)]).toEqual([false, false]);
    // She weighs on it from its side, too, where nothing but the honey holds her.
    const side = run(start([hen('sticky', 6.145, 5), slab('button', 5, 5, 1.4, 0.8, { button: { opens: 'gate', load: 3 } }), make('gate', { id: 'gate', x: 8, y: 1, gate: { to: [8, 4] } })]), CLING - 0.1);
    expect(holds(side)).toBe(side.body('button'));
    expect(at(side, 'gate').y).toBeGreaterThan(1.2);
  });

  it('hops off early', () => {
    const g = run(start([hen('sticky', 5, 0.45)], { hops: 1 }), 0.5);
    expect(holds(g)).not.toBeNull();
    expect(g.hop([5, 0.45])).toBe(true);
    run(g, 0.2);
    expect(holds(g)).toBeNull();
    expect(at(g).y).toBeGreaterThan(0.8);
  });

  it('takes as long over it on a level with rope, where a step is three', () => {
    const g = start([hen('sticky', 5, 9.4), slab('bar', 5, 10, 2)], { inks: ['rope', 'normal'] });
    expect(until(g, () => g.talents!.count.bootPops > 0)).toBeCloseTo(CLING, 1);
  });

  it('stands still in her sleep for as long, and then walks on', () => {
    const g = start([hen('sticky', 3, 0.45, { walks: 0.8 })]);
    run(g, CLING - 0.1);
    expect(at(g).x).toBeCloseTo(3, 1);
    run(g, 2);
    expect(Math.abs(at(g).x - 3)).toBeGreaterThan(0.8);
  });
});

describe('hens with a talent', () => {
  const three = (): PieceDef[] => [hen('sticky', 5, 11.4), slab('bar', 5, 12, 1), hen('heavy', 2, 9, { id: 'heavy' }), slab('it', 2, 5, 3, 0.2, { snaps: 60, skin: 'plank' }), hen('feather', 8, 5, { id: 'feather' }), slab('fan', 9.5, 2, 0.7, 2, { angle: 180, wind: { reach: 9, push: 2 } })];

  it('are put back as they were by undo', () => {
    const g = new Attempt(bare(three()));
    g.drawShape(DOT);
    run(g, 1);
    const was = ['hen', 'heavy', 'feather'].map((id) => [at(g, id).x, at(g, id).y]);
    const left = g.talents!.stickies[0].hold!.left;
    g.drawShape([[4, 3], [6, 3]]);
    run(g, 1.5);
    expect(holds(g)).toBeNull();
    const back = new Rewinder().undo(g)!;
    expect(['hen', 'heavy', 'feather'].map((id) => [at(back, id).x, at(back, id).y])).toEqual(was);
    expect(back.talents!.stickies[0].hold!.left).toBe(left);
    expect(holds(back)).toBe(back.body('bar'));
  });

  it('play the same every time', () => {
    const level = LEVELS.find((l) => l.id === 'talent-show')!;
    const [a, b] = [0, 1].map(() => replay(level, SOLUTIONS['talent-show'], 16).game);
    expect([at(b, 'feather').x, at(b, 'sticky').y, b.time, b.status]).toEqual([at(a, 'feather').x, at(a, 'sticky').y, a.time, 'won']);
    expect(b.talents!.count).toEqual(a.talents!.count);
  });

  it('go on where they were when a board in free play is changed', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen('sticky', 5, 9.4), slab('bar', 5, 10, 2)] }, lines: [] });
    g.go();
    run(g, 1);
    const { left } = g.talents!.stickies[0].hold!;
    const now = g.board();
    const next = g.changed({ now, next: putIn(now, 'shelf', [1.6, 3])!.level });
    expect(holds(next)).toBe(next.body('bar'));
    expect(next.talents!.stickies[0].hold!.left).toBe(left);
    run(next, left - 0.1);
    expect(at(next).y).toBeCloseTo(9.4, 1);
    run(next, 0.5);
    expect(at(next).y).toBeLessThan(9);
    expect(next.talents!.count.bootClings).toBe(1);
  });

  it('let the board settle, and not while one clings', () => {
    const alone = start([hen('sticky', 5, 0.45)]);
    run(alone, CLING - 0.2);
    expect(alone.isMoving()).toBe(true);
    run(alone, 2);
    expect(alone.isMoving()).toBe(false);
    const g = start(three().filter((p) => p.id !== 'fan'));
    run(g, 1);
    expect(g.isMoving()).toBe(true);
    run(g, 11);
    expect(g.isMoving()).toBe(false);
    expect(g.talents!.stirring).toBe(false);
  });

  it('come through a jumble', () => {
    for (const seed of [6, 19, 32]) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });

  it('can be heard and are told of', () => {
    const g = start(three());
    const play = gameSounds(g);
    expect(() => run(g, 6, play)).not.toThrow();
    expect(g.talents!.count.heavyThuds).toBeGreaterThan(0);
    expect(g.talents!.count.bootPops).toBeGreaterThan(1);
    expect(g.talents!.describe()).toMatch(/One hen is heavy.*One hen is light.*One hen is sticky/);
    expect(introOfParts(bare(three()))).toMatch(/barbell.*feather.*honey/);
    expect(introOfParts(bare([hen(undefined, 5, 5)]))).toBeUndefined();
  });

  it('can be built, and only out of hens', () => {
    const read = (p: PieceDef) => cleanLevel(JSON.parse(JSON.stringify(bare([p]))), { draft: true })!.pieces[0].talent;
    for (const talent of TALENTS) expect(read(hen(talent, 5, 5))).toBe(talent);
    expect(read({ ...make('crate', {}), talent: 'heavy' })).toBeUndefined();
  });

  it('cost next to nothing', () => {
    const many = Array.from({ length: 9 }, (_, i) => hen(TALENTS[i % 3], 0.8 + i, 0.45, { id: `h${i}` }));
    const watch = stopwatch();
    for (let i = 0; i < 3; i++) {
      const g = run(start(many), 1);
      watch.time(() => {
        for (let k = 0; k < 2000; k++) {
          g.talents!.before(1e-6, true);
          g.talents!.after(1e-6, true);
        }
      });
    }
    // While three of them cling: a hundredth of a millisecond a step.
    expect(watch.best / 2000).toBeLessThan(0.01);
  });
});

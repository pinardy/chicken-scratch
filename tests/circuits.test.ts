import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { finish, patch, setPiece } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { CIRCUIT_LEVELS } from '../src/game/chapters/circuits';
import { SPARK, describeCircuits } from '../src/game/circuits';
import type { Game } from '../src/game/engine';
import { lightsOf } from '../src/game/lights';
import { SOLUTIONS } from '../src/game/solutions';
import { HALF } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';

const yard = (pieces: PieceDef[], more: Partial<LevelDef> = {}): Game => board(pieces, { ink: 'copper', ...more });

const block = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more,
});
const battery = (x: number, y: number, more: Partial<PieceDef> = {}) => block('battery', x, y, 1.2, 0.7, { battery: true, ...more });
const bulb = (x: number, y: number, id = 'bulb', more: Partial<PieceDef> = {}) => block(id, x, y, 0.6, 0.8, { bulb: 3, ...more });
const iron = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'iron', shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, metal: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });
const water = [{ x: 2, y: 0, w: 6, h: 2 }];

const live = (g: Game, id = 'bulb') => g.check({ type: 'powered', a: id });
const at = (g: Game, id: string): Vec => {
  const p = g.body(id)!.getPosition();
  return [p.x, p.y];
};
/** A battery and a bulb on the floor, and a wire that comes to rest on both. */
const pair = () => [battery(3, 0.35), bulb(6, 0.4)];
const WIRE: Vec[] = [[3, 1], [6, 1]];

describe('power', () => {
  it('gets to a bulb through one line of copper, and through no other ink', () => {
    for (const ink of ['copper', 'normal', 'ice', 'bouncy'] as const) {
      const g = yard(pair(), { ink: ink === 'normal' ? undefined : ink });
      expect(live(g)).toBe(false);
      g.drawShape(WIRE);
      run(g, 5);
      expect(live(g), ink).toBe(ink === 'copper');
      expect(live(g, 'battery')).toBe(true);
      if (ink === 'copper') expect(g.isMoving()).toBe(false);
    }
  });

  it('goes through several shapes and through metal, but not through birds, wood or what uses it', () => {
    const chain = [battery(1.5, 0.35), iron(4, 0.4), bulb(7, 0.4)];
    const g = yard(chain);
    g.drawShape([[1.6, 1], [4, 1.1]]);
    run(g, 2);
    expect(live(g, 'iron')).toBe(true);
    expect(live(g)).toBe(false);
    g.drawShape([[4, 1.3], [6.9, 1.2]]);
    run(g, 2);
    expect(live(g)).toBe(true);
    // The same with a post in between that the wires lie on, half a metre from one another.
    for (const [kind, more] of Object.entries({ metal: { metal: true }, wood: {}, bulb: { bulb: 2 }, hen: { shape: { kind: 'ball', r: 0.45 } } } as Record<string, Partial<PieceDef>>)) {
      const h = yard([battery(1.5, 3), { id: 'between', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 5, y: 3, fixed: true, ...more }, bulb(8.5, 3)], { pins: 1 });
      h.drawShape([[2.2, 3], [4.45, 3]]);
      h.drawShape([[5.55, 3], [8.1, 3]]);
      expect(live(h), kind).toBe(kind === 'metal');
      expect(live(h, 'between'), kind).toBe(kind === 'metal' || kind === 'bulb');
    }
  });

  it('is there at once when a line is drawn up against things, before anything moves', () => {
    for (const [gap, on] of [[SPARK - 0.02, true], [SPARK + 0.04, false]] as const) {
      const g = yard([battery(3, 6), bulb(6, 6)], { pins: 1 });
      g.drawShape([[3.6 + HALF + gap, 6], [5.7 - HALF - gap, 6]]);
      expect(live(g), `${gap}`).toBe(on);
    }
  });

  it('jumps nothing wider than a spark, and needs no line between things that are side by side', () => {
    expect(live(yard([battery(3, 0.35), bulb(3.95, 0.4)]))).toBe(true);
    expect(live(yard([battery(3, 0.35), bulb(4.1, 0.4)]))).toBe(false);
  });

  it('holds through a flicker and goes a moment after the wire has', () => {
    const g = yard(pair(), { erasers: 1 });
    g.drawShape(WIRE);
    run(g, 2);
    const count = { ...g.circuits!.count };
    expect(count).toEqual({ powerUps: 1, powerDowns: 0, shorts: 0 });
    g.rubOut(g.drawn[0]);
    run(g, 0.2);
    expect(live(g)).toBe(true);
    expect(g.isMoving()).toBe(true);
    run(g, 0.2);
    expect(live(g)).toBe(false);
    expect(g.circuits!.count.powerDowns).toBe(1);
  });

  it('lets a line begin on top of what conducts, and starts it where it comes out', () => {
    const g = yard([battery(3, 6), bulb(6, 6)], { pins: 1, inkLimit: 9 });
    expect(g.beginStroke([3, 6])).toBe(true);
    g.extendStroke([3.2, 6]);
    expect(g.endStroke()).toBe(false);
    expect(g.inkLeft).toBe(9);
    expect(g.drawShape([[3, 6], [5.6, 6]])).toBe(true);
    expect(live(g)).toBe(true);
    expect(yard([battery(3, 6)], { ink: undefined }).beginStroke([3, 6])).toBe(false);
  });
});

describe('water', () => {
  it('takes the power from the whole circuit for as long as any of it is under', () => {
    const g = yard([battery(1, 2.35), bulb(1, 3.1), block('left', 1, 1, 2, 2)], { erasers: 1, water });
    expect(live(g)).toBe(true);
    // One end on the battery, the other in the pond.
    g.drawShape([[1.7, 2.5], [2.6, 2.4], [4, 0.6]]);
    run(g, 3);
    expect(live(g)).toBe(false);
    expect(g.circuits!.shorted.length).toBeGreaterThan(0);
    expect(g.circuits!.count.shorts).toBe(1);
    g.rubOut(g.drawn[0]);
    run(g, 0.5);
    expect(live(g)).toBe(true);
  });

  it('gets at a battery on the bottom and at bulbs in a flood, but not at machines', () => {
    expect(live(yard([battery(5, 0.4), bulb(5, 1.2)], { water }))).toBe(false);
    const fan = block('fan', 5, 1.5, 0.5, 1, { wind: { reach: 3, push: 1 }, wired: true });
    const g = yard([battery(5, 2.4), fan], { water });
    expect(live(g, 'fan')).toBe(true);
  });
});

describe('scissors', () => {
  it('cut a wire so that no spark can jump the gap, and leave the battery its half', () => {
    const shelves = [block('left', 2.2, 2, 4.4, 4), block('right', 7.8, 2, 4.4, 4)];
    const snips = block('snips', 5, 4, 1.8, 0.8, { angle: 90, snips: { every: 1 } });
    const g = yard([...shelves, snips, battery(1.4, 4.35), bulb(0.45, 4.4, 'near'), bulb(9, 4.4)]);
    g.drawShape([[2.1, 4.1], [8.6, 4.1]]);
    run(g, 0.9);
    expect([live(g, 'near'), live(g)]).toEqual([true, true]);
    run(g, 2);
    expect(g.drawn).toHaveLength(2);
    expect([live(g, 'near'), live(g)]).toEqual([true, false]);
  });
});

describe('what needs power', () => {
  it('a bulb shines like a lantern, but only when it is on', () => {
    const h = yard([...pair(), { ...hen(6, 3), fixed: true }]);
    expect(lightsOf(h)).toHaveLength(0);
    expect(h.check({ type: 'lit', a: 'hen' })).toBe(false);
    h.drawShape(WIRE);
    run(h, 2);
    expect(lightsOf(h)).toHaveLength(1);
    expect(h.check({ type: 'lit', a: 'hen' })).toBe(true);
  });

  it('a fan', () => {
    const g = yard([battery(3, 0.35), block('fan', 6, 0.5, 0.5, 1, { angle: 90, wind: { reach: 5, push: 16 }, wired: true }), { ...hen(6, 1.3) }]);
    run(g, 0);
    expect(g.yard!.winds[0].free.every((d) => d === 0)).toBe(true);
    g.drawShape([[3, 1], [3.5, 1], [5.4, 0.2]]);
    run(g, 3);
    expect(live(g, 'fan')).toBe(true);
    expect(at(g, 'hen')[1]).toBeGreaterThan(2);
  });

  it('a magnet', () => {
    const g = yard([battery(3, 8), block('magnet', 6, 8, 1, 1, { magnet: { reach: 6, pull: 30 }, wired: true }), iron(6, 5)], { pins: 1 });
    g.drawShape([[1, 1]]);
    g.start();
    run(g, 2);
    expect(at(g, 'iron')[1]).toBeCloseTo(0.4, 1);
    const h = yard([battery(3, 8), block('magnet', 6, 8, 1, 1, { magnet: { reach: 6, pull: 30 }, wired: true }), iron(6, 5)], { pins: 2 });
    h.drawShape([[3.7, 8], [5.4, 8]]);
    h.tapPin([4.1, 8]);
    h.tapPin([5, 8]);
    h.start();
    run(h, 2);
    expect(at(h, 'iron')[1]).toBeGreaterThan(7);
  });

  it('a mill, which stands still without it and may rest', () => {
    const mill: PieceDef = { id: 'mill', shape: { kind: 'mill', r: 1.2, sails: 4 }, x: 6, y: 5, turn: 90, wired: true };
    const g = yard([battery(2, 5), mill], { erasers: 1 });
    g.drawShape([[1, 1]]);
    run(g, 2);
    expect(g.body('mill')!.getAngle()).toBeCloseTo(0, 2);
    expect(g.restless).toBe(false);
    expect(g.isMoving()).toBe(false);
    // Side by side with a battery it turns, and doesn't stop when that sail has moved on.
    const h = yard([battery(6, 3.4), mill]);
    h.drawShape([[1, 1]]);
    run(h, 3);
    expect(h.body('mill')!.getAngle()).toBeCloseTo((3 * Math.PI) / 2, 1);
    expect(h.restless).toBe(true);
  });

  it('a belt, which winds down again', () => {
    const g = yard([battery(2, 1), block('belt', 6, 1, 4, 0.6, { belt: 1.5, wired: true }), iron(5, 1.7)], { erasers: 1 });
    expect(g.belts!.belts[0].speed).toBe(0);
    g.drawShape([[2, 1.6], [4.6, 1.6]]);
    run(g, 1);
    expect(g.belts!.belts[0].speed).toBe(1.5);
    g.rubOut(g.drawn[0]);
    run(g, 2);
    expect(g.belts!.belts[0].speed).toBe(0);
  });

  it('a gate, which stays open by the place it stood in, and works by its button too', () => {
    const gate = block('gate', 6, 1, 0.4, 2, { gate: { to: [6, 3.4] }, wired: true });
    const g = yard([battery(3, 0.35), gate], { erasers: 1 });
    g.drawShape([[3, 1], [3.5, 1], [5.65, 0.2]]);
    run(g, 5);
    expect(g.gates!.gates[0].out).toBeCloseTo(2.4, 5);
    expect(g.gates!.count).toMatchObject({ open: 1, close: 0 });
    expect(g.isMoving()).toBe(false);
    g.rubOut(g.drawn[0]);
    run(g, 4);
    expect(at(g, 'gate')[1]).toBeCloseTo(1, 5);
    const h = yard([battery(3, 0.35), gate, block('button', 8, 0.25, 1.6, 0.5, { button: { opens: 'gate', load: 0.5 } })]);
    h.drawShape([[7.5, 1], [8.5, 1]]);
    run(h, 3);
    expect(live(h, 'gate')).toBe(false);
    expect(h.gates!.gates[0].open).toBe(true);
  });
});

describe('undo', () => {
  it('comes back to the same board, with the same power', () => {
    const level = bare([...pair(), block('fan', 4.5, 1.1, 0.4, 0.4, { wind: { reach: 3, push: 1 }, wired: true })], { ink: 'copper' });
    const g = new Attempt(level);
    const state = (x: Game) => JSON.stringify([x.drawn.map((d) => d.body.getPosition()), x.circuits!.contacts, x.circuits!.count, live(x), live(x, 'fan')]);
    g.drawShape([[3, 1.4], [6, 1.6]]);
    run(g, 2);
    const before = state(g);
    g.drawShape([[8, 8], [9, 8]]);
    run(g, 1);
    expect(state(new Rewinder().undo(g)!)).toBe(before);
  });
});

describe('together with everything else', () => {
  it('needs copper on the board: with any other ink no level of the chapter is won, and without the iron ball neither', () => {
    for (const level of CIRCUIT_LEVELS) {
      const without: LevelDef = level.ink ? { ...level, ink: undefined } : { ...level, pieces: level.pieces.map((p) => ({ ...p, metal: undefined })) };
      expect(replay(level, SOLUTIONS[level.id]).game.status, level.id).toBe('won');
      expect(replay(without, SOLUTIONS[level.id]).game.status, level.id).not.toBe('won');
    }
  });

  it('works for the twin of a line in the mirror', () => {
    const g = yard([battery(1.5, 0.35), bulb(3.5, 0.4), battery(8.5, 0.35, { id: 'b2' }), bulb(6.5, 0.4, 'twin')], { mirror: true });
    g.drawShape([[1.5, 1], [3.5, 1]]);
    run(g, 1);
    expect([live(g), live(g, 'twin')]).toEqual([true, true]);
  });

  it('does not mind mud, nor a level with ropes in it', () => {
    for (const more of [{ mud: [{ x: 1, y: 0, w: 7, h: 0.75 }] }, { ink: undefined, inks: ['copper', 'rope'] }] as Array<Partial<LevelDef>>) {
      const g = yard(pair(), more);
      g.drawShape(WIRE);
      run(g, 2);
      expect(live(g)).toBe(true);
    }
  });

  it('lights what is nailed up next to nailed up metal, before and after it has all begun to move', () => {
    const g = yard([battery(3, 2), iron(4.05, 2, { fixed: true }), bulb(4.8, 2)]);
    expect(live(g)).toBe(true);
    g.drawShape([[8, 1], [9, 1]]);
    run(g, 1);
    expect(live(g)).toBe(true);
  });

  it('goes on in free play when the board is changed', () => {
    const changed = (g: FreeGame, to: (pieces: PieceDef[]) => PieceDef[]) => {
      const now = g.board();
      return g.changed({ now, next: { ...now, pieces: to(now.pieces) } });
    };
    const game = FreeGame.from({ level: { ...blank(1), pieces: pair() }, lines: [] });
    game.inkPick = 'copper';
    game.drawShape(WIRE);
    game.go();
    for (let i = 0; i < 90; i++) game.step();
    expect(live(game)).toBe(true);
    const more = changed(game, (pieces) => [...pieces, hen(8.5, 3)]);
    expect(live(more)).toBe(true);
    for (let i = 0; i < 90; i++) more.step();
    expect(live(more)).toBe(true);
    const gone = changed(more, (pieces) => pieces.filter((p) => p.id !== 'battery'));
    for (let i = 0; i < 90; i++) gone.step();
    expect(live(gone)).toBe(false);
  });

  it('counts each time something goes on or off once, for the sounds', () => {
    const g = yard(pair(), { erasers: 1 });
    g.drawShape(WIRE);
    run(g, 1);
    expect(g.circuits!.count).toEqual({ powerUps: 1, powerDowns: 0, shorts: 0 });
    g.rubOut(g.drawn[0]);
    run(g, 1);
    expect(g.circuits!.count).toEqual({ powerUps: 1, powerDowns: 1, shorts: 0 });
  });

  it('is told to those who cannot see the board', () => {
    expect(describeCircuits([battery(1, 1), bulb(2, 1), block('fan', 3, 1, 1, 1, { wired: true, wind: { reach: 3, push: 3 } })])).toMatch(/^There is a battery on the board, and a light bulb and a fan that need power\./);
    expect(describeCircuits([bulb(2, 1)])).toMatch(/no battery.*a light bulb that needs power/);
  });

  it('comes through the editor and a link, and a goal goes when nothing is left to need power', () => {
    for (const level of CIRCUIT_LEVELS) {
      const { chapter: _, intro: __, ...plain } = level;
      const back = decodeLevel(encodeLevel(plain));
      expect(back.ok && back.level.pieces.map((p) => [p.battery, p.bulb, p.wired]), level.id).toEqual(level.pieces.map((p) => [p.battery, p.bulb, p.wired]));
      expect(back.ok && back.level.win.map((c) => c.type), level.id).toEqual(level.win.map((c) => c.type));
    }
    const level: LevelDef = { ...CIRCUIT_LEVELS[0], pieces: [block('fan', 5, 1, 0.8, 1.6, { wired: true, wind: { reach: 4, push: 5 } })], win: [{ type: 'powered', a: 'fan' }] };
    expect(finish(level, { ...level, title: 'Still' }).win).toHaveLength(1);
    expect(finish(level, setPiece(level, 'fan', (p) => patch(p, { wired: undefined }))).win).toEqual([]);
  });

  it('costs next to nothing, even with a board full of it', () => {
    const pieces = [battery(1, 0.35), battery(9, 0.35, { id: 'b2' }), ...[0, 1, 2, 3, 4].map((i) => bulb(2 + i * 1.4, 5, `l${i}`)), ...[0, 1, 2, 3, 4, 5].map((i) => iron(2.2 + i, 0.4, { id: `i${i}` }))];
    let best = Infinity;
    for (let go = 0; go < 4; go++) {
      const g = yard(pieces);
      for (let i = 0; i < 7; i++) g.drawShape([[1 + i, 2 + i * 0.3], [2 + i, 2.4 + i * 0.3], [3 + i * 0.9, 2 + i * 0.3]]);
      const start = performance.now();
      run(g, 3);
      best = Math.min(best, (performance.now() - start) / 180);
    }
    expect(best).toBeLessThan(1);
  });
});

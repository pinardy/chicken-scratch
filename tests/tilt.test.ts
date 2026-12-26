import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { leanOfPhone, tipFor } from '../src/components/useDeviceTilt';
import type { Game } from '../src/game/engine';
import { describe as inWords, planOf, sayWhere, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { MOON, weightIn } from '../src/game/moon';
import { Playback } from '../src/game/playback';
import { leanOf, pointOn } from '../src/game/render/tilt';
import { Tilt, sideAfter, upright } from '../src/game/tilt';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, TIP_GAP, lastInput } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { tip } from './shapes';
import { SOLUTIONS } from './solutions';

const DEG = Math.PI / 180;
const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 10, h: 0.4 }, x: 5, y: 3, fixed: true };
const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 3.66, skin: 'hen' };
const DOT: Vec[] = [[1, 12]];
const x = (g: Game, id = 'hen') => g.pieces.find((p) => p.def.id === id)!.body.getPosition().x;
const y = (g: Game, id = 'hen') => g.pieces.find((p) => p.def.id === id)!.body.getPosition().y;
const pull = (g: Game): Vec => [g.world.getGravity().x, g.world.getGravity().y];

describe('tipping the board', () => {
  it('turns gravity, bit by bit, and back again', () => {
    const g = board([shelf, hen], { tilt: 20 });
    g.drawShape(DOT);
    run(g, 0.5);
    expect(pull(g)).toEqual([0, -10]);
    g.tip(20);
    run(g, 1 / 6);
    expect(g.tilt!.angle).toBe(10);
    run(g, 0.2);
    expect(pull(g)[0]).toBeCloseTo(10 * Math.sin(20 * DEG));
    expect(pull(g)[1]).toBeCloseTo(-10 * Math.cos(20 * DEG));
    g.tip(0);
    run(g, 0.4);
    expect(pull(g)).toEqual([0, -10]);
  });

  it('rolls a hen to the side that is down, and wakes her up for it', () => {
    for (const side of [-1, 1]) {
      const g = board([shelf, hen], { tilt: 20 });
      g.drawShape(DOT);
      run(g, 4);
      expect(x(g)).toBeCloseTo(5, 2);
      g.tip(20 * side);
      expect(g.isMoving()).toBe(true);
      run(g, 1.5);
      expect((x(g) - 5) * side).toBeGreaterThan(1);
    }
  });

  it('goes no further than the level says, in whole degrees', () => {
    const g = board([], { tilt: 15 });
    for (const [asked, got] of [[90, 15], [-90, -15], [7.4, 7], [-0.2, 0]]) {
      g.tip(asked);
      expect(Object.is(g.tilt!.target, got), `${asked}`).toBe(true);
    }
  });

  it('keeps to the weaker pull of the moon', () => {
    const g = board([shelf, hen], { tilt: 30, moon: true });
    g.drawShape(DOT);
    g.tip(30);
    run(g, 1);
    expect(Math.hypot(...pull(g))).toBeCloseTo(MOON);
    expect(weightIn(g.world)).toBeCloseTo(MOON / 10);
  });

  it('is not to be had on other levels', () => {
    const g = board([shelf, hen]);
    expect(g.tilt).toBeNull();
    expect(g.tip(20)).toBe(false);
  });

  it('moves nothing before the first shape lands, and then starts out tipped', () => {
    const g = board([shelf, hen], { tilt: 20 });
    g.tip(20);
    run(g, 2);
    expect(g.status).toBe('ready');
    expect(g.tilt!.angle).toBe(20);
    expect(x(g)).toBe(5);
    g.drawShape(DOT);
    // However long they had it tipped before that makes no difference.
    const soon = board([shelf, hen], { tilt: 20 });
    soon.tip(20);
    soon.drawShape(DOT);
    run(g, 1);
    run(soon, 1);
    expect(x(g)).toBeGreaterThan(5.5);
    expect(x(g)).toBe(x(soon));
  });

  it('counts how often it goes over, however shaky the hand', () => {
    const { world } = board();
    const tilt = new Tilt(world, 20);
    tilt.before();
    for (const angle of [4, 8, 12, 9, 11, 18, 20, 6, 12, 3, 0, 14, -14, -20, 0]) tilt.aim(angle);
    expect(tilt.count).toBe(3);
    expect([sideAfter(0, 8, 20), sideAfter(1, 8, 20), sideAfter(1, -8, 20), sideAfter(1, 4, 20)]).toEqual([0, 1, 0, 0]);
  });
});

describe('what gravity to the side does to other things', () => {
  const tipped = (pieces: PieceDef[], extra: Partial<LevelDef> = {}, seconds = 2, angle = 20) => {
    const g = board(pieces, { tilt: 20, ...extra });
    g.tip(angle);
    g.drawShape(DOT);
    return run(g, seconds);
  };

  it('has balloons rise towards the side that is up', () => {
    const g = board([], { tilt: 20, ink: 'balloon' });
    g.tip(20);
    g.drawShape([[4, 3], [5, 3], [5, 4], [4, 4], [4, 3]]);
    run(g, 1);
    expect(g.drawn[0].body.getWorldCenter().y).toBeGreaterThan(3.6);
    expect(g.drawn[0].body.getWorldCenter().x).toBeLessThan(4.45);
  });

  it('leaves water level with the board, and has a boat drift to the low side', () => {
    const boat: PieceDef = { id: 'boat', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 5, y: 3.1, density: 0.4 };
    const g = tipped([boat], { water: [{ x: 0, y: 0, w: 10, h: 3 }] }, 4);
    expect(y(g, 'boat')).toBeGreaterThan(2.6);
    expect(x(g, 'boat')).toBeGreaterThan(5.5);
  });

  it('presses a button that is level with a little less weight, whatever that weighs', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.2 }, x: 5, y: 0.1, fixed: true, button: { opens: 'gate', load: 2 } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.3, h: 2 }, x: 8, y: 6, fixed: true, gate: { to: [8, 9] } };
    for (const [length, down] of [[1.3, false], [2.6, true]] as const) {
      const g = board([button, gate], { tilt: 20 });
      g.tip(20);
      g.drawShape([[4.7, 0.4], [4.7, 0.4 + length / 3], [5.3, 0.4 + length / 3], [5.3, 0.4]]);
      expect(g.drawn).toHaveLength(1);
      run(g, 2);
      expect(y(g, 'gate') > 8, `${length} m`).toBe(down && g.drawn[0].body.getMass() / 0.16 > 2);
    }
  });

  it('knows which way up is', () => {
    const g = tipped([], {}, 0.1);
    const up = upright(g.world, { x: -Math.sin(20 * DEG), y: Math.cos(20 * DEG) });
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
    expect(upright(board().world, { x: 0.6, y: 0.8 })).toEqual({ x: 0.6, y: 0.8 });
  });

  it('lets an egg roll, and breaks it only when it falls', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.3 }, x: 3, y: 3.51, skin: 'egg', fragile: 4 };
    const g = tipped([shelf, egg], {}, 1.2, 10);
    expect(x(g, 'egg')).toBeGreaterThan(3.2);
    expect(g.status).toBe('running');
  });
});

describe('an attempt remembers how the board was tipped', () => {
  const level = bare([shelf, hen], { tilt: 20 });
  const tips = (a: Attempt) => a.inputs.flatMap((i) => (i.type === 'tip' ? [i.to] : []));

  it('but not every reading of a sensor', () => {
    const a = new Attempt(level);
    a.drawShape(DOT);
    for (let i = 0; i < 120; i++) {
      a.tip(10 + 8 * Math.sin(i));
      a.step();
    }
    expect(tips(a).length).toBeLessThanOrEqual(Math.ceil(120 / TIP_GAP));
    const { length } = a.inputs;
    a.tip(a.tilt!.target);
    for (let i = 0; i < 60; i++) a.step();
    expect(a.inputs).toHaveLength(length);
  });

  it('and before the first shape only how it was in the end', () => {
    const a = new Attempt(level);
    for (const to of [5, 20, -20, 12]) {
      a.tip(to);
      for (let i = 0; i < 10; i++) a.step();
    }
    a.drawShape(DOT);
    expect(a.inputs.map((i) => i.type)).toEqual(['tip', 'shape']);
    expect(tips(a)).toEqual([12]);
  });

  /** Two shapes, with tipping before, between and after them. */
  const played = () => {
    const a = new Attempt(level);
    const go = (seconds: number) => run(a, seconds);
    a.tip(-8);
    a.drawShape(DOT);
    go(0.5);
    a.tip(20);
    go(0.7);
    a.tip(-20);
    go(0.4);
    a.drawShape([[8, 11], [9, 11]]);
    go(0.31);
    a.tip(0);
    go(0.5);
    a.tip(13);
    go(0.9);
    return a;
  };
  const where = (a: Game) => [...a.pieces, ...a.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

  it('so an undo takes back the shape and all the tipping since', () => {
    const a = played();
    expect(lastInput(a)).toBe('shape');
    const back = new Rewinder().undo(a)!;
    expect(back.drawn).toHaveLength(1);
    expect(tips(back)).toEqual([-8, 20, -20]);
    expect(back.tilt!.target).toBe(-20);
    // As it was then, to the last bit.
    const again = new Attempt(level);
    again.tip(-8);
    again.drawShape(DOT);
    run(again, 0.5);
    again.tip(20);
    run(again, 0.7);
    again.tip(-20);
    run(again, 0.4);
    expect(back.steps).toBe(again.steps);
    expect(where(back)).toEqual(where(again));
    // The hand is where it is now, and the board goes there once things move again.
    expect(back.waiting).toBe(true);
    back.tip(0);
    run(back, 1);
    expect(back.tilt!.angle).toBe(again.tilt!.angle);
    back.waiting = false;
    run(back, 1);
    expect(back.tilt!.angle).toBe(0);
    const start = new Rewinder().undo(back)!;
    expect(start.status).toBe('ready');
  });

  it('and a replay shows it all once more', () => {
    const start = LEVELS.find((l) => l.id === 'tilt-maze')!;
    const own = new Attempt(start);
    const script = [...SOLUTIONS['tilt-maze']];
    for (let i = 0; i < 60 * 30 && own.status !== 'won'; i++) {
      while (script.length && own.time >= script[0].at) {
        const { points, tip: to } = script.shift()!;
        if (to === undefined) own.drawShape(points);
        else own.tip(to);
      }
      own.step();
    }
    expect(own.status).toBe('won');
    const heard: string[] = [];
    const playback = new Playback(own, (what) => heard.push(what), true);
    for (let i = 0; i < 60 * 60 && playback.status !== 'won'; i++) playback.advance(1 / 60);
    expect(playback.status).toBe('won');
    expect(where(playback)).toEqual(where(own));
    expect(heard).toEqual(['shape']);
    // Nobody has a hand in that.
    expect(playback.tip(-20)).toBe(false);
  });
});

describe('tilting the phone', () => {
  it('goes by which side of the screen is down, lying flat or held up', () => {
    expect(leanOfPhone(0, 0)).toBeCloseTo(0);
    expect(leanOfPhone(0, 20)).toBeCloseTo(20);
    expect(leanOfPhone(0, -20)).toBeCloseTo(-20);
    expect(leanOfPhone(50, 0)).toBeCloseTo(0);
    expect(leanOfPhone(50, 30)).toBeGreaterThan(15);
    // Upright, where the two angles of the sensor flip over from one side to the other.
    for (const roll of [-25, -5, 5, 25]) {
      for (const pitch of [80, 89.9, 90.1, 100]) {
        // Tipped up from lying flat by `pitch`, then turned like a steering wheel by `roll`. This is where down is, seen from the phone.
        const down = [Math.sin(roll * DEG) * Math.sin(pitch * DEG), -Math.cos(roll * DEG) * Math.sin(pitch * DEG), -Math.cos(pitch * DEG)];
        // And what its sensor says to that.
        const flipped = down[2] > 0;
        const beta = flipped ? 180 - Math.asin(-down[1]) / DEG : Math.asin(-down[1]) / DEG;
        const gamma = Math.atan2(flipped ? -down[0] : down[0], Math.abs(down[2])) / DEG;
        expect(leanOfPhone(beta, gamma), `${roll} at ${pitch}`).toBeCloseTo(Math.asin(down[0]) / DEG);
        expect(Math.sign(leanOfPhone(beta, gamma))).toBe(Math.sign(roll));
      }
    }
  });

  it('copes with a screen that is turned', () => {
    // On its left side, with the top of the phone to the left: what was up along the phone is to the left now.
    expect(leanOfPhone(20, 0, 90)).toBeCloseTo(20);
    expect(leanOfPhone(-20, 0, 90)).toBeCloseTo(-20);
    expect(leanOfPhone(20, 0, 270)).toBeCloseTo(-20);
    expect(leanOfPhone(0, 20, 180)).toBeCloseTo(-20);
    expect(leanOfPhone(0, 50, 90)).toBeCloseTo(0);
  });

  it('counts from how it was held, and stands still in a shaky hand', () => {
    expect(tipFor(11, 10, 0, 20)).toBe(0);
    expect(tipFor(20, 10, 0, 20)).toBe(10);
    expect(tipFor(21, 10, 10, 20)).toBe(10);
    expect(tipFor(21.5, 10, 10, 20)).toBe(12);
    expect(tipFor(50, 10, 10, 15)).toBe(15);
    expect(tipFor(-50, 10, 10, 15)).toBe(-15);
    expect(tipFor(11, 10, 20, 20)).toBe(0);
    const seen = new Set<number>();
    let was = 0;
    for (let i = 0; i < 200; i++) seen.add((was = tipFor(8 + Math.sin(i * 1.7) * 0.9, 0, was, 20)));
    expect(seen.size).toBe(1);
  });
});

describe('a board that leans on screen', () => {
  const [w, h] = [400, 578];
  /** Where a spot on the board is on screen, and the box that the browser says is around it all. */
  const lean = (deg: number) => {
    const [s, c] = [Math.sin(deg * DEG), Math.cos(deg * DEG)];
    const middle = [500, 400];
    const box = { width: w * c + h * Math.abs(s), height: h * c + w * Math.abs(s) };
    return {
      box: { ...box, left: middle[0] - box.width / 2, top: middle[1] - box.height / 2 },
      at: (u: number, v: number): Vec => {
        const [dx, dy] = [(u - 0.5) * w, (v - 0.5) * h];
        return [middle[0] + dx * c - dy * s, middle[1] + dx * s + dy * c];
      },
    };
  };

  it('still has every line land where it is drawn', () => {
    for (const deg of [-2.5, -1, 0, 0.7, 2.5]) {
      const { box, at } = lean(deg);
      for (const [u, v] of [[0, 0], [1, 0], [0.5, 0.5], [0.13, 0.82], [1, 1]]) {
        const [gotU, gotV] = pointOn(box, ...at(u, v), deg);
        expect(gotU, `${deg}`).toBeCloseTo(u, 9);
        expect(gotV, `${deg}`).toBeCloseTo(v, 9);
      }
    }
  });

  it('comes to rest, and is straight for those who like less motion', () => {
    const g = board([], { tilt: 20 });
    g.tip(20);
    run(g, 1);
    let at = 0;
    for (let i = 0; i < 60; i++) at = leanOf(g, at, false, 1 / 60);
    expect(at).toBe(2.5);
    for (let i = 0; i < 60; i++) at = leanOf(g, at, true, 1 / 60);
    expect(at).toBe(0);
  });
});

describe('tilt levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'tilt');

  it.each(levels.map((l) => [l.id, l] as const))('%s has to be tipped', (id, level) => {
    expect(level.tilt).toBeGreaterThan(0);
    const { game } = replay(level, SOLUTIONS[id].filter((s) => s.tip === undefined), 20);
    expect(game.status).not.toBe('won');
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s has hints that lead to the end', (id, level) => {
    const plan = planOf(level, SOLUTIONS[id]);
    const a = new Attempt(level);
    plan.forEach((shape, i) => {
      expect(todo(plan, a)).toEqual({ type: 'draw', at: i });
      expect(inWords(plan, { type: 'draw', at: i })).toMatch(/\d/);
      expect(a.drawShape(shape.points)).toBe(true);
      const start = a.steps;
      for (const { after, to } of shape.tips ?? []) {
        expect(todo(plan, a)).toEqual({ type: 'tip', at: i });
        expect(sayWhere(level, plan, { type: 'tip', at: i })).toMatch(/^Now tip the board to the (left|right)/);
        while (a.steps < start + after * 60) a.step();
        a.tip(to);
        a.step();
      }
      if (i < plan.length - 1) run(a, 1.5);
    });
    run(a, 20);
    expect(a.status).toBe('won');
  });

  it('notice when it was tipped the wrong way', () => {
    const level = levels.find((l) => l.id === 'tilt-maze')!;
    const plan = planOf(level, SOLUTIONS['tilt-maze']);
    const a = new Attempt(level);
    a.drawShape(plan[0].points);
    a.tip(-20);
    run(a, 1);
    expect(todo(plan, a)).toEqual({ type: 'restart' });
  });

  it('say how long to hold it', () => {
    const level = levels[0];
    const plan = planOf(level, [{ at: 0, points: [[5, 5]] }, tip(1, 20), tip(3, -20), tip(4, 0), { at: 6, points: [[5, 7]] }]);
    expect(sayWhere(level, plan, { type: 'tip', at: 0 })).toBe('Now tip the board to the right for about 2 seconds, then to the left for about 1 second.');
  });
});

it('goes along in a link', () => {
  const level = { ...bare([shelf, hen], { tilt: 25 }), title: 'Tippy', goal: 'Roll.', win: [{ type: 'above' as const, a: 'hen', y: 5 }] };
  expect(decodeLevel(encodeLevel(level))).toMatchObject({ ok: true, level: { tilt: 25 } });
});

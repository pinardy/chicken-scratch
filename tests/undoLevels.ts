import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { stampLine } from '../src/game/stamps';
import type { LevelDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { act as follow, isDue, replay, rubDue } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';
import { expectSame, stateOf } from './stateOf';

const seconds = (level: LevelDef) => (level.tall ? 90 : 20);
const over = (g: Game) => g.status === 'won' || g.status === 'lost';

/** Play a script the way replay() does, with something else done at chosen steps, before that step's shapes. */
function play(first: Attempt, script: ScriptedShape[], meddle: (g: Attempt, step: number) => Attempt = (g) => g): Attempt {
  let g = first;
  const pending = [...script];
  for (let i = 0; i < seconds(g.level) * 60 && !over(g); i++) {
    g = meddle(g, i);
    while (pending.length && isDue(g, pending[0])) {
      const done = follow(g, pending[0]);
      if (done === 'wait') break;
      expect(done).toBe(true);
      const { pins = [] } = pending.shift()!;
      for (const p of pins) expect(g.tapPin(p)).toBe('pinned');
    }
    expect(rubDue(g, script)).toBe(true);
    g.start();
    g.step();
  }
  return g;
}

/** Drop a dot wherever there is room for one, or one of the ready-made shapes that are left. In portal ink a dot is nothing, so there it is a short line. */
function strayDot(g: Attempt): boolean {
  const [id] = g.stamps?.left ?? [];
  if (g.stamps && !id) return false;
  for (let y = 13; y > 0; y -= 1.7) for (let x = 0.4; x < 10; x += 0.7) if (g.drawShape(id ? stampLine({ id, at: [x, y], turn: 0 }) : g.inkPick === 'portal' ? [[x, y], [x, y + 0.6]] : [[x, y]])) return true;
  // Chicken wire all over, where the wind has to do.
  return g.gust([5, 9], [5, 8]);
}

/**
 * Undo on every level. That is a lot of playing, and a test file only ever gets one processor, so it is dealt out
 * to undoLevelsA, B and C: every `of`-th level from number `part` on.
 */
export function undoOnLevels(part: number, of: number): void {
  describe.each(LEVELS.filter((_, i) => i % of === part).map((l) => [l.id, l] as const))('undo on %s', undoOn);
}

function undoOn(id: string, level: LevelDef): void {
  const script = SOLUTIONS[id];

  it('leaves no trace of what was undone', () => {
    const steps = Math.round(replay(level, script).game.time * 60);
    const moments = [0, 1, Math.round(steps * 0.4), Math.round(steps * 0.8), steps - 1];
    const clean = new Map<number, string>();
    const reference = play(new Attempt(level), script, (g, i) => {
      if (moments.includes(i)) clean.set(i, stateOf(g));
      return g;
    });
    const rewinder = new Rewinder();
    let undone = 0;
    const game = play(new Attempt(level), script, (g, i) => {
      const past = g.inputs.length;
      if (!moments.includes(i) || !strayDot(g)) return g;
      g.start();
      // Not for so long that the level is won, as there is no undoing that.
      const ran = Math.min(i * 7, 90, steps - i - 1);
      for (let k = 0; k < ran && !over(g); k++) {
        g.step();
        // Sometimes the way back is worked out ahead of time, and sometimes it is not.
        if (i % 2) rewinder.prepare(g, 0);
      }
      // On pin levels that was two things: the dot, and letting go.
      let back = g;
      while (back.inputs.length > past) back = rewinder.undo(back)!;
      undone++;
      expectSame(stateOf(back), clean.get(i)!, `step ${i}`);
      back.waiting = false;
      return back;
    });
    if (level.stamps || level.gusts) expect(undone).toBeGreaterThan(0);
    else if (level.inkLimit === undefined && !level.placing) expect(undone).toBe(moments.length);
    expectSame(stateOf(game), stateOf(reference), 'the end');
    expect(game.status).toBe('won');
    expect(game.result().stars).toBe(3);
  });

  it('takes everything back one by one, to an untouched board', () => {
    // It can't be won, because there is no undoing a win.
    const endless: LevelDef = { ...level, win: [{ type: 'above', a: 'floor', y: 99 }] };
    let g = new Attempt(endless);
    const before: string[] = [];
    const act = (fn: () => boolean) => {
      const state = stateOf(g);
      if (fn()) before.push(state);
    };
    const pending = [...script];
    for (let i = 0; i < seconds(level) * 60 && g.status !== 'lost' && (pending.length || i < 300); i++) {
      while (pending.length && isDue(g, pending[0])) {
        const { pull, ink = g.inkPick, pins = [] } = pending[0];
        if (!pull) g.inkPick = ink;
        else if (!g.slings!.isCalm(pull.sling ?? 0)) break;
        // Tipping the board is not undone by itself, but along with the shape before it.
        if (pending[0].tip !== undefined) expect(follow(g, pending[0])).toBe(true);
        else act(() => follow(g, pending[0]) === true);
        pending.shift();
        for (const p of pins) act(() => g.tapPin(p) === 'pinned');
      }
      const rubs = g.eraser?.left;
      // Writing down the whole board takes far longer than a step, so only when there may be something to rub out.
      if (rubs && script.some(({ rub }) => rub !== undefined && g.time >= rub)) act(() => rubDue(g, script) && g.eraser?.left !== rubs);
      if (level.pins && g.status === 'ready') act(() => g.start());
      g.step();
    }
    const rewinder = new Rewinder();
    while (before.length) {
      g = rewinder.undo(g)!;
      expectSame(stateOf(g), before.pop()!, `with ${before.length} things left`);
    }
    expect(rewinder.undo(g)).toBeNull();
    expect(g.status).toBe('ready');
    const untouched = new Game(endless);
    untouched.inkPick = g.inkPick;
    expectSame(stateOf(g), stateOf(untouched), 'untouched');
  });
}

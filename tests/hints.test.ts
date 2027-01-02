import { describe, expect, it } from 'vitest';
import { afterInput, askAgain, describe as inWords, noteBelow, planOf, sayMore, sayWhere, todo, type Planned } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { alike, marksOf, scribbled, type Mark } from '../src/game/marks';
import { SOLUTIONS } from '../src/game/solutions';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt } from '../src/game/undo';

const levelOf = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const planFor = (id: string) => planOf(levelOf(id), SOLUTIONS[id]);
const mark = (points: Vec[], ink: Mark['ink'] = 'normal'): Mark => ({ points, ink, pins: [] });
const run = (attempt: Attempt, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) attempt.step();
};
function draw(attempt: Attempt, { points, ink, pen, pull, place, cut, swap, hop, scare, flip, clone, gust, rewind }: Mark, by: Vec = [0, 0]): void {
  if (place) return void expect(attempt.place(place)).toBe(true);
  if (cut) return void expect(attempt.cut(cut.from, cut.to)).toBe(true);
  if (scare) return void expect(attempt.scare(scare)).toBe(true);
  if (clone) return void expect(attempt.clone(clone)).toBe(true);
  if (hop) return void expect(attempt.hop(hop)).toBe(true);
  if (flip) return void expect(attempt.flip(flip)).toBe(true);
  if (gust) return void expect(attempt.gust(gust.at, gust.to)).toBe(true);
  if (swap) return void expect(attempt.swap(swap.a, swap.b)).toBe(true);
  if (rewind) return void expect(attempt.rewind(rewind)).toBe(true);
  if (pull) {
    const { slings } = attempt;
    const sling = slings!.slings.findIndex((s) => s.at[0] === pull.from[0] && s.at[1] === pull.from[1]);
    // They are told to wait until there is something in the pouch.
    attempt.waiting = false;
    for (let i = 0; i < 1200 && !slings!.isCalm(sling); i++) attempt.step();
    expect(attempt.shoot({ sling, to: pull.to })).toBe(true);
    return;
  }
  attempt.inkPick = ink;
  if (pen) attempt.penPick = pen;
  expect(attempt.drawShape(points.map(([x, y]) => [x + by[0], y + by[1]]))).toBe(true);
}
/** Let it run until the flag that this shape is for is up, if there is one, and the hen has settled down there. */
const untilFlag = (attempt: Attempt, { flag, at }: Planned) => {
  if ((attempt.flags?.reached ?? 0) >= flag) return;
  for (let i = 0; i < 60 * 60 && attempt.flags!.reached < flag; i++) attempt.step();
  run(attempt, at);
};
/** Whether some shape of the solution has to wait for its moment. */
const timed = (l: LevelDef) => planFor(l.id).some((p) => p.wait !== undefined);

describe('the marks of an attempt', () => {
  it('is where shapes were drawn, not where they ended up', () => {
    const attempt = new Attempt(levelOf('timber'));
    attempt.drawShape([[1, 8], [3, 8]]);
    run(attempt, 3);
    attempt.drawShape([[7, 5], [9, 5]]);
    run(attempt, 1);
    expect(marksOf(attempt)).toEqual([mark([[1, 8], [3, 8]]), mark([[7, 5], [9, 5]])]);
  });

  it('keeps dots and inks', () => {
    const attempt = new Attempt(levelOf('mix-lid'));
    attempt.inkPick = 'balloon';
    attempt.drawShape([[5, 1]]);
    expect(marksOf(attempt)).toEqual([mark([[5, 1]], 'balloon')]);
  });

  it('has the pins that are still in, but not one put in after the shape had moved', () => {
    const attempt = new Attempt(levelOf('pin-chute'));
    attempt.drawShape([[2.2, 7.6], [6.2, 6]]);
    attempt.tapPin([2.8, 7.4]);
    attempt.tapPin([5.4, 6.3]);
    expect(marksOf(attempt)[0].pins).toHaveLength(2);
    attempt.tapPin([5.4, 6.3]);
    expect(marksOf(attempt)[0].pins).toHaveLength(1);
    const late = new Attempt(levelOf('pin-hang'));
    late.drawShape([[3.6, 8.2], [6.4, 8.8]]);
    late.start();
    run(late, 0.5);
    const { x, y } = late.drawn[0].body.getPosition();
    expect(late.tapPin([x, y])).toBe('pinned');
    expect(marksOf(late)[0].pins).toEqual([]);
  });

  it('leaves the attempt alone', () => {
    const attempt = new Attempt(levelOf('timber'));
    attempt.drawShape([[1, 8], [3, 8]]);
    const { points } = attempt.inputs[0] as { points: Vec[] };
    const copy = structuredClone(points);
    marksOf(attempt)[0].points.reverse();
    expect(points).toEqual(copy);
    expect(attempt.drawn).toHaveLength(1);
  });
});

describe('telling two shapes apart', () => {
  it('goes by place, size and ink, not by how it was drawn', () => {
    const line = mark([[2, 5], [6, 5]]);
    expect(alike(line, mark([[6, 5.3], [4, 5.1], [1.8, 5.2]]))).toBe(true);
    expect(alike(line, mark([[2, 7], [6, 7]]))).toBe(false);
    expect(alike(line, mark([[2, 5], [3, 5]]))).toBe(false);
    expect(alike(line, mark([[2, 5], [6, 5]], 'ice'))).toBe(false);
  });

  it('knows a scribble from a line that bends', () => {
    expect(scribbled(planFor('over-the-fence')[0].points)).toBe(true);
    expect(scribbled(planFor('reach')[0].points)).toBe(false);
    expect(scribbled([[5, 5]])).toBe(false);
  });
});

describe('hints in steps', () => {
  it('go from words to an outline and then away', () => {
    expect([askAgain(null, true), askAgain('words', true), askAgain('where', true)]).toEqual(['words', 'where', null]);
    expect(askAgain('more', true)).toBe('where');
  });

  it('stop at words on levels without a known solution', () => {
    expect([askAgain(null, false), askAgain('words', false)]).toEqual(['words', null]);
  });

  // Levels with an eraser are followed in eraser.test.ts, as their hints are about the right moment as well, and those with tipping in tilt.test.ts.
  it.each(LEVELS.filter((l) => !l.erasers && !l.tilt && !timed(l) && !l.frosts).map((l) => [l.id, l] as const))('%s can be followed to the end', (id, level) => {
    const plan = planFor(id);
    const attempt = new Attempt(level);
    plan.forEach((shape, i) => {
      const type = shape.pull ? 'pull' : shape.place ? 'place' : shape.swap ? 'swap' : shape.scare ? 'scare' : shape.clone ? 'clone' : shape.flip ? 'flip' : shape.gust ? 'gust' : shape.rewind ? 'rewind' : 'draw';
      if (shape.flag > (attempt.flags?.reached ?? 0)) expect(todo(plan, attempt)).toEqual({ type: 'watch' });
      untilFlag(attempt, shape);
      expect(todo(plan, attempt)).toEqual({ type, at: i });
      expect(inWords(plan, { type, at: i })).toMatch(/\d/);
      draw(attempt, shape);
      if (!shape.pins.length) return;
      expect(todo(plan, attempt)).toEqual({ type: 'pin', pins: shape.pins });
      for (const p of shape.pins) expect(attempt.tapPin(p)).toBe('pinned');
    });
    expect(todo(plan, attempt).type).toBe((level.pins || level.placing) && !plan.some((s) => s.pull) ? 'letGo' : 'restart');
  });

  // The board is held while the player looks for where the next shape goes, so how long that takes doesn't matter.
  it.each(LEVELS.filter((l) => !l.pins && !l.erasers && !l.tilt && !timed(l) && SOLUTIONS[l.id].length > 1).map((l) => [l.id, l] as const))(
    '%s still works at the pace of someone asking for each step',
    (id, level) => {
      for (const pause of [0.3, 1.5, 3]) {
        const attempt = new Attempt(level);
        planFor(id).forEach((shape, i) => {
          if (i > 0) {
            untilFlag(attempt, shape);
            run(attempt, pause);
            attempt.waiting = true;
            run(attempt, 10);
          }
          draw(attempt, shape);
        });
        run(attempt, level.tall ? 40 : 20);
        expect(attempt.status, `${pause} s`).toBe('won');
      }
    },
  );

  it.each(LEVELS.filter((l) => timed(l) && !l.erasers && !l.frosts).map((l) => [l.id, l] as const))('%s stops at the right moment for each next shape', (id, level) => {
    const plan = planFor(id);
    const attempt = new Attempt(level);
    draw(attempt, plan[0]);
    for (let i = 1; i < plan.length; i++) {
      const next = todo(plan, attempt);
      const { wait, cut, whistle, swap } = plan[i];
      expect(next).toMatchObject({ type: cut ? 'cut' : whistle ? 'whistle' : swap ? 'swap' : plan[i].hop ? 'hop' : plan[i].flip ? 'flip' : plan[i].scare ? 'scare' : plan[i].clone ? 'clone' : plan[i].gust ? 'gust' : plan[i].rewind ? 'rewind' : 'draw', at: i, ...(wait !== undefined && { due: attempt.steps + Math.round(wait * 60) }) });
      expect(afterInput(next)).toBe(wait === undefined ? 'more' : 'where');
      // One that goes in along with the last holds the board at once.
      if ('due' in next && next.due !== undefined) attempt.holdAt = next.due;
      else attempt.waiting = true;
      // However long it takes to find the place.
      run(attempt, 20);
      expect(attempt.waiting).toBe(true);
      expect(todo(plan, attempt)).toEqual(next);
      if (plan[i].whistle) expect(attempt.whistle(plan[i].whistle!)).toBe(true);
      else draw(attempt, plan[i]);
    }
    run(attempt, 20);
    expect(attempt.status).toBe('won');
  });

  it('start over when the moment has gone by', () => {
    const plan = planFor('yard-foxtrot');
    const attempt = new Attempt(levelOf('yard-foxtrot'));
    draw(attempt, plan[0]);
    run(attempt, plan[1].wait! + 2);
    expect(todo(plan, attempt).type).toBe('restart');
  });

  it('take the shapes in any order, and give way to a restart once something else is on the board', () => {
    const plan = planFor('thrift-chicken-feed');
    const attempt = new Attempt(levelOf('thrift-chicken-feed'));
    draw(attempt, plan[1], [0.1, 0.2]);
    expect(todo(plan, attempt)).toEqual({ type: 'draw', at: 0 });
    draw(attempt, mark([[5, 10], [5.4, 10]]));
    expect(todo(plan, attempt)).toEqual({ type: 'restart' });
  });

  it('see a pin that is in the wrong place, and that letting go early is too soon', () => {
    const plan = planFor('pin-seesaw');
    const attempt = new Attempt(levelOf('pin-seesaw'));
    draw(attempt, plan[0]);
    attempt.tapPin([2, 2]);
    expect(todo(plan, attempt)).toEqual({ type: 'restart' });
    attempt.tapPin([2, 2]);
    expect(todo(plan, attempt).type).toBe('pin');
    attempt.start();
    expect(todo(plan, attempt)).toEqual({ type: 'restart' });
  });

  it('offer the next shape once one is in place', () => {
    expect(afterInput({ type: 'draw', at: 1 })).toBe('more');
    expect(afterInput({ type: 'pin', pins: [[1, 1]] })).toBe('where');
    expect(afterInput({ type: 'restart' })).toBeNull();
  });

  it('say which ink, where pins go and when there is a wait', () => {
    const say = (id: string, at: number) => sayWhere(levelOf(id), planFor(id), { type: 'draw', at });
    expect(say('mix-lid', 1)).toBe('Pick balloon ink, then draw along the dashes.');
    expect(say('bridge', 0)).toBe('Draw along the dashes.');
    expect(say('pin-chute', 0)).toMatch(/rings are for pins/);
    expect(sayMore(planFor('mix-lid'), { type: 'draw', at: 1 })).toMatch(/a moment later/);
    expect(sayMore(planFor('rope-well'), { type: 'draw', at: 1 })).not.toMatch(/later/);
    expect(inWords(planFor('bridge'), { type: 'draw', at: 0 })).toBe('A line from 3 across and 5.2 up, to 7 across and 4.6 up.');
  });

  it('keep the note clear of the outline', () => {
    const at = (id: string) => noteBelow((planFor(id)[0] as Planned).points, 14);
    expect(at('crate-cellar')).toBe(true);
    expect(at('bridge')).toBe(false);
  });
});

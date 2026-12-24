import { dist } from './geometry';
import { INK_CHOICES } from './inks';
import { alike, marksOf, scribbled, type Mark } from './marks';
import type { ScriptedShape } from './solutions/shapes';
import type { LevelDef, Vec } from './types';
import type { Attempt } from './undo';

/**
 * Hints come in steps. First words; then, for those who ask again, where a shape of a solution that is known to work
 * goes; and once that one is drawn, the offer to show the next. The drawing is always left to the player.
 */
export type Step =
  | 'words'
  /** An outline on the board. */
  | 'where'
  /** The player has drawn what the outline showed, and there is more to it. */
  | 'more';

/** One shape of the solution, in the order they are to be drawn. */
export interface Planned extends Mark {
  /** It goes in some time after the one before it, when that has done its work. */
  later: boolean;
}

export function planOf(level: LevelDef, script: ScriptedShape[]): Planned[] {
  let ink = level.inks?.[0] ?? level.ink ?? 'normal';
  return script.map((s, i) => ({
    points: s.points,
    ink: (ink = s.ink ?? ink),
    pins: s.pins ?? [],
    later: i > 0 && s.at > script[i - 1].at,
  }));
}

/** What asking for a hint again leads to. Levels without a known solution only have words. */
export function askAgain(step: Step | null, known: boolean): Step | null {
  if (step === null) return 'words';
  if (step === 'more') return 'where';
  return step === 'words' && known ? 'where' : null;
}

/** What there is to do now for someone who follows the plan. */
export type Todo =
  /** Draw shape number `at`. */
  | { type: 'draw'; at: number }
  /** Put pins here, through what has been drawn. */
  | { type: 'pin'; pins: Vec[] }
  /** Everything is in place. */
  | { type: 'letGo' }
  /** The board is past the point where the plan works. */
  | { type: 'restart' };

/** Close enough to a planned pin to count as that one. */
const SAME_PIN = 0.7;

export function todo(plan: Planned[], attempt: Attempt): Todo {
  const { level, status, pins } = attempt;
  const left = plan.map((_, i) => i);
  for (const mark of marksOf(attempt)) {
    // In any order: three dabs can be done from right to left as well.
    const i = left.findIndex((k) => alike(plan[k], mark));
    if (i < 0) return { type: 'restart' };
    left.splice(i, 1);
  }
  // Where the board is held for the player, all of it belongs there before they let go.
  const held = level.pins !== undefined;
  if (held && status !== 'ready') return { type: 'restart' };
  const free = [...pins];
  const missing = plan.flatMap((p, i) => (left.includes(i) ? [] : p.pins)).filter((at) => {
    const i = free.findIndex((pin) => dist(pin.at, at) < SAME_PIN);
    if (i >= 0) free.splice(i, 1);
    return i < 0;
  });
  if (missing.length) return free.length ? { type: 'restart' } : { type: 'pin', pins: missing };
  if (left.length) return { type: 'draw', at: left[0] };
  return { type: held ? 'letGo' : 'restart' };
}

/** What is left of the hint once the player has drawn or pinned something with the outline in view. */
export function afterInput(next: Todo): Step | null {
  if (next.type === 'draw') return 'more';
  return next.type === 'pin' ? 'where' : null;
}

/** What to say along with the outline. */
export function sayWhere(level: LevelDef, plan: Planned[], next: Todo): string {
  switch (next.type) {
    case 'restart':
      return 'One way that works starts from an empty board.';
    case 'letGo':
      return 'That is all of it. Now press Let\u00a0go.';
    case 'pin':
      return next.pins.length > 1 ? 'Tap your shape inside each ring to pin it there.' : 'Tap your shape inside the ring to pin it there.';
    case 'draw': {
      const { points, ink, pins } = plan[next.at];
      const draw = points.length === 1 ? 'tap inside the ring' : scribbled(points) ? 'scribble along the dashes in one go' : 'draw along the dashes';
      const say = level.inks && level.inks.length > 1 ? `Pick ${inkName(ink)}, then ${draw}.` : `${draw[0].toUpperCase()}${draw.slice(1)}.`;
      return pins.length ? `${say} The ${pins.length > 1 ? 'rings are' : 'ring is'} for ${pins.length > 1 ? 'pins' : 'a pin'}.` : say;
    }
  }
}

/** What to say when one shape is in place and another is to follow. */
export function sayMore(plan: Planned[], next: Todo): string {
  const later = next.type === 'draw' && plan[next.at].later;
  return later ? 'That one is in place. Then, a moment later, comes another.' : 'That one is in place. There is another to draw.';
}

/** The outline in words, for players who can't see it. */
export function describe(plan: Planned[], next: Todo): string {
  if (next.type === 'pin') return `Pin it at ${next.pins.map(place).join(', and at ')}.`;
  if (next.type !== 'draw') return '';
  const { points, pins } = plan[next.at];
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const span = (v: number[], unit: string) => `${num(Math.min(...v))} to ${num(Math.max(...v))} metres ${unit}`;
  const area = `from ${span(xs, 'across')} and ${span(ys, 'up')}`;
  const closed = points.length > 3 && dist(points[0], points[points.length - 1]) < 0.3;
  const shape =
    points.length === 1
      ? `A dot at ${place(points[0])}.`
      : scribbled(points)
        ? `A dense scribble, ${area}.`
        : closed && points.length > 6
          ? `A round loop, ${area}.`
          : `A line from ${points.map(place).join(', to ')}.`;
  return `${shape}${pins.length ? ` ${pins.length > 1 ? 'Pins' : 'A pin'} at ${pins.map(place).join(', and at ')}.` : ''}`;
}

const inkName = (ink: Mark['ink']) => INK_CHOICES[ink].label.toLowerCase();
const num = (v: number) => String(Math.round(v * 10) / 10);
const place = ([x, y]: Vec) => `${num(x)} across and ${num(y)} up`;

/** Whether the note about it is less in the way at the bottom of the board than in its usual place at the top. */
export function noteBelow(points: Vec[], top: number): boolean {
  const ys = points.map((p) => p[1]);
  return top - Math.max(...ys) < Math.min(4, Math.min(...ys));
}

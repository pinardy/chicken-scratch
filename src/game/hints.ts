import { dist } from './geometry';
import { INK_CHOICES } from './inks';
import { reflect } from './mirror';
import { penFor } from './nibs';
import { apart, copiesOf } from './panels';
import { drawnWay, wayOf } from './motorInk';
import { actOf, alike, endsOf, isAct, isMarked, marksOf, pullMark, scribbled, type Act, type Mark } from './marks';
import type { ScriptedShape } from './solutions/shapes';
import { placedAs } from './placing';
import { readStamp, turnText } from './stamps';
import { sideAfter } from './tilt';
import type { LevelDef, Vec } from './types';
import { flagGoal, type Attempt, type Input } from './undo';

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

/** One shape of the solution, or pull on a slingshot, in the order they are to be drawn. */
export interface Planned extends Omit<Mark, 'rub'> {
  /** It goes in some time after the one before it, when that has done its work. */
  later: boolean;
  /** When it goes in, and when it is rubbed out again if it is, in seconds on the clock. */
  at: number;
  gone?: number;
  /** On a board with flags: how many have to be up before it goes in. */
  flag: number;
  /** Seconds to wait after the one before it, where that matters. */
  wait?: number;
  /** On levels where the board can be tipped: how far it is while this one is drawn, if it isn't level. */
  lean?: number;
  /** And how it is tipped after that: how many seconds after this one, and how far from then on. */
  tips?: Array<{ after: number; to: number }>;
}

export function planOf(level: LevelDef, lines: ScriptedShape[]): Planned[] {
  const script = lines.filter((s) => s.tip === undefined);
  let ink = level.inks?.[0] ?? level.ink ?? 'normal';
  const inks = script.map((s) => (ink = s.ink ?? ink));
  // A big fox who is still flinching, or not there yet, makes a waste of the next load.
  // What has to be another size first takes its time, and bees are only out for so long.
  // And neither lightning nor water that is coming up waits for anybody, except that every flag begins anew.
  // Water from a can has to get where it is going before there is a roof over that.
  // What is given power sets to work at once, whether or not everybody is in place for it.
  // What goes into a cannon while the last thing is still in there makes that heavier.
  // And a tune has its notes in order, and a sheepdog who hears the next order drops what he was doing.
  // And a bud has to have had its light before the mirror moves on.
  // And neither the sun nor the moon waits.
  // The pan of a pair of scales that a shape is drawn into is somewhere else a moment later.
  // And jelly takes its time to get through a gap, and to where somebody can land on it.
  // And bellows have to be full before the next thing lands on them.
  // And somebody who walks in her sleep doesn't wait for a bridge.
  // And a cut or a whistle is all about the right moment.
  // And there is no ink for a line until something has fetched the drop for it.
  const timed = script.some((s) => s.cut || s.whistle) || level.tune !== undefined || level.stamps !== undefined || (level.flood !== undefined && !level.checkpoints) || level.storm !== undefined || level.daynight !== undefined || level.pieces.some((p) => p.nerve || p.wired || p.bees || p.mushroom || p.cannon || p.shape.kind === 'dog' || p.pours || p.bud || p.scale || p.jelly || p.bellows || p.inkDrop || p.walks)
    // Whom a whirlwind drops on a wand is off in a bubble before long.
    || (level.pieces.some((p) => p.whirl) && level.pieces.some((p) => p.wand))
    || momentous(level, script);
  // And where the shapes are given, it is all about when each goes where.
  // And ink that doesn't last makes every moment count, that between two shapes for the same one included.
  // So does ink that comes a second time.
  const brief = inks.includes('vanish') || inks.includes('echo');
  let pen = level.pens?.[0];
  const pens = script.map((s) => (pen = s.pen ?? pen));
  return script.map((s, i) => ({
    ...(s.pull && pullMark(level, s.pull.sling ?? 0, s.pull.to)),
    ...(s.cut && { cut: s.cut }),
    ...(s.whistle && { whistle: s.whistle }),
    ...(s.place && { place: s.place }),
    ...(s.hop && { hop: s.hop }),
    ...(s.swap && { swap: s.swap }),
    ...(s.frost && { frost: s.frost }),
    ...(s.scare && { scare: s.scare }),
    ...(s.rewind && { rewind: s.rewind }),
    ...(s.gust && { gust: s.gust }),
    ...(s.clone && { clone: s.clone }),
    ...(s.flip && { flip: s.flip }),
    ...(pens[i] && { pen: level.stamps ? 'normal' : penFor(inks[i], pens[i]!) }),
    points: s.points,
    ...(level.mirror && s.points.length > 0 && { twin: reflect(s.points) }),
    ...(copiesOf(level, s.points).length > 0 && { copies: copiesOf(level, s.points) }),
    ...endsOf(level, s.points, inks[i]),
    stamp: level.stamps && readStamp(s.points, level.stamps)?.id,
    ink: inks[i],
    pins: s.pins ?? [],
    later: i > 0 && (s.at > script[i - 1].at || (s.flag ?? 0) > (script[i - 1].flag ?? 0)),
    at: s.at,
    gone: s.rub,
    flag: s.flag ?? 0,
    ...tipping(lines, s),
    wait: i > 0 && (brief || (timed && s.at > script[i - 1].at)) ? s.at - script[i - 1].at : undefined,
  }));
}

/**
 * The same question for the parts that came in together (parts.ts), a line each: whether a level with this part is all about the right moment,
 * so that a hint has to say how long to wait for the next thing.
 */
function momentous(level: LevelDef, script: ScriptedShape[]): boolean {
  return (
    script.some((s) => s.hop) || // hop
    script.some((s) => s.swap) || // swap
    script.some((s) => s.frost) || // frost
    script.some((s) => s.scare) || // scarecrow
    false || // magnet ink

    // A line that still grows hangs in the air, and one that has done lies on the ground.
    level.ink === 'sprout' || Boolean(level.inks?.includes('sprout')) || // growing ink
    false || // pens
    (level.panels !== undefined && script.some((s) => s.at > 0)) || // triplets: a later line may have to wait for one board to be done
    level.pieces.some((p) => p.rival) || // rival rooster
    level.pieces.some((p) => p.chute) || // parachute
    false || // portal ink

    // It matters whether what lies there is still soft.
    level.ink === 'clay' || Boolean(level.inks?.includes('clay')) || // clay ink
    false || // motor ink
    script.some((s) => s.rewind) || // rewind
    script.some((s) => s.gust) || // gust
    script.some((s) => s.flip) || // lever
    script.some((s) => s.clone) || // double
    false || // yoked hens
    false // talents
  );
}

/** What there is to do with the board around one shape of a solution. */
function tipping(lines: ScriptedShape[], shape: ScriptedShape): Pick<Planned, 'lean' | 'tips'> {
  const i = lines.indexOf(shape);
  const lean = lines.slice(0, i).findLast((s) => s.tip !== undefined)?.tip;
  const next = lines.findIndex((s, k) => k > i && s.tip === undefined);
  const tips = lines.slice(i + 1, next < 0 ? undefined : next).map((s) => ({ after: s.at - shape.at, to: s.tip! }));
  return { ...(lean && { lean }), ...(tips.length && { tips }) };
}

/** What asking for a hint again leads to. Levels without a known solution only have words. */
export function askAgain(step: Step | null, known: boolean): Step | null {
  if (step === null) return 'words';
  if (step === 'more') return 'where';
  return step === 'words' && known ? 'where' : null;
}

/** What there is to do now for someone who follows the plan. */
export type Todo =
  /** Draw shape number `at`, once `due` physics steps have run if it has to wait for its moment. */
  | { type: 'draw'; at: number; due?: number }
  /** Let go of a slingshot, as number `at` says. */
  | { type: 'pull'; at: number }
  /** Cut through something, whistle, hop, swap, freeze, put down a scarecrow, rewind, blow, double or flip a lever, as number `at` says, at its moment if it has one. */
  | { type: Act; at: number; due?: number }
  /** Put a piece where number `at` says. */
  | { type: 'place'; at: number }
  /** Put pins here, through what has been drawn. */
  | { type: 'pin'; pins: Vec[] }
  /** Tip the board, as is said with number `at`. */
  | { type: 'tip'; at: number }
  /** Everything is in place. */
  | { type: 'letGo' }
  /** Rub out shape number `at` of the plan, which is number `drawn` on the board, once `due` physics steps have run. */
  | { type: 'rub'; at: number; drawn: number; due: number }
  /** The next shape is for after a flag that the hen has yet to get to. */
  | { type: 'watch' }
  /** The board is past the point where the plan works. With `flag` it is enough to go back to the last one. */
  | { type: 'restart'; flag?: true };

/** Close enough to a planned pin to count as that one. */
const SAME_PIN = 0.7;
/** After this long (s) without anything moving, nothing more will come of it. */
const GONE_STILL = 1;
/** This many steps late, the plan may no longer work on a board that is still moving. */
const TOO_LATE = 60;

export function todo(plan: Planned[], attempt: Attempt): Todo {
  if (attempt.flags) return nextWithFlags(plan, attempt);
  const { level, status, pins } = attempt;
  const left = plan.map((_, i) => i);
  const placed: number[] = [];
  for (const mark of marksOf(attempt)) {
    // In any order: three dabs can be done from right to left as well.
    const i = left.findIndex((k) => alike(plan[k], mark));
    // Until it all starts, what has been put in the wrong place can be put in another.
    const elsewhere = i < 0 && mark.place && status === 'ready' ? left.find((k) => plan[k].place) : undefined;
    if (elsewhere !== undefined) return doing(plan, elsewhere);
    // But what is shot needs everything that comes before it, and so does what is cut or whistled at, and the like.
    if (i < 0 || ((mark.pull || actOf(mark) || ((mark.stamp || mark.ends) && plan[left[i]].at > plan[left[0]].at)) && i > 0)) return { type: 'restart' };
    placed.push(...left.splice(i, 1));
  }
  if (attempt.eraser) return nextWithEraser(plan, attempt, left, placed.filter((k) => plan[k].points.length > 0));
  // Where the board is held for the player, all of it belongs there before they let go.
  const held = level.pins !== undefined || level.placing !== undefined;
  if (held && status !== 'ready') return { type: 'restart' };
  const free = pins.filter((pin) => !pin.built && !pin.of);
  const missing = plan.flatMap((p, i) => (left.includes(i) ? [] : p.pins)).filter((at) => {
    const i = free.findIndex((pin) => apart(level, pin.at, at) < SAME_PIN);
    if (i >= 0) free.splice(i, 1);
    return i < 0;
  });
  if (missing.length) return free.length ? { type: 'restart' } : { type: 'pin', pins: missing };
  const tip = nextTip(plan, attempt, Math.max(...placed));
  if (tip) return tip;
  // Once it has started, it is too late to say where.
  if (left.length && plan[left[0]].place && status !== 'ready') return { type: 'restart' };
  if (left.length) {
    const { wait } = plan[left[0]];
    if (wait === undefined || !placed.length) return doing(plan, left[0]);
    const due = Math.max(1, (attempt.inputs.at(-1)?.step ?? 0) + Math.round(wait * 60));
    // Ink that should have been there still may be gone by now.
    const gone = attempt.shapes.some((d) => d.gone && d.goes !== undefined && d.goes > due);
    // And what should have been there before an echo is too late once that has come.
    const echoed = (attempt.echoes?.last ?? 0) > due;
    if (gone || echoed || (attempt.steps > due + TOO_LATE && attempt.settledFor === 0)) return { type: 'restart' };
    return doing(plan, left[0], due);
  }
  return { type: held || status === 'ready' ? 'letGo' : 'restart' };
}

/** The board still has to be tipped after that shape, or null if that has been done, or there is no need to. */
function nextTip(plan: Planned[], { inputs, tilt, settledFor }: Attempt, at: number): Todo | null {
  const tips = plan[at]?.tips;
  if (!tips || !tilt) return null;
  // To which sides it went, one after the other.
  const sides = (angles: number[]) => {
    let side = 0;
    return angles.flatMap((to) => {
      const was = side;
      side = sideAfter(was, to, tilt.most);
      return side && side !== was ? side : [];
    });
  };
  const since = inputs.slice(inputs.findLastIndex((input) => input.type === 'shape') + 1);
  const done = sides([plan[at].lean ?? 0, ...since.flatMap((input) => (input.type === 'tip' ? input.to : []))]);
  const wanted = sides([plan[at].lean ?? 0, ...tips.map((t) => t.to)]);
  if (done.length > wanted.length || done.some((side, i) => side !== wanted[i])) return { type: 'restart' };
  if (done.length < wanted.length) return { type: 'tip', at };
  if (at < plan.length - 1) return null;
  return settledFor > GONE_STILL ? { type: 'restart' } : { type: 'tip', at };
}

/** Do what number `at` says, once `due` steps have run if it has to wait for its moment. */
function doing(plan: Planned[], at: number, due?: number): Todo {
  const { pull, place } = plan[at];
  if (pull && due === undefined) return { type: 'pull', at };
  if (place) return { type: 'place', at };
  return { type: actOf(plan[at]) ?? 'draw', at, ...(due !== undefined && { due }) };
}

/**
 * Every flag begins anew, on whatever is left of what came before. How she got there is of no interest any more, but a
 * shape that was drawn ahead of its flag doesn't have to be drawn again.
 */
function nextWithFlags(plan: Planned[], attempt: Attempt): Todo {
  const reached = attempt.flags!.reached;
  const before = attempt.inputs.slice(0, attempt.stops.at(-1)?.at ?? 0).filter(isMarked).length;
  let left = plan.map((_, i) => i).filter((i) => plan[i].flag >= reached);
  for (const [n, mark] of marksOf(attempt).entries()) {
    const i = left.find((k) => alike(plan[k], mark));
    if (i !== undefined) left = left.filter((k) => k !== i);
    else if (n >= before) return backToFlag(attempt);
  }
  if (!left.length) return backToFlag(attempt);
  if (plan[left[0]].flag <= reached) return doing(plan, left[0]);
  // Gone still without getting there.
  return attempt.settledFor > GONE_STILL ? backToFlag(attempt) : { type: 'watch' };
}

const backToFlag = (attempt: Attempt): Todo => (flagGoal(attempt) ? { type: 'restart', flag: true } : { type: 'restart' });

/**
 * With an eraser the order matters. `left` are the shapes of the plan that have yet to be drawn, and `placed` those
 * that have been, in the order the player drew them.
 */
function nextWithEraser(plan: Planned[], { shapes: drawn, inputs, steps, settledFor }: Attempt, left: number[], placed: number[]): Todo {
  const todo = plan
    .flatMap((p, at) => [{ at, time: p.at, rub: false }, ...(p.gone === undefined ? [] : [{ at, time: p.gone, rub: true }])])
    .sort((a, b) => a.time - b.time || Number(a.rub) - Number(b.rub));
  const done = ({ at, rub }: (typeof todo)[number]) => (rub ? Boolean(drawn[placed.indexOf(at)]?.rubbed) : !left.includes(at));
  const i = todo.findIndex((x) => !done(x));
  // Something went that was meant to stay, or before its time.
  const wrong = drawn.some((d, k) => d.rubbed && plan[placed[k]].gone === undefined) || todo.slice(i + 1).some((x) => x.rub && done(x));
  if (i < 0 || wrong) return { type: 'restart' };
  const next = todo[i];
  if (!next.rub && (!i || plan[next.at].wait === undefined)) return doing(plan, next.at);
  // Counted from the last thing that was done. The player will not have kept to the clock of the script.
  const since = next.time - (todo[i - 1]?.time ?? 0);
  const due = Math.max(1, (inputs.at(-1)?.step ?? 0) + Math.round(since * 60));
  if (steps > due + TOO_LATE && settledFor === 0) return { type: 'restart' };
  if (!next.rub) return doing(plan, next.at, due);
  return { type: 'rub', at: next.at, drawn: placed.indexOf(next.at), due };
}

/** What is left of the hint once the player has drawn, pinned or rubbed out something with the outline in view. */
export function afterInput(next: Todo): Step | null {
  if (next.type === 'draw' || isAct(next.type)) return 'due' in next && next.due !== undefined ? 'where' : 'more';
  if (next.type === 'pull' || next.type === 'place' || next.type === 'watch') return 'more';
  return next.type === 'pin' || next.type === 'rub' || next.type === 'tip' ? 'where' : null;
}

/** What to say along with the outline. */
export function sayWhere(level: LevelDef, plan: Planned[], next: Todo): string {
  switch (next.type) {
    case 'restart':
      return next.flag ? 'One way that works goes on from the last flag.' : level.placing ? `One way that works puts ${placedAs(level)} somewhere before letting go.` : 'One way that works starts from an empty board.';
    case 'watch':
      return 'Now watch. The next one is for when the flag is up.';
    case 'tip':
      return sayTips(plan[next.at].tips!);
    case 'letGo':
      return 'That is all of it. Now press Let\u00a0go.';
    case 'rub':
      return 'Now tap the marked shape to rub it out.';
    case 'pull':
      return 'Pull the slingshot back to the ring, then let go.';
    case 'cut':
      return 'Take the knife, then swipe along the dashes to cut through what is there.';
    case 'whistle':
      return 'Tap what is inside the ring to whistle at it.';
    case 'hop':
    case 'swap':
    case 'frost':
    case 'scare':
    case 'rewind':
    case 'gust':
    case 'clone':
    case 'flip':
      return ACT_WORDS[next.type].where;
    case 'place':
      return `Put ${placedAs(level)} inside the ring, then press Let\u00a0go.`;
    case 'pin':
      return next.pins.length > 1 ? 'Tap your shape inside each ring to pin it there.' : 'Tap your shape inside the ring to pin it there.';
    case 'draw': {
      const { points, ink, pins, stamp, lean } = plan[next.at];
      if (lean) return `Hold the board tipped to the ${sideOf(lean)}, and meanwhile ${points.length === 1 ? 'tap inside the ring' : 'draw along the dashes'}.`;
      const draw = stamp ? `put the ${stamp} where the dashes are, turned the same way` : points.length === 1 ? 'tap inside the ring' : scribbled(points) ? 'scribble along the dashes in one go' : 'draw along the dashes';
      const plain = level.inks && level.inks.length > 1 ? `Pick ${inkName(ink)}, then ${draw}.` : `${draw[0].toUpperCase()}${draw.slice(1)}.`;
      // Which way a motor turns is a matter of which way it is drawn.
      const say = penSaid(level, plan[next.at].pen, ink === 'motor' ? plain.replace('the dashes', `the dashes, ${drawnWay(points)}`) : plain);
      return pins.length ? `${say} The ${pins.length > 1 ? 'rings are' : 'ring is'} for ${pins.length > 1 ? 'pins' : 'a pin'}.` : say;
    }
  }
}

const sideOf = (to: number) => (to < 0 ? 'left' : 'right');

/** Now tip the board to the right for 2 seconds, to the left for 3 seconds, and then to the right and keep it there. */
function sayTips(tips: Array<{ after: number; to: number }>): string {
  const parts = tips.flatMap(({ after, to }, i) => {
    if (!to) return [];
    const until = tips[i + 1]?.after;
    const long = until === undefined ? ' and keep it there' : ` for about ${Math.max(1, Math.round(until - after))} ${Math.round(until - after) <= 1 ? 'second' : 'seconds'}`;
    return `to the ${sideOf(to)}${long}`;
  });
  return parts.length ? `Now tip the board ${parts.join(', then ')}.` : 'Now let the board come level again.';
}

/** Before that, while there is still something to wait for. */
export const WAIT_TO_RUB = 'Now wait. It all stops when it is time to rub the marked shape out.';
export const WAIT_TO_DRAW = 'Now wait. It all stops when it is time for the next one.';

export const WAIT_TO_ACT = 'Now wait. It all stops when the moment has come.';

/** And while there is nothing in the pouch yet. */
export const WAIT_TO_PULL = 'Now wait until something lies in the pouch of the slingshot.';

/**
 * What a hint says about the moves of the parts that came in together, a line each: along with the outline, as what comes next
 * ("Next comes ..."), and in place of the outline for those who can't see it.
 */
const ACT_WORDS: Record<Exclude<Act, 'cut' | 'whistle'>, { where: string; next: string; spoken: (mark: Planned) => string }> = {
  hop: { where: 'Tap the hen inside the ring to have her hop.', next: 'a hop', spoken: (m) => `Have the hen at ${place(m.hop!)} hop.` },
  swap: { where: 'Take the swap in hand, and tap what is in the one ring, then what is in the other. They change places.', next: 'a swap', spoken: (m) => `Take the swap in hand. Tap what is at ${place(m.swap!.a)}, then what is at ${place(m.swap!.b)}.` },
  frost: { where: 'Take the frost, then tap the pond inside the ring.', next: 'the frost', spoken: (m) => `Take the frost and tap the pond at ${place(m.frost!)}.` },
  scare: { where: 'Take the scarecrow and tap where the dashed one stands.', next: 'the scarecrow', spoken: (m) => `Put a scarecrow down at ${place(m.scare!)}.` },
  rewind: { where: 'Take the rewind, then tap what is inside the ring. It goes back to where it was three seconds before.', next: 'the rewind', spoken: (m) => `Take the rewind and tap what is at ${place(m.rewind!)}.` },
  gust: { where: 'Take the gust, then swipe along the arrow.', next: 'a gust', spoken: (m) => `Take the gust and swipe from ${place(m.gust!.at)} towards ${place(m.gust!.to)}.` },
  clone: { where: 'Take the double, then tap inside the ring. The second one comes on that side.', next: 'the double', spoken: (m) => `Take the double and tap what is at ${place(m.clone!)}.` },
  flip: { where: 'Tap the lever inside the ring to flip it.', next: 'the lever', spoken: (m) => `Flip the lever at ${place(m.flip!)}.` },
};

/** What to say when one shape is in place and another is to follow. `done` is what the player did last. */
export function sayMore(plan: Planned[], next: Todo, done?: Input['type']): string {
  if (next.type === 'cut' || next.type === 'whistle' || next.type === 'place') return `Good. Next comes ${next.type === 'cut' ? 'the knife' : next.type === 'whistle' ? 'the whistle' : 'something to put in its place'}.`;
  if (isAct(next.type)) return `Good. Next comes ${ACT_WORDS[next.type as keyof typeof ACT_WORDS].next}.`;
  if (done === 'place' || (done && isAct(done))) return 'Good. There is more to do after that.';
  if (done === 'tip') return 'That is the way. When that has done its work, there is another to draw.';
  if (done === 'rub') return 'That one is gone. Now there is another to draw.';
  if (next.type === 'pull') return done === 'shot' ? 'And off it goes. The slingshot has more to do after that.' : 'That one is in place. Now it is up to the slingshot.';
  if (done === 'shot') return 'And off it goes. Then there is something to draw.';
  if (next.type === 'watch') return 'That one is in place. More comes after the next flag.';
  const later = next.type === 'draw' && plan[next.at].later;
  if (later) return 'That one is in place. Then, a moment later, comes another.';
  return next.type === 'draw' && plan[next.at].stamp ? 'That one is in place. There is another to go.' : 'That one is in place. There is another to draw.';
}

/** The outline in words, for players who can't see it. */
export function describe(plan: Planned[], next: Todo): string {
  if (next.type === 'pin') return `Pin it at ${next.pins.map(place).join(', and at ')}.`;
  if (next.type === 'pull') {
    const { from, to } = plan[next.at].pull!;
    return `Pull the pouch from ${place(from)} back to ${place(to)}.`;
  }
  if (next.type === 'cut') {
    const { from, to } = plan[next.at].cut!;
    return `Take the knife and swipe from ${place(from)} to ${place(to)}.`;
  }
  if (next.type === 'whistle') return `Whistle at what is at ${place(plan[next.at].whistle!)}.`;
  if (next.type === 'place') return `Put it at ${place(plan[next.at].place!)}.`;
  if (next.type === 'hop' || next.type === 'swap' || next.type === 'frost' || next.type === 'scare' || next.type === 'rewind' || next.type === 'gust' || next.type === 'clone' || next.type === 'flip') return ACT_WORDS[next.type].spoken(plan[next.at]);
  if (next.type !== 'draw' && next.type !== 'rub') return '';
  const { points, pins, stamp } = plan[next.at];
  const pose = stamp && readStamp(points, [stamp]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const span = (v: number[], unit: string) => `${num(Math.min(...v))} to ${num(Math.max(...v))} metres ${unit}`;
  const area = `from ${span(xs, 'across')} and ${span(ys, 'up')}`;
  const closed = points.length > 3 && dist(points[0], points[points.length - 1]) < 0.3;
  const shape = pose
    ? `The ${pose.id} at ${[place(pose.at), turnText(pose.id, pose.turn)].filter(Boolean).join(', ')}.`
    : points.length === 1
      ? `A dot at ${place(points[0])}.`
      : scribbled(points)
        ? `A dense scribble, ${area}.`
        : closed && points.length > 6
          ? `A round loop, ${area}${plan[next.at].ink === 'motor' ? `, drawn ${wayOf(points) < 0 ? 'clockwise' : 'counter-clockwise'}` : ''}.`
          : `A line from ${points.map(place).join(', to ')}.`;
  if (next.type === 'rub') return `It was drawn here: ${shape[0].toLowerCase()}${shape.slice(1)}`;
  if (plan[next.at].pen && plan[next.at].pen !== 'normal' && !pose) return `With ${PEN_WORDS[plan[next.at].pen!]}: ${shape[0].toLowerCase()}${shape.slice(1)}${pins.length ? ` ${pins.length > 1 ? 'Pins' : 'A pin'} at ${pins.map(place).join(', and at ')}.` : ''}`;
  return `${shape}${pins.length ? ` ${pins.length > 1 ? 'Pins' : 'A pin'} at ${pins.map(place).join(', and at ')}.` : ''}`;
}

const inkName = (ink: Mark['ink']) => INK_CHOICES[ink].label.toLowerCase();
/** Where there is more than one pen, a hint says which to take. */
const PEN_WORDS = { normal: 'the usual pen', thin: 'the thin pen', thick: 'the thick pen' };
function penSaid(level: LevelDef, pen: Mark['pen'], say: string): string {
  if (!pen || !level.pens || level.pens.length < 2 || level.stamps) return say;
  return say.startsWith('Pick ') ? say.replace(', then ', ` and ${PEN_WORDS[pen]}, then `) : `Take ${PEN_WORDS[pen]}, then ${say[0].toLowerCase()}${say.slice(1)}`;
}
const num = (v: number) => String(Math.round(v * 10) / 10 + 0);
const place = ([x, y]: Vec) => `${num(x)} across and ${num(y)} up`;

/** Whether the note about it is less in the way at the bottom of the board than in its usual place at the top. */
export function noteBelow(points: Vec[], top: number): boolean {
  const ys = points.map((p) => p[1]);
  return top - Math.max(...ys) < Math.min(4, Math.min(...ys));
}

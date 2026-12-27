import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { WAIT_TO_ACT, WAIT_TO_DRAW, WAIT_TO_PULL, WAIT_TO_RUB, afterInput, askAgain, describe, noteBelow, planOf, sayMore, sayWhere, todo, type Planned, type Step } from '../game/hints';
import { isDaily } from '../game/daily/rows';
import type { Camera } from '../game/camera';
import type { Mark } from '../game/marks';
import type { Overlay } from '../game/render/theme';
import { BOARD_H, type LevelDef, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';

/** The solutions are of no use to a player who never asks, so they are fetched when a hint is first opened. */
const loadPlan = (level: LevelDef) =>
  (isDaily(level.id) ? import('../game/solutions/daily') : level.hole ? import('../fair/golf/solutions') : import('../game/solutions')).then(({ SOLUTIONS }) => (SOLUTIONS[level.id] ? planOf(level, SOLUTIONS[level.id]) : null));

export interface HintNote {
  text: string;
  /** Where the outline is, for those who can't see it. */
  spoken?: string;
  /** The button that leads on from here, if there is anywhere to go. */
  next?: { label: string; go: () => void };
  /** At the bottom of the board, so as not to cover the outline. */
  below?: boolean;
}

interface Options {
  /** Changes when the player draws or pins something, or takes it back. Letting a slingshot go counts as a shape here. */
  shapes: number;
  pins: number;
  rubs: number;
  /** How often the board has been tipped. */
  tips: number;
  /** Cuts and whistles so far, and where a piece has been put, if there is one to put somewhere. */
  acts: number;
  placed: string;
  /** Something lies in the pouch of a slingshot. */
  loaded: boolean;
  /** Flags that are up. */
  flags: number;
  /** The board has gone still without a win. */
  settled: boolean;
  overlayRef: RefObject<Overlay>;
  /** Whether there may be a known solution: not on levels that players made. */
  known: boolean;
  restart: () => void;
  toFlag: () => void;
  /** On a board taller than the screen: what looks at it, and how far up it does. */
  cameraRef: RefObject<Camera | null>;
  low: number;
}

/** What there is to see of an outline: a line, or where a slingshot is pulled from and to, and so on. */
function pointsOf(mark?: Mark): Vec[] {
  const stroke = mark?.pull ?? mark?.cut;
  const spot = mark?.whistle ?? mark?.place;
  return stroke ? [stroke.from, stroke.to] : spot ? [spot] : (mark?.points ?? []);
}

/** The hint button and what comes of it (see game/hints.ts). The outline goes to the painter by way of the overlay. */
export function useHint(attempt: Attempt, { shapes, pins, rubs, tips, acts, placed, loaded, flags, settled, overlayRef, known, restart, toFlag, cameraRef, low }: Options) {
  const { level, status } = attempt;
  const [step, setStep] = useState<Step | null>(null);
  /** The note gets out of the way when drawing starts. The outline stays until that shape has landed. */
  const [hushed, setHushed] = useState(false);
  const [plan, setPlan] = useState<Planned[] | null>(null);
  const [failed, setFailed] = useState(false);

  const wanted = known && step !== null && plan === null;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setFailed(false);
    loadPlan(level).then(
      (p) => live && (p ? setPlan(p) : setFailed(true)),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [wanted, level]);

  const next = useMemo(
    () => (plan && step && step !== 'words' ? todo(plan, attempt) : null),
    // Drawing changes the attempt from the inside, so what tells that apart is listed too.
    [plan, step, attempt, status, shapes, pins, rubs, tips, acts, placed, flags, settled],
  );

  const mark = useMemo<Mark | undefined>(() => {
    if (step !== 'where' || !plan || !next) return undefined;
    if (['draw', 'pull', 'cut', 'whistle', 'place'].includes(next.type) && 'at' in next) return plan[next.at];
    if (next.type === 'rub') return { points: [], ink: 'normal', pins: [], rub: next.drawn };
    return next.type === 'pin' ? { points: [], ink: 'normal', pins: next.pins } : undefined;
  }, [step, plan, next]);
  useEffect(() => {
    overlayRef.current.hint = mark;
    const ys = pointsOf(mark).map((p) => p[1]);
    if (!ys.length) return;
    cameraRef.current?.show(attempt, Math.min(...ys), Math.max(...ys));
  }, [mark, attempt, overlayRef, cameraRef]);

  // Some things are a matter of the right moment, so that is where it all stops.
  const due = (step === 'where' && next && 'due' in next && next.due) || Infinity;
  useEffect(() => {
    attempt.holdAt = due;
  }, [attempt, due]);

  // A won level needs no more hints, and its replay even less.
  useEffect(() => {
    if (status === 'won') setStep(null);
  }, [status]);

  // They let go before the rest was in, so the offer to show it comes too late.
  useEffect(() => {
    if (step === 'more' && next?.type === 'restart') setStep(null);
  }, [step, next]);

  // Something has been drawn or pinned, or taken back.
  const before = useRef({ shapes, pins, rubs, tips, acts, placed });
  useEffect(() => {
    const was = before.current;
    before.current = { shapes, pins, rubs, tips, acts, placed };
    if (shapes < was.shapes || pins < was.pins || rubs < was.rubs || acts < was.acts || (was.placed && !placed)) {
      if (step === 'more') setStep('where');
    } else if (step === 'where' && plan && (shapes > was.shapes || pins > was.pins || rubs > was.rubs || tips > was.tips || acts > was.acts || (placed && placed !== was.placed))) {
      const now = todo(plan, attempt);
      const then = afterInput(now);
      setStep(then);
      // What to do with a pin is in the board's own note already.
      setHushed(then === 'where' && now.type === 'pin');
    }
  }, [shapes, pins, rubs, tips, acts, placed, step, plan, attempt]);

  const ask = useCallback(() => {
    if (attempt.playback || attempt.status === 'won' || attempt.status === 'lost') return;
    const to = askAgain(step, known);
    setStep(to);
    setHushed(false);
    // Nobody can study an outline and keep an eye on the hens. As after an undo, the next shape sets it all going again.
    // Only what has its moment has to get there first, and so does what is on its way into a slingshot.
    const now = to === 'where' && attempt.status === 'running' && plan ? todo(plan, attempt) : null;
    // And at a flag she is only coming to rest, and might be held just where the next line goes.
    const atFlag = attempt.stops.at(-1)?.at === attempt.inputs.length;
    if (!atFlag && (((now?.type === 'draw' || now?.type === 'cut' || now?.type === 'whistle') && now.due === undefined) || (now?.type === 'pull' && loaded))) attempt.waiting = true;
  }, [step, known, attempt, plan, loaded]);

  const close = useCallback(() => setStep(null), []);
  const hush = useCallback(() => {
    setHushed(true);
    setStep((s) => (s === 'where' ? s : null));
  }, []);

  const last = attempt.inputs.at(-1)?.type;
  let note: HintNote | null = null;
  if (step !== null && !hushed) {
    const show = { label: 'Show me where', go: ask };
    if (step === 'words') note = { text: level.hint, next: known ? show : undefined };
    else if (!plan || !next) note = { text: failed ? 'That could not be fetched. Try again when you are online.' : 'One moment\u2026' };
    else if (step === 'more') note = { text: sayMore(plan, next, last === 'rub' || last === 'shot' || last === 'tip' || last === 'cut' || last === 'whistle' || last === 'place' ? last : undefined), next: show };
    else {
      const placed = pointsOf(mark);
      note = {
        text:
          due < Infinity && !attempt.waiting
            ? next.type === 'rub' ? WAIT_TO_RUB : next.type === 'draw' ? WAIT_TO_DRAW : WAIT_TO_ACT
            : next.type === 'pull' && !loaded
            ? WAIT_TO_PULL
            : `${attempt.waiting ? 'Everything waits for you. ' : ''}${sayWhere(level, plan, next)}`,
        spoken: describe(plan, next),
        next: next.type !== 'restart' ? undefined : next.flag ? { label: 'Go back and show me', go: toFlag } : { label: 'Restart and show me', go: restart },
        below: placed.length > 0 && noteBelow(placed.map(([x, y]) => [x, y - low]), BOARD_H),
      };
    }
  }

  return { on: step !== null, note, ask, close, hush, stamp: mark?.stamp };
}

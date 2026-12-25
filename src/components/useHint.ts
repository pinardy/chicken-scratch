import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { WAIT_TO_PULL, WAIT_TO_RUB, afterInput, askAgain, describe, noteBelow, planOf, sayMore, sayWhere, todo, type Planned, type Step } from '../game/hints';
import { isDaily } from '../game/daily/rows';
import type { Mark } from '../game/marks';
import type { Overlay } from '../game/render/theme';
import { BOARD_H, type LevelDef } from '../game/types';
import type { Attempt } from '../game/undo';

/** The solutions are of no use to a player who never asks, so they are fetched when a hint is first opened. */
const loadPlan = (level: LevelDef) =>
  (isDaily(level.id) ? import('../game/solutions/daily') : import('../game/solutions')).then(({ SOLUTIONS }) => (SOLUTIONS[level.id] ? planOf(level, SOLUTIONS[level.id]) : null));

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
  /** Something lies in the pouch of a slingshot. */
  loaded: boolean;
  overlayRef: RefObject<Overlay>;
  /** Whether there may be a known solution: not on levels that players made. */
  known: boolean;
  restart: () => void;
}

/** The hint button and what comes of it (see game/hints.ts). The outline goes to the painter by way of the overlay. */
export function useHint(attempt: Attempt, { shapes, pins, rubs, loaded, overlayRef, known, restart }: Options) {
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
    [plan, step, attempt, status, shapes, pins, rubs],
  );

  const mark = useMemo<Mark | undefined>(() => {
    if (step !== 'where' || !plan || !next) return undefined;
    if (next.type === 'draw' || next.type === 'pull') return plan[next.at];
    if (next.type === 'rub') return { points: [], ink: 'normal', pins: [], rub: next.drawn };
    return next.type === 'pin' ? { points: [], ink: 'normal', pins: next.pins } : undefined;
  }, [step, plan, next]);
  useEffect(() => {
    overlayRef.current.hint = mark;
  }, [mark, overlayRef]);

  // Rubbing out is a matter of the right moment, so that is where it all stops.
  const due = step === 'where' && next?.type === 'rub' ? next.due : Infinity;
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
  const before = useRef({ shapes, pins, rubs });
  useEffect(() => {
    const was = before.current;
    before.current = { shapes, pins, rubs };
    if (shapes < was.shapes || pins < was.pins || rubs < was.rubs) {
      if (step === 'more') setStep('where');
    } else if (step === 'where' && plan && (shapes > was.shapes || pins > was.pins || rubs > was.rubs)) {
      const now = todo(plan, attempt);
      const then = afterInput(now);
      setStep(then);
      // What to do with a pin is in the board's own note already.
      setHushed(then === 'where' && now.type !== 'rub');
    }
  }, [shapes, pins, rubs, step, plan, attempt]);

  const ask = useCallback(() => {
    if (attempt.playback || attempt.status === 'won' || attempt.status === 'lost') return;
    const to = askAgain(step, known);
    setStep(to);
    setHushed(false);
    // Nobody can study an outline and keep an eye on the hens. As after an undo, the next shape sets it all going again.
    // Only what is on its way into a slingshot has to get there first.
    const then = to === 'where' && attempt.status === 'running' && plan ? todo(plan, attempt).type : null;
    if (then === 'draw' || (then === 'pull' && loaded)) attempt.waiting = true;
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
    else if (step === 'more') note = { text: sayMore(plan, next, last === 'rub' || last === 'shot' ? last : undefined), next: show };
    else {
      note = {
        text:
          next.type === 'rub' && !attempt.waiting
            ? WAIT_TO_RUB
            : next.type === 'pull' && !loaded
            ? WAIT_TO_PULL
            : `${attempt.waiting ? 'Everything waits for you. ' : ''}${sayWhere(level, plan, next)}`,
        spoken: describe(plan, next),
        next: next.type === 'restart' ? { label: 'Restart and show me', go: restart } : undefined,
        below: mark && (mark.pull ? noteBelow([mark.pull.from, mark.pull.to], BOARD_H) : mark.points.length > 0 && noteBelow(mark.points, BOARD_H)),
      };
    }
  }

  return { on: step !== null, note, ask, close, hush };
}

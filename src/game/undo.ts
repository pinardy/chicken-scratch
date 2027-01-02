import { Game, PIN_REACH, type DrawnShape, type PinAim, type PinResult } from './engine';
import type { Pull } from './sling';
import type { InkChoice, PenId, StampId, Vec } from './types';

/**
 * Undo, by playing the attempt again from the start and stopping just short of the last thing the player did.
 *
 * The engine always does the same thing with the same inputs, so an attempt is fully described by its level and
 * the inputs with the step each came at. That holds for every mechanic, without any of them knowing about undo,
 * as long as all of an attempt's state lives in its Game.
 */

interface Moment {
  /** How many steps the attempt had run when it came. */
  step: number;
  /** The ink that was picked just then. */
  picked: InkChoice;
}

export type Input = Moment &
  (
    | {
        type: 'shape';
        /** The line as it went into the engine, after everything that stopped or bent it. */
        points: Vec[];
        /** Its ink, how much of it, and what it cost where there is a limit. */
        ink: InkChoice;
        length: number;
        cost: number;
        /** Which ready-made shape it is, on levels with those. */
        stamp?: StampId;
        /** The pen it was drawn with, on levels with `pens`. */
        pen?: PenId;
      }
    | { type: 'start' }
    /** Not something the player sees happen: the press that a pin belongs to. The shape may move on before the release. */
    | { type: 'aim'; at: Vec; reach: number }
    | { type: 'pin'; aim: Input }
    /** A drawn shape rubbed out, by its number. Where it was aimed at doesn't matter, as it goes wherever it is by then. */
    | { type: 'rub'; shape: number }
    /** A slingshot let go. */
    | { type: 'shot'; pull: Pull }
    /** What has been drawn cut through, from here to there. */
    | { type: 'cut'; from: Vec; to: Vec }
    /** Whatever was there told to hold still for a while. */
    | { type: 'whistle'; at: Vec }
    /** The piece that the player may put somewhere (see `placing`) put there. */
    | { type: 'place'; at: Vec }
    /** Whoever was there told to hop. */
    | { type: 'hop'; at: Vec }
    /** What was at the one place and what was at the other made to change places. */
    | { type: 'swap'; a: Vec; b: Vec }
    /** The pond that was there frozen. */
    | { type: 'frost'; at: Vec }
    /** A scarecrow put down there. */
    | { type: 'scare'; at: Vec }
    /** What was there went back to where it had been. */
    | { type: 'rewind'; at: Vec }
    /** The wind blew from there, that way. */
    | { type: 'gust'; at: Vec; to: Vec }
    /** What was there got a twin. */
    | { type: 'clone'; at: Vec }
    /** The lever that was there changed over. */
    | { type: 'flip'; at: Vec }
    /** From here on the player has the board tipped this far. Undo takes no notice of these: they go along with the shape before them. */
    | { type: 'tip'; to: number }
  );

/** What undo would take back. */
export type Undoable = Exclude<Input['type'], 'aim' | 'tip'>;

/** A moment to go back to: just before input number `at`, which may be yet to come, once this many steps have run. */
interface Goal {
  at: number;
  step: number;
}

/** A flag that went up (see flags.ts): how many inputs there had been, and after which step. */
interface Stop extends Goal {
  /** The step after which it was quiet on the board, if that was before the player did anything else. */
  calm?: number;
}

/** A new angle is noted at most once in this many steps. A phone in the hand is never quite still, and its sensor has 60 readings a second. */
export const TIP_GAP = 6;

/** One attempt that remembers how it came about. */
export class Attempt extends Game {
  readonly inputs: Input[] = [];
  /** Physics steps so far. */
  steps = 0;
  /**
   * Held still after an undo that landed in the middle of something, so that the player gets to look before it
   * all moves on. The next shape lets go, or on levels with pins, where there may be more to do first, start().
   */
  waiting = false;
  /** For a hint that is about a moment: hold everything still as soon as this many steps have run. */
  holdAt = Infinity;
  /** One for each flag that is up, in the order they went up. */
  readonly stops: Stop[] = [];

  /**
   * How far the player has it tipped right now, by the buttons or the phone. The board hears of it when it next moves, and only
   * what it has heard is an input. So this isn't part of the attempt: whoever swaps in another one has to tell that as well.
   */
  private askedTip = 0;
  private tippedAt = -Infinity;

  /** Every aim taken, with the input it would be, and how many came before it. */
  private readonly aims = new Map<PinAim, { input: Input; after: number }>();

  /** True for a replay (playback.ts), which counts for nothing and can't be played on. */
  get playback(): boolean {
    return false;
  }

  // ------------------------------------------------------------ recording

  override step(): void {
    if (this.waiting) return;
    if (this.status === 'ready') return super.step();
    if (this.steps - this.tippedAt >= TIP_GAP) this.noteTip();
    this.steps++;
    super.step();
    if (this.flags) this.noteStops(this.flags.reached);
    if (this.steps < this.holdAt) return;
    this.holdAt = Infinity;
    this.waiting = this.status === 'running';
  }

  private noteStops(reached: number): void {
    const { stops, inputs, steps } = this;
    while (stops.length < reached) stops.push({ at: inputs.length, step: steps });
    const last = stops.at(-1);
    if (last && last.calm === undefined && last.at === inputs.length && this.settledFor > 0) last.calm = steps;
  }

  override advance(dt: number): void {
    // Shown exactly where it is, not somewhere between the last two steps.
    if (this.waiting) this.alpha = 1;
    else super.advance(dt);
  }

  override isMoving(): boolean {
    return !this.waiting && super.isMoving();
  }

  override endStroke(): boolean {
    const { stroke, strokeInk, strokePen, ink: length } = this;
    const cost = this.pot?.pending ?? 0;
    if (!super.endStroke()) return false;
    this.inputs.push({ type: 'shape', ...this.now(), points: stroke!, ink: strokeInk, length, cost, ...(this.stamps && { stamp: this.stamps.used.at(-1) }), ...(this.level.pens && { pen: strokePen }) });
    if (!this.level.pins) this.waiting = false;
    return true;
  }

  override start(): boolean {
    if (this.waiting) {
      this.waiting = false;
      return true;
    }
    if (!super.start()) return false;
    this.inputs.push({ type: 'start', ...this.now() });
    return true;
  }

  override aimPin(p: Vec, reach = PIN_REACH): PinAim | null {
    const aim = super.aimPin(p, reach);
    if (aim) this.aims.set(aim, { input: { type: 'aim', ...this.now(), at: p, reach }, after: this.inputs.length });
    return aim;
  }

  override togglePin(aim: PinAim): PinResult {
    const done = super.togglePin(aim);
    const taken = this.aims.get(aim);
    if (taken && (done === 'pinned' || done === 'unpinned')) {
      if (!this.inputs.includes(taken.input)) {
        this.inputs.splice(taken.after, 0, taken.input);
        for (const stop of this.stops) if (stop.at > taken.after) stop.at++;
      }
      this.inputs.push({ type: 'pin', ...this.now(), aim: taken.input });
    }
    return done;
  }

  override rubOut(shape: DrawnShape): boolean {
    if (!super.rubOut(shape)) return false;
    this.inputs.push({ type: 'rub', ...this.now(), shape: this.drawn.indexOf(shape) });
    this.waiting = false;
    return true;
  }

  override shoot(pull: Pull): boolean {
    if (!super.shoot(pull)) return false;
    this.inputs.push({ type: 'shot', ...this.now(), pull });
    this.waiting = false;
    return true;
  }

  override cut(from: Vec, to: Vec): boolean {
    if (!super.cut(from, to)) return false;
    this.inputs.push({ type: 'cut', ...this.now(), from, to });
    this.waiting = false;
    return true;
  }

  override whistle(at: Vec): boolean {
    if (!super.whistle(at)) return false;
    this.inputs.push({ type: 'whistle', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override place(at: Vec): boolean {
    if (!super.place(at)) return false;
    // Where it ended up is as good as where it was wanted, and says more to a hint.
    at = this.placing?.at ?? at;
    // They can move it about for as long as they like before it all starts, and only the last place counts.
    const last = this.inputs.findLastIndex((input) => input.type !== 'tip');
    if (this.status === 'ready' && this.inputs[last]?.type === 'place') this.inputs.splice(last, 1);
    this.inputs.push({ type: 'place', ...this.now(), at });
    return true;
  }

  override hop(at: Vec): boolean {
    if (!super.hop(at)) return false;
    this.inputs.push({ type: 'hop', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override swap(a: Vec, b: Vec): boolean {
    if (!super.swap(a, b)) return false;
    this.inputs.push({ type: 'swap', ...this.now(), a, b });
    this.waiting = false;
    return true;
  }

  override frost(at: Vec): boolean {
    if (!super.frost(at)) return false;
    // Anywhere on a pond comes to the same, and one place for it says more to a hint.
    at = this.frosts?.spot ?? at;
    this.inputs.push({ type: 'frost', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override scare(at: Vec): boolean {
    if (!super.scare(at)) return false;
    this.inputs.push({ type: 'scare', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override rewind(at: Vec): boolean {
    if (!super.rewind(at)) return false;
    this.inputs.push({ type: 'rewind', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override gust(at: Vec, to: Vec): boolean {
    if (!super.gust(at, to)) return false;
    this.inputs.push({ type: 'gust', ...this.now(), at, to });
    this.waiting = false;
    return true;
  }

  override clone(at: Vec): boolean {
    if (!super.clone(at)) return false;
    this.inputs.push({ type: 'clone', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override flip(at: Vec): boolean {
    if (!super.flip(at)) return false;
    this.inputs.push({ type: 'flip', ...this.now(), at });
    this.waiting = false;
    return true;
  }

  override tip(angle: number): boolean {
    if (!this.tilt || this.playback || this.status === 'won' || this.status === 'lost') return false;
    this.askedTip = this.tilt.within(angle);
    // There are no steps yet to wait for.
    if (this.status === 'ready') this.noteTip();
    return true;
  }

  private noteTip(): void {
    const { inputs, askedTip } = this;
    if (askedTip === (this.tilt?.target ?? 0) || !super.tip(askedTip)) return;
    this.tippedAt = this.steps;
    // While nothing moves they can tip it to and fro for as long as they like, and only the last of it counts.
    if (this.status === 'ready' && inputs.at(-1)?.type === 'tip') inputs.pop();
    inputs.push({ type: 'tip', ...this.now(), to: askedTip });
  }

  private now(): Moment {
    return { step: this.steps, picked: this.inkPick };
  }

  // ------------------------------------------------------------ replaying

  /** Do what `input` did. This attempt has to be exactly where the recorded one was. */
  protected repeat(input: Input): void {
    this.inkPick = input.picked;
    switch (input.type) {
      case 'shape':
        this.stroke = input.points;
        this.strokeInk = input.ink;
        this.strokePen = input.pen ?? 'normal';
        this.ink = input.length;
        if (this.pot) this.pot.pending = input.cost;
        super.endStroke();
        break;
      case 'start':
        super.start();
        break;
      case 'aim': {
        const aim = super.aimPin(input.at, input.reach);
        if (aim) this.aims.set(aim, { input, after: this.inputs.length });
        break;
      }
      case 'pin':
        for (const [aim, { input: taken }] of this.aims) if (taken === input.aim) super.togglePin(aim);
        break;
      case 'rub':
        super.rubOut(this.drawn[input.shape]);
        break;
      case 'shot':
        super.shoot(input.pull);
        break;
      case 'cut':
        super.cut(input.from, input.to);
        break;
      case 'whistle':
        super.whistle(input.at);
        break;
      case 'place':
        super.place(input.at);
        break;
      case 'hop':
        super.hop(input.at);
        break;
      case 'swap':
        super.swap(input.a, input.b);
        break;
      case 'frost':
        super.frost(input.at);
        break;
      case 'scare':
        super.scare(input.at);
        break;
      case 'rewind':
        super.rewind(input.at);
        break;
      case 'gust':
        super.gust(input.at, input.to);
        break;
      case 'clone':
        super.clone(input.at);
        break;
      case 'flip':
        super.flip(input.at);
        break;
      case 'tip':
        this.askedTip = input.to;
        this.tippedAt = this.steps;
        super.tip(input.to);
    }
    // The very same record, so that it can be told whether two attempts share a past.
    this.inputs.push(input);
  }

  /** True if carrying on from here can lead to that moment of `then`. */
  leadsTo(then: Attempt, { at, step }: Goal): boolean {
    if (this.level !== then.level || at > then.inputs.length || this.inputs.length > at || this.steps > step) return false;
    return this.inputs.every((input, i) => input === then.inputs[i]);
  }

  /** Follow in another attempt's footsteps to that moment. False if time ran out on the way. */
  follow(then: Attempt, { at, step }: Goal, until = Infinity): boolean {
    for (;;) {
      const next = this.inputs.length < at ? then.inputs[this.inputs.length] : undefined;
      if (next?.step === this.steps) this.repeat(next);
      else if (this.steps >= step) break;
      else {
        this.step();
        if (performance.now() > until) return false;
      }
    }
    this.inkPick = then.inputs[at]?.picked ?? then.inkPick;
    // The pen stays the one they have in hand now.
    this.penPick = then.penPick;
    return true;
  }
}

/** The place in `inputs` of each thing that can be taken back, latest first. */
function undoable({ inputs, status, playback }: Attempt): number[] {
  if (status === 'won' || playback) return [];
  return inputs.flatMap((input, i) => (input.type === 'aim' || input.type === 'tip' ? [] : i)).reverse();
}

/** What undo would take back now, if there is anything. */
export function lastInput(attempt: Attempt): Undoable | null {
  const [at] = undoable(attempt);
  return at === undefined ? null : (attempt.inputs[at].type as Undoable);
}

/**
 * Where "back to the last flag" goes: to when the board had come to rest there, or if that never was, to just before the
 * player's next move. Null if there is no flag up yet, or nothing has happened since.
 */
export function flagGoal({ stops, inputs, status, playback }: Attempt): Goal | null {
  const last = stops.at(-1);
  if (!last || status === 'won' || playback || (status !== 'lost' && inputs.length === last.at)) return null;
  return { at: last.at, step: last.calm ?? inputs[last.at]?.step ?? last.step };
}

/** This many undos in a row are kept ready. */
const READY = 3;

/**
 * Takes things back. A long attempt on a busy board can take a slow phone seconds to play again, so the moments
 * the next few undos would go to are worked out ahead of time, a little per frame, by attempts that trail behind.
 */
export class Rewinder {
  private trail: Array<{ goal: Goal; attempt: Attempt }> = [];

  /** Get ready for the next undos, and for going back to the last flag, stopping at `until`. Returns true once there is nothing left to do. */
  prepare(now: Attempt, until = Infinity): boolean {
    const wanted = this.wanted(now);
    this.trail = this.trail.filter((t) => t.attempt.leadsTo(now, t.goal) || wanted.some((goal) => t.attempt.leadsTo(now, goal)));
    return wanted.every((goal) => this.reach(now, goal, wanted, until));
  }

  /**
   * The attempt as it was just before the last thing the player did, ready to be played on. Null if there is no
   * such thing, or if it couldn't be reached by `until`; then ask again, and it goes on from where it got to.
   */
  undo(now: Attempt, until = Infinity): Attempt | null {
    const at = undoable(now)[0];
    return at === undefined ? null : this.take(now, { at, step: now.inputs[at].step }, until);
  }

  /** The same for the attempt as it was at the last flag. */
  toFlag(now: Attempt, until = Infinity): Attempt | null {
    const goal = flagGoal(now);
    return goal && this.take(now, goal, until);
  }

  /** Every moment to have ready. */
  private wanted(now: Attempt): Goal[] {
    const flag = flagGoal(now);
    const undos = undoable(now).slice(0, READY).map((at) => ({ at, step: now.inputs[at].step }));
    return flag && !undos.some((goal) => same(goal, flag)) ? [...undos, flag] : undos;
  }

  private take(now: Attempt, goal: Goal, until: number): Attempt | null {
    if (!this.reach(now, goal, this.wanted(now), until)) return null;
    const { attempt } = this.trail.splice(this.trail.findIndex((t) => same(t.goal, goal)), 1)[0];
    // Only a board in motion needs holding. On a still one there is nothing to miss.
    attempt.waiting = attempt.status === 'running' && (attempt.settledFor === 0 || attempt.restless);
    return attempt;
  }

  private reach(now: Attempt, goal: Goal, wanted: Goal[], until: number): boolean {
    const leads = (t: { attempt: Attempt }) => t.attempt.leadsTo(now, goal);
    let t = this.trail.find((x) => same(x.goal, goal) && leads(x));
    if (!t) {
      // One that is no longer wanted where it was has a head start.
      const idle = this.trail.filter((x) => !wanted.some((w) => same(w, x.goal)) && leads(x)).sort((a, b) => b.attempt.steps - a.attempt.steps);
      t = idle[0];
      if (t) t.goal = goal;
      else this.trail.push((t = { goal, attempt: new Attempt(now.level) }));
    }
    return t.attempt.follow(now, goal, until);
  }
}

const same = (a: Goal, b: Goal) => a.at === b.at && a.step === b.step;

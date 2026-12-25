import { Game, PIN_REACH, type DrawnShape, type PinAim, type PinResult } from './engine';
import type { Pull } from './sling';
import type { InkChoice, Vec } from './types';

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
      }
    | { type: 'start' }
    /** Not something the player sees happen: the press that a pin belongs to. The shape may move on before the release. */
    | { type: 'aim'; at: Vec; reach: number }
    | { type: 'pin'; aim: Input }
    /** A drawn shape rubbed out, by its number. Where it was aimed at doesn't matter, as it goes wherever it is by then. */
    | { type: 'rub'; shape: number }
    /** A slingshot let go. */
    | { type: 'shot'; pull: Pull }
  );

/** What undo would take back. */
export type Undoable = Exclude<Input['type'], 'aim'>;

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

  /** Every aim taken, with the input it would be, and how many came before it. */
  private readonly aims = new Map<PinAim, { input: Input; after: number }>();

  /** True for a replay (playback.ts), which counts for nothing and can't be played on. */
  get playback(): boolean {
    return false;
  }

  // ------------------------------------------------------------ recording

  override step(): void {
    if (this.waiting || this.status === 'ready') return;
    this.steps++;
    super.step();
    if (this.steps < this.holdAt) return;
    this.holdAt = Infinity;
    this.waiting = this.status === 'running';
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
    const { stroke, strokeInk, ink: length } = this;
    const cost = this.pot?.pending ?? 0;
    if (!super.endStroke()) return false;
    this.inputs.push({ type: 'shape', ...this.now(), points: stroke!, ink: strokeInk, length, cost });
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
      if (!this.inputs.includes(taken.input)) this.inputs.splice(taken.after, 0, taken.input);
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
    }
    // The very same record, so that it can be told whether two attempts share a past.
    this.inputs.push(input);
  }

  /** True if carrying on from here can lead to the moment just before `then.inputs[at]`. */
  leadsTo(then: Attempt, at: number): boolean {
    const goal = then.inputs[at];
    if (!goal || this.level !== then.level || this.inputs.length > at || this.steps > goal.step) return false;
    return this.inputs.every((input, i) => input === then.inputs[i]);
  }

  /** Follow in another attempt's footsteps to just before its input number `at`. False if time ran out on the way. */
  follow(then: Attempt, at: number, until = Infinity): boolean {
    const goal = then.inputs[at];
    for (;;) {
      const next = then.inputs[this.inputs.length];
      if (next.step === this.steps) {
        if (next === goal) break;
        this.repeat(next);
      } else {
        this.step();
        if (performance.now() > until) return false;
      }
    }
    this.inkPick = goal.picked;
    return true;
  }
}

/** The place in `inputs` of each thing that can be taken back, latest first. */
function undoable({ inputs, status, playback }: Attempt): number[] {
  if (status === 'won' || playback) return [];
  return inputs.flatMap((input, i) => (input.type === 'aim' ? [] : i)).reverse();
}

/** What undo would take back now, if there is anything. */
export function lastInput(attempt: Attempt): Undoable | null {
  const [at] = undoable(attempt);
  return at === undefined ? null : (attempt.inputs[at].type as Undoable);
}

/** This many undos in a row are kept ready. */
const READY = 3;

/**
 * Takes things back. A long attempt on a busy board can take a slow phone seconds to play again, so the moments
 * the next few undos would go to are worked out ahead of time, a little per frame, by attempts that trail behind.
 */
export class Rewinder {
  private trail: Array<{ at: number; attempt: Attempt }> = [];

  /** Get ready for the next undos, stopping at `until`. Returns true once there is nothing left to do. */
  prepare(now: Attempt, until = Infinity): boolean {
    const wanted = undoable(now).slice(0, READY);
    this.trail = this.trail.filter((t) => t.attempt.leadsTo(now, t.at) || wanted.some((at) => t.attempt.leadsTo(now, at)));
    return wanted.every((at) => this.reach(now, at, wanted, until));
  }

  /**
   * The attempt as it was just before the last thing the player did, ready to be played on. Null if there is no
   * such thing, or if it couldn't be reached by `until`; then ask again, and it goes on from where it got to.
   */
  undo(now: Attempt, until = Infinity): Attempt | null {
    const [at, ...rest] = undoable(now).slice(0, READY);
    if (at === undefined || !this.reach(now, at, [at, ...rest], until)) return null;
    const { attempt } = this.trail.splice(this.trail.findIndex((t) => t.at === at), 1)[0];
    // Only a board in motion needs holding. On a still one there is nothing to miss.
    attempt.waiting = attempt.status === 'running' && (attempt.settledFor === 0 || attempt.restless);
    return attempt;
  }

  private reach(now: Attempt, at: number, wanted: number[], until: number): boolean {
    const leads = (t: { attempt: Attempt }) => t.attempt.leadsTo(now, at);
    let t = this.trail.find((x) => x.at === at && leads(x));
    if (!t) {
      // One that is no longer wanted where it was has a head start.
      const idle = this.trail.filter((x) => !wanted.includes(x.at) && leads(x)).sort((a, b) => b.attempt.steps - a.attempt.steps);
      t = idle[0];
      if (t) t.at = at;
      else this.trail.push((t = { at, attempt: new Attempt(now.level) }));
    }
    return t.attempt.follow(now, at, until);
  }
}

import type { DrawnShape, Game, PinAim, PinResult } from './engine';
import { dist, lerp, pathLength } from './geometry';
import type { Pull } from './sling';
import type { StampPose } from './stamps';
import type { Vec } from './types';
import { Attempt, type Input, type Undoable } from './undo';

/** All of these are in steps of 1/60 s. How long a line takes to appear: a bit longer for a longer one. */
const PEN_LEAST = 20;
const PEN_PER_METRE = 4;
const PEN_MOST = 70;
/** How long a slingshot is pulled back. */
const PULL = 40;
/** How long a shape is gone over with the eraser before it goes. */
const RUB = 26;
/** How long the knife takes to go from one end of a cut to the other. */
const CUT = 20;
/** From one thing the player did to the next, at the very least. In the attempt itself they may have come at once. */
const BREATH = 18;
/** A look at the untouched board before anything happens. */
const LEAD_IN = 30;
/** While nothing has moved for a second and the next shape is a while off, time goes this much faster. */
const SKIM = 10;

type ShapeInput = Extract<Input, { type: 'shape' }>;

/** How long drawing a line again takes. */
export const penTime = (line: Vec[]) => Math.round(Math.min(PEN_LEAST + PEN_PER_METRE * pathLength(line), PEN_MOST));

/**
 * An attempt that plays itself, going by the inputs of another: the replay of a win. The board does exactly what
 * it did, so it ends the same way. The time a player took over things while the board stood still is not in
 * there; each shape is drawn quickly before it lands, and where that takes a moment the board waits for it.
 *
 * Nothing the player does gets through to it. It counts for nothing and there is nothing in it to undo.
 */
export class Playback extends Attempt {
  /** Steps since the last thing that was done. */
  private beat = BREATH - LEAD_IN;
  /** Steps spent on the line that is being drawn, the shape that is being rubbed out, the cut that is being made or the slingshot that is being pulled. */
  private pen = 0;
  /** The point of that line which the pen has yet to reach. */
  private nib = 0;
  /** The board stands still, for the pen or for effect. */
  private paused = true;

  constructor(
    /** The attempt to show. It is left as it is. */
    readonly then: Attempt,
    /** Told about everything that is done again, as it happens. */
    private readonly onInput?: (what: Undoable, game: Playback) => void,
    /** For people who prefer less motion: lines appear all at once. */
    private readonly calm = false,
  ) {
    super(then.level);
  }

  override get playback(): boolean {
    return true;
  }

  override advance(dt: number): void {
    super.advance(dt);
    // Shown exactly where it is, as after an undo.
    if (this.paused) this.alpha = 1;
  }

  override isMoving(): boolean {
    return !this.paused && super.isMoving();
  }

  override step(): void {
    this.beat++;
    this.paused = !this.keepUp();
    if (this.paused) return;
    // The line on show is only for show. A rope in the making would feel its way around the board.
    const { stroke } = this;
    this.stroke = null;
    super.step();
    for (let i = 1; i < SKIM && this.dull; i++) super.step();
    this.stroke = stroke;
  }

  /** Do whatever is due. False if the board has to wait for it. */
  private keepUp(): boolean {
    for (;;) {
      const next = this.next;
      if (!next) return true;
      const left = next.step - this.steps;
      if (next.type === 'aim' || next.type === 'tip') {
        if (left > 0) return true;
      } else if (next.type === 'shape') {
        if (this.beat >= BREATH && left <= penTime(next.points)) this.draw(next);
        if (left > 0) return true;
        if (this.pen < penTime(next.points)) return false;
      } else if (next.type === 'rub') {
        // It begins a little early, like drawing, so that it need not hold up the board.
        if (this.beat >= BREATH && left <= RUB && this.pen < RUB) this.pen++;
        if (left > 0) return true;
        if (this.pen < RUB) return false;
      } else if (next.type === 'cut') {
        if (this.beat >= BREATH && left <= CUT && this.pen < CUT) this.pen++;
        if (left > 0) return true;
        if (this.pen < CUT) return false;
      } else if (next.type === 'shot') {
        if (this.beat >= BREATH && left <= PULL && this.pen < PULL) this.tug(next.pull);
        if (left > 0) return true;
        if (this.pen < PULL) return false;
        this.pull = null;
      } else {
        if (left > 0) return true;
        if (this.beat < BREATH) return false;
      }
      this.repeat(next);
      this.pen = 0;
      if (next.type === 'aim' || next.type === 'tip') continue;
      this.beat = 0;
      this.onInput?.(next.type, this);
    }
  }

  private get next(): Input | undefined {
    return this.then.inputs[this.inputs.length];
  }

  override get rubbing(): { shape: DrawnShape; done: number } | null {
    const { next } = this;
    return next?.type === 'rub' && this.pen > 0 ? { shape: this.drawn[next.shape], done: this.pen / RUB } : null;
  }

  override get cutting(): { from: Vec; to: Vec; done: number } | null {
    const { next } = this;
    return next?.type === 'cut' && this.pen > 0 ? { from: next.from, to: next.to, done: this.calm ? 1 : this.pen / CUT } : null;
  }

  /** Move the pen on by a step's worth. */
  private draw({ points, ink, cost, stamp, pen }: ShapeInput): void {
    if (this.pen === 0) {
      this.stroke = [points[0]];
      this.strokeInk = ink;
      this.strokePen = pen ?? 'normal';
      this.nib = 1;
    }
    this.pen++;
    // A ready-made shape is held there whole for a moment.
    const done = this.calm || stamp ? 1 : Math.min(1, this.pen / penTime(points));
    if (this.pot) this.pot.pending = cost * done;
    const line = this.stroke!;
    let go = pathLength(points) * done - pathLength(line);
    // The painter adds to the line it has, so points are only ever put on the end.
    while (this.nib < points.length && go > 0) {
      const from = line[line.length - 1];
      const d = dist(from, points[this.nib]);
      line.push(d > go ? lerp(from, points[this.nib], go / d) : points[this.nib]);
      if (d <= go) this.nib++;
      go -= d;
    }
  }

  /** Pull a slingshot back a step further, slower towards the end, where the player took aim. */
  private tug({ sling, to }: Pull): void {
    this.pen++;
    const done = this.calm ? 1 : 1 - (1 - this.pen / PULL) ** 2;
    this.pull = { sling, to: lerp(this.slings!.slings[sling].at, to, done) };
  }

  /** Nothing to see for a while: the player was thinking, on a board that had come to rest. */
  private get dull(): boolean {
    const { next } = this;
    if (!next || this.status !== 'running' || this.settledFor < 1 || this.held > 0 || this.restless) return false;
    return next.step - this.steps > PEN_MOST;
  }

  // ------------------------------------------------- nothing gets through

  override beginStroke(): boolean {
    return false;
  }

  override placeStamp(_: StampPose): boolean {
    return false;
  }

  override extendStroke(): void {}

  override cancelStroke(): void {}

  override endStroke(): boolean {
    return false;
  }

  override start(): boolean {
    return false;
  }

  override beginPull(): boolean {
    return false;
  }

  override endPull(): boolean {
    return false;
  }

  override shoot(): boolean {
    return false;
  }

  override aimPin(): PinAim | null {
    return null;
  }

  override togglePin(): PinResult {
    return 'missed';
  }

  override aimRub(): DrawnShape | null {
    return null;
  }

  override rubOut(): boolean {
    return false;
  }

  override cut(): boolean {
    return false;
  }

  override whistle(): boolean {
    return false;
  }

  override place(): boolean {
    return false;
  }

  override hop(): boolean {
    return false;
  }

  override swap(): boolean {
    return false;
  }

  override frost(): boolean {
    return false;
  }

  override scare(): boolean {
    return false;
  }

  override rewind(): boolean {
    return false;
  }

  override gust(): boolean {
    return false;
  }

  override clone(): boolean {
    return false;
  }

  override flip(): boolean {
    return false;
  }

  /** The knots show when the rope does. */
  override get knots(): [Vec | null, Vec | null] {
    return [null, null];
  }

  override get reflection(): Game['reflection'] {
    const now = super.reflection;
    return now && { ...now, knots: this.knots };
  }
}

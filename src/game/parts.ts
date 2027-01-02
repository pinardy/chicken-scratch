/**
 * What the engine asks of each of the parts that came in together: first the hop, the swap, frost, scarecrows, magnet ink, growing ink,
 * pens, triplets, the rival rooster and the parachute (hop.ts, swap.ts, frost.ts, scarecrows.ts, magnetInk.ts, sprout.ts, pens.ts,
 * panels.ts, rival.ts, chutes.ts), then portal ink, clay ink, motor ink, the rewind, the gust, levers, doubling, yoked hens and talents
 * (portals.ts, clay.ts, motorInk.ts, rewind.ts, gusts.ts, levers.ts, clones.ts, yokes.ts, talents.ts). A level without a part has no such object, and pays nothing for it.
 */
export interface Part {
  /** Before each physics step, and after it. `running` is false once the level is won or lost. */
  before(dt: number, running: boolean): void;
  after(dt: number, running: boolean): void;
  /** True while something is under way that is no body on the move. The board is not settled until it is over. */
  readonly busy: boolean;
  /** What to say if this has lost the level, or null: the level is lost as soon as it says something. */
  readonly lost: string | null;
  /** For the painter only: true while something of this is to be seen moving although the board is still (a puff, a clock running down). */
  readonly stirring: boolean;
  /** For the painter only: anything that is different whenever the picture has to be painted again although nothing moved. */
  readonly notch: string | number;
}

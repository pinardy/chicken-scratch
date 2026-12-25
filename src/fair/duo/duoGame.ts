import type { InkChoice, LevelDef, Rect, Vec } from '../../game/types';
import { Attempt } from '../../game/undo';

/** The two who draw on a board, by the order in which they first get to. */
export type Hand = 0 | 1;
export const other = (hand: Hand): Hand => (hand ? 0 : 1);

/** What one of them has to draw with. */
export interface Kit {
  ink: InkChoice;
  /** Metres of ink for the whole try. */
  metres: number;
  /** Chicken wire that is only there while this one draws. */
  wire?: Rect[];
}

export interface DuoBoard {
  /** An ordinary level, but for the ink, which is each hand's own. */
  level: LevelDef;
  kits: readonly [Kit, Kit];
  /** Once let go, it is over after so many seconds, unless she is just settling in. */
  seconds: number;
}

/** A shape that is on the board, and whose it is. */
export interface Stroke {
  hand: Hand;
  points: Vec[];
  ink: InkChoice;
  /** How long the line is, and what it took out of the pot. */
  length: number;
  cost: number;
}

/** Everything still for this long (s), and nothing more is going to happen. */
const STILL = 1;

/** The level as it is for one hand, or for neither while it all runs. */
function levelFor({ level, kits }: DuoBoard, hand: Hand | null): LevelDef {
  const inks = [...new Set(kits.map((k) => k.ink))];
  const wire = [...(level.noDraw ?? []), ...((hand !== null && kits[hand].wire) || [])];
  return {
    ...level,
    ...(inks.length > 1 ? { inks } : inks[0] !== 'normal' && { ink: inks[0] }),
    ...(wire.length > 0 && { noDraw: wire }),
    // Levels with pins stand still until start(). There are none to be put in here (see aimPin).
    pins: 1,
    inkLimit: kits[hand ?? 0].metres,
  };
}

/**
 * A board for two, for the length of one turn or while it all runs. With every turn and every undo a new one takes over, with
 * all that was drawn before already on it: nothing moves in between, so that is all there is to carry over.
 */
export class DuoGame extends Attempt {
  readonly board: DuoBoard;
  /** Whose turn it is. Null once everybody has let go. */
  readonly hand: Hand | null;
  readonly strokes: Stroke[] = [];
  /** How it came to an end, if nothing on the board did that. */
  ending: 'time' | 'still' | null = null;

  constructor(board: DuoBoard, hand: Hand | null, strokes: readonly Stroke[] = []) {
    super(levelFor(board, hand));
    this.board = board;
    this.hand = hand;
    if (hand !== null) this.inkPick = board.kits[hand].ink;
    for (const s of strokes) this.lay(s);
  }

  /** Put a shape there that was drawn before. Only whoever draws now pays for it, out of this one's pot. */
  private lay(s: Stroke): void {
    this.stroke = s.points;
    this.strokeInk = s.ink;
    this.ink = s.length;
    if (this.pot) this.pot.pending = s.hand === this.hand ? s.cost : 0;
    super.endStroke();
    this.strokes.push(s);
  }

  override beginStroke(p: Vec): boolean {
    return this.hand !== null && this.status === 'ready' && super.beginStroke(p);
  }

  override endStroke(): boolean {
    if (!super.endStroke()) return false;
    const last = this.inputs.at(-1);
    if (last?.type === 'shape') this.strokes.push({ hand: this.hand!, points: last.points, ink: last.ink, length: last.length, cost: last.cost });
    return true;
  }

  /** A tap makes a dot here, also next to a shape. */
  override aimPin(): null {
    return null;
  }

  /** Let go. That can also be done with nothing drawn at all. */
  override start(): boolean {
    if (this.status !== 'ready') return false;
    this.status = 'running';
    return true;
  }

  override step(): void {
    super.step();
    if (this.status !== 'running' || this.held > 0) return;
    if (this.settledFor >= STILL) this.finish('still');
    else if (this.time >= this.board.seconds) this.finish('time');
  }

  private finish(how: 'time' | 'still'): void {
    this.ending = how;
    this.status = 'lost';
  }

  override get lostMessage(): string {
    return this.ending === 'time' ? 'Time is up.' : this.ending === 'still' ? 'Everything has come to rest.' : super.lostMessage;
  }

  /** How much ink a hand has on the board, in metres. */
  used(hand: Hand): number {
    return this.strokes.reduce((sum, s) => (s.hand === hand ? sum + s.cost : sum), 0);
  }

  /** Let go of a board with these shapes on it, and see it through. */
  static run(board: DuoBoard, strokes: readonly Stroke[], onStep?: (game: DuoGame) => void): DuoGame {
    const game = new DuoGame(board, null, strokes);
    game.start();
    while (game.status === 'running') {
      game.step();
      onStep?.(game);
    }
    return game;
  }
}

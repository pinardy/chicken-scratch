import type { Attempt } from '../game/undo';
import type { Mode } from '../stickers/feats';
import { Ledger, type Counts } from '../stickers/ledger';
import { counts } from '../stickers/watch';
import type { Cause, More } from './store';

/*
 * What of a level being played goes on the tally board, read off its attempts as the sticker book does (ledger.ts).
 *
 * A try begins when things start to move on a fresh board, and ends with a win, a restart or the way out. Undoing goes on
 * with the same try, also after it was lost: a level that is won after five undos took one try and five undos.
 */

/** In the order that the game's own message goes by (lostMessage in engine.ts). */
function causeOf(game: Attempt): Cause {
  if (game.yard?.caught) return 'fox';
  if (game.eggs?.spill) return game.eggs.spill.egg.def.skin === 'egg' ? 'egg' : 'other';
  if (game.storm?.hit) return 'storm';
  if (game.fires?.scorched) return 'fire';
  if (game.flood?.drowned) return 'water';
  if (game.pigs?.robbed) return 'pig';
  return game.level.lose?.some((c) => c.type === 'woken' && game.check(c)) ? 'dog' : 'other';
}

/** The board runs on after it is lost, and the fox may still get to a hen that went over the edge. The first counts. */
const causes = new WeakMap<Attempt, Cause>();

export function countsOf(game: Attempt): Counts {
  const all: Counts = { shapes: 0 };
  for (const input of game.inputs) {
    if (input.type !== 'shape') continue;
    all.shapes!++;
    // An ink is nobody's favourite where there is no other.
    if (game.inks.length > 1) all[`ink.${input.ink}`] = (all[`ink.${input.ink}`] ?? 0) + 1;
  }
  if (game.status === 'lost') {
    if (!causes.has(game)) causes.set(game, causeOf(game));
    all[`end.${causes.get(game)}`] = 1;
  }
  return all;
}

const ledger = new Ledger(countsOf);

/** One visit to a level, from when it is opened until it is left. */
export class Visit {
  private readonly won = new WeakSet<Attempt>();
  /**
   * The try that each attempt belongs to, and whether that has been counted. Kept by attempt, as the next one is on screen
   * already by the time the last is settled.
   */
  private readonly tries = new WeakMap<Attempt, { counted: boolean }>();
  private latest: Attempt | null = null;
  private undos = 0;

  /** `fresh` if the level has never been won. Only levels of the barn have a place of their own on the board. */
  constructor(
    private readonly level: string,
    private readonly mode: Mode,
    private fresh: boolean,
  ) {}

  /** An attempt is on screen. To be called before it moves on; again and again does no harm. `undone` if it goes on from the one before. */
  see(game: Attempt, undone: boolean): void {
    if (game.playback || this.tries.has(game)) return;
    ledger.sight(game);
    const before = undone && this.latest && this.tries.get(this.latest);
    this.tries.set(game, before || { counted: false });
    this.latest = game;
    if (undone) this.undos++;
  }

  /** What there is to add to the board since the last time, or null if that is nothing. */
  settle(game: Attempt): More | null {
    if (!counts(game, this.mode)) return null;
    const more = ledger.more(game);
    if (this.undos) more.undos = this.undos;
    this.undos = 0;
    const one = this.tries.get(game);
    if (one && !one.counted && game.status !== 'ready') {
      one.counted = true;
      more.tries = 1;
    }
    const won = game.status === 'won' && !this.won.has(game);
    if (won) more.wins = 1;
    if (won) this.won.add(game);
    if (Object.keys(more).length === 0) return null;
    const first = this.mode === 'barn' && this.fresh;
    if (won) this.fresh = false;
    return { counts: more as More['counts'], ...(first && (more.tries || won) && { level: { id: this.level, tries: more.tries ?? 0, won } }) };
  }
}

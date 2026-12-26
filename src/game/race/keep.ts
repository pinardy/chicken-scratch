import type { Game } from '../engine';
import type { LevelDef } from '../types';
import { WAYS, pack, unpack, type Way } from './pack';
import { LONGEST, dropRun, keepRun, keptRun, sureRun, trustRun, type Run } from './runs';
import { Shadow, proves } from './shadow';

/** Playing a run through goes on for this long (ms) at a time, with a breath for the page in between. */
const SLICE = 5;

const breath = () => new Promise<void>((done) => setTimeout(done));

/** Whether that run, played from the start, wins as it says. It takes a moment, but never the page's breath away. */
export async function holdsUp(level: LevelDef, run: Run, slice = SLICE): Promise<boolean> {
  const shadow = new Shadow(level, run);
  for (;;) {
    const proved = proves(shadow, performance.now() + slice);
    if (proved !== null) return proved;
    await breath();
  }
}

/**
 * Save a run, written down in the smallest way that still plays to the same win at the same step. Which way that was,
 * or null if it was not kept: it is too long, or too big.
 */
export async function keep(level: LevelDef, run: Run, { inks }: Pick<Game, 'inks'>, slice = SLICE): Promise<Way | null> {
  if (run.steps > LONGEST) return null;
  for (const way of WAYS) {
    const packed = pack(run.inputs, inks, way);
    const inputs = unpack(packed, inks);
    if (inputs && (await holdsUp(level, { ...run, inputs }, slice))) return keepRun(level, run, packed) ? way : null;
  }
  return null;
}

/** Runs that are being looked at right now, by the id of their level, so that nobody does it twice. */
const looking = new Map<string, Promise<Run | null>>();

/**
 * The run to race on that level, once it is known to win: the engine may have changed since it was kept. A run that no
 * longer does is dropped without a word. `inks` are the level's own (`Game.inks`).
 */
export function runToRace(level: LevelDef, game: Pick<Game, 'inks'>, slice = SLICE): Promise<Run | null> {
  const sure = sureRun(level);
  if (sure) return Promise.resolve(sure);
  let found = looking.get(level.id);
  if (!found) {
    found = check(level, game, slice).finally(() => looking.delete(level.id));
    looking.set(level.id, found);
  }
  return found;
}

async function check(level: LevelDef, { inks }: Pick<Game, 'inks'>, slice: number): Promise<Run | null> {
  const kept = keptRun(level);
  if (!kept) return null;
  const inputs = kept.w <= LONGEST ? unpack(kept.i, inks) : null;
  const run = inputs && { steps: kept.w, shapes: kept.n, inputs };
  if (run && (await holdsUp(level, run, slice))) {
    // It may have been beaten in the meantime.
    if (!sureRun(level)) trustRun(level, run);
    return sureRun(level);
  }
  if (keptRun(level) === kept) dropRun(level);
  return sureRun(level);
}

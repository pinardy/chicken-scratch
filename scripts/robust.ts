/**
 * Robustness check: replay each scripted solution with the whole shape nudged by a few
 * centimetres, the way a hand would. A solution that only works to the millimetre means
 * the level is a matter of luck, and should be retuned. Pulls on a slingshot end as much
 * beside the mark, and ready-made shapes are turned up to 5 degrees too far or not far enough. Rub-outs come up to 0.3 s early or late as well,
 * and so does tipping the board, which on a phone in the hand also goes up to 2 degrees less far.
 *   npx tsx scripts/robust.ts [--bonus] [levelId ...]
 * With --bonus it does the same for each level's extra challenge, which has to be met to count.
 */
import { LEVELS } from '../src/game/levels';
import { STAMP_IDS, readStamp, stampLine } from '../src/game/stamps';
import type { Vec } from '../src/game/types';
import { BONUS_SOLUTIONS } from '../tests/bonusSolutions';
import { replay } from '../tests/replay';
import { SOLUTIONS } from '../tests/solutions';

const bonus = process.argv.includes('--bonus');
const only = process.argv.slice(2).filter((a) => a !== '--bonus');
const RUNS = 16;
const JITTER = 0.06;
/** Seconds that a rub-out may come too early or too late. */
const TIMING = 0.3;
/** Degrees that a ready-made shape may be turned too far. The buttons turn it by 15. */
const TURNING = 5;
/** Degrees that the board may be tipped less far. */
const SHY = 2;

for (const level of LEVELS) {
  if (only.length && !only.includes(level.id)) continue;
  const solution = bonus ? BONUS_SOLUTIONS[level.id] : SOLUTIONS[level.id];
  if (!solution) continue;
  let seed = 4242;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let wins = 0;
  for (let n = 0; n < RUNS; n++) {
    const dx = (rnd() - 0.5) * 2 * JITTER;
    const dy = (rnd() - 0.5) * 2 * JITTER;
    const nudge = ([x, y]: Vec): Vec => [x + dx + (rnd() - 0.5) * 0.03, y + dy + (rnd() - 0.5) * 0.03];
    const script = solution.map((s) => ({
      ...s,
      points: turned(s.points.map(nudge), level.stamps && (rnd() - 0.5) * 2 * TURNING),
      pins: s.pins?.map(nudge),
      pull: s.pull && { ...s.pull, to: nudge(s.pull.to) },
      ...(s.tip !== undefined && { at: s.at ? Math.max(0, s.at + (rnd() - 0.5) * 2 * TIMING) : 0, tip: s.tip - Math.sign(s.tip) * rnd() * SHY }),
      rub: s.rub === undefined ? undefined : Math.max(0, s.rub + (rnd() - 0.5) * 2 * TIMING),
    }));
    // One that came late doesn't come after what was to follow it.
    if (level.tilt) for (let i = script.length - 1; i > 0; i--) script[i - 1].at = Math.min(script[i - 1].at, script[i].at);
    const { game } = replay(level, script, Math.max(14, level.par.time));
    if (game.status === 'won' && (!bonus || game.bonusMet)) wins++;
  }
  console.log(`${level.difficulty.padEnd(7)} ${level.id.padEnd(16)} ${String(wins).padStart(2)}/${RUNS}`);
}

function turned(points: Vec[], by?: number): Vec[] {
  const pose = by === undefined ? null : readStamp(points, STAMP_IDS);
  return pose ? stampLine({ ...pose, turn: pose.turn + by! }) : points;
}

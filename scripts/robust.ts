/**
 * Robustness check: replay each scripted solution with the whole shape nudged by a few
 * centimetres, the way a hand would. A solution that only works to the millimetre means
 * the level is a matter of luck, and should be retuned. Pulls on a slingshot end as much
 * beside the mark. Rub-outs come up to 0.3 s early or late as well.
 *   npx tsx scripts/robust.ts [--bonus] [levelId ...]
 * With --bonus it does the same for each level's extra challenge, which has to be met to count.
 */
import { LEVELS } from '../src/game/levels';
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
      points: s.points.map(nudge),
      pins: s.pins?.map(nudge),
      pull: s.pull && { ...s.pull, to: nudge(s.pull.to) },
      rub: s.rub === undefined ? undefined : Math.max(0, s.rub + (rnd() - 0.5) * 2 * TIMING),
    }));
    const { game } = replay(level, script, 14);
    if (game.status === 'won' && (!bonus || game.bonusMet)) wins++;
  }
  console.log(`${level.difficulty.padEnd(7)} ${level.id.padEnd(16)} ${String(wins).padStart(2)}/${RUNS}`);
}

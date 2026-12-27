/**
 * Robustness check: replay each scripted solution with the whole shape nudged by a few
 * centimetres, the way a hand would. A solution that only works to the millimetre means
 * the level is a matter of luck, and should be retuned. Pulls on a slingshot, cuts, whistles and
 * placings end as much beside the mark, and ready-made shapes are turned up to 5 degrees too far or not far enough. Rub-outs and cuts come up to 0.3 s early or late as well,
 * and so does tipping the board, which on a phone in the hand also goes up to 2 degrees less far.
 *   npx tsx scripts/robust.ts [--bonus | --eggs] [levelId ...]
 * With --bonus it does the same for each level's extra challenge, which has to be met to count, and with --eggs for
 * the way to each golden egg (tests/goldenSolutions.ts), which has to be found.
 */
import { hideEgg } from '../src/game/goldenEggs';
import { LEVELS } from '../src/game/levels';
import { BONUS_SOLUTIONS } from '../tests/bonusSolutions';
import { GOLDEN_SOLUTIONS } from '../tests/goldenSolutions';
import { replay } from '../tests/replay';
import { SOLUTIONS } from '../tests/solutions';
import { dice, shaken } from './hand';

const bonus = process.argv.includes('--bonus');
const eggs = process.argv.includes('--eggs');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const RUNS = 16;

for (const plain of LEVELS) {
  if (only.length && !only.includes(plain.id)) continue;
  const solution = (eggs ? GOLDEN_SOLUTIONS : bonus ? BONUS_SOLUTIONS : SOLUTIONS)[plain.id];
  if (!solution) continue;
  const level = eggs ? hideEgg(plain) : plain;
  const rnd = dice(4242);
  let wins = 0;
  for (let n = 0; n < RUNS; n++) {
    const { game } = replay(level, shaken(level, solution, rnd), Math.max(eggs ? 24 : 14, level.par.time));
    if (game.status === 'won' && (!bonus || game.bonusMet) && (!eggs || game.result().golden)) wins++;
  }
  console.log(`${level.difficulty.padEnd(7)} ${level.id.padEnd(16)} ${String(wins).padStart(2)}/${RUNS}`);
}

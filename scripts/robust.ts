/**
 * Robustness check: replay each scripted solution with the whole shape nudged by a few
 * centimetres, the way a hand would. A solution that only works to the millimetre means
 * the level is a matter of luck, and should be retuned.
 *   npx tsx scripts/robust.ts [levelId ...]
 */
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { Vec } from '../src/game/types';
import { SOLUTIONS } from '../tests/solutions';

const only = process.argv.slice(2);
const RUNS = 16;
const JITTER = 0.06;

for (const level of LEVELS) {
  if (only.length && !only.includes(level.id)) continue;
  let seed = 4242;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let wins = 0;
  for (let n = 0; n < RUNS; n++) {
    const dx = (rnd() - 0.5) * 2 * JITTER;
    const dy = (rnd() - 0.5) * 2 * JITTER;
    const g = new Game(level);
    const pending = SOLUTIONS[level.id].map((s) => ({
      at: s.at,
      points: s.points.map(([x, y]) => [x + dx + (rnd() - 0.5) * 0.03, y + dy + (rnd() - 0.5) * 0.03] as Vec),
    }));
    for (let i = 0; i < 14 * 60; i++) {
      while (pending.length && g.time >= pending[0].at && g.status !== 'won' && g.status !== 'lost') {
        g.drawShape(pending.shift()!.points);
      }
      g.step();
      if (g.status === 'won' || g.status === 'lost') break;
    }
    if (g.status === 'won') wins++;
  }
  console.log(`${level.difficulty.padEnd(7)} ${level.id.padEnd(16)} ${String(wins).padStart(2)}/${RUNS}`);
}

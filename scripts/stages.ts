/**
 * Tall levels are several puzzles in a row, with a flag after each. This looks at them one by one, as failures multiply:
 * how often the scripted shapes of a stage still work when nudged as in robust.ts, and how often random shapes do as
 * well. Whatever comes before the stage is played as scripted.
 *   npx tsx scripts/stages.ts <levelId> [tries] [stage]
 */
import { Camera } from '../src/game/camera';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { BOARD_H, type Vec } from '../src/game/types';
import { isDue } from '../tests/replay';
import type { ScriptedShape } from '../tests/shapes';
import { SOLUTIONS } from '../tests/solutions';

const [id, tries = '100', which] = process.argv.slice(2);
const level = LEVELS.find((l) => l.id === id);
if (!level?.checkpoints) throw new Error('not a level with checkpoints');
const script = SOLUTIONS[id];
const stages = Math.max(...script.map((s) => s.flag ?? 0)) + 1;
/** Seconds that a stage gets, from when its first shape is due. */
const SECONDS = 30;
const RUNS = 16;

let seed = 4242;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** Play up to `stage`, then with what `swap` makes of its shapes. True if that leads on to the next flag, or the win. */
function works(stage: number, swap: (shapes: ScriptedShape[], low: number) => ScriptedShape[]): boolean {
  const game = new Game(level!);
  let pending = script.filter((s) => (s.flag ?? 0) <= stage);
  let swapped = false;
  const upTo = Math.max(0, ...pending.filter((s) => s.flag !== stage).map((s) => s.at)) + 200;
  for (let left = SECONDS * 60; left > 0 && game.time < upTo; ) {
    if (game.status === 'won' || (game.flags!.reached > stage && swapped)) return true;
    if (game.status === 'lost') return false;
    while (pending.length && isDue(game, pending[0])) {
      if (!swapped && (pending[0].flag ?? 0) === stage) {
        swapped = true;
        const camera = new Camera(game.height);
        camera.snap(game);
        pending = swap(pending, camera.low);
        continue;
      }
      const { points, ink = game.inkPick } = pending.shift()!;
      game.inkPick = ink;
      if (!game.drawShape(points) && !swapped) return false;
    }
    if (swapped) left--;
    game.step();
    if (game.status === 'ready' && !pending.length) return false;
  }
  return false;
}

const nudged = (shapes: ScriptedShape[]) => {
  const [dx, dy] = [(rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12];
  return shapes.map((s) => ({ ...s, points: s.points.map(([x, y]): Vec => [x + dx + (rnd() - 0.5) * 0.03, y + dy + (rnd() - 0.5) * 0.03]) }));
};

/** Somewhere on the part of the board that is on screen: a line, a wedge, a hook or a scribble. */
function anything(low: number): Vec[] {
  const at = (): Vec => [rnd() * 9.6 + 0.2, low + 0.2 + rnd() * (BOARD_H - 0.4)];
  const kind = Math.floor(rnd() * 5);
  if (kind < 2) return [at(), at()];
  if (kind < 4) return [at(), at(), at()];
  const [x, y] = at();
  const w = 0.5 + rnd() * 1.4;
  return Array.from({ length: 6 + Math.floor(rnd() * 8) }, (_, i): Vec => [i % 2 ? Math.min(9.7, x + w) : x, y + i * 0.3]);
}

for (let stage = which ? Number(which) : 0; stage < (which ? Number(which) + 1 : stages); stage++) {
  let steady = 0;
  for (let i = 0; i < RUNS; i++) if (works(stage, nudged)) steady++;
  let lucky = 0;
  for (let i = 0; i < Number(tries); i++) {
    const inks = new Game(level).inks;
    if (works(stage, (shapes, low) => shapes.map((s) => ({ ...s, ink: inks[Math.floor(rnd() * inks.length)], points: anything(low) })))) lucky++;
  }
  console.log(`${id} stage ${stage + 1} of ${stages}: ${steady}/${RUNS} nudged, ${lucky}/${tries} random`);
}

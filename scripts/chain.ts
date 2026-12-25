/**
 * Throws random lines at the boards of the chain reaction booth and reports what they score, which is what the medals
 * (src/fair/chain/medals.ts) go by.
 *   npx tsx scripts/chain.ts [board id, or all] [tries] [--top=3] [--refine=100] [--chain]
 * After the random ones, `--refine` nudges the best lines about, as a player who tries again would. `--chain` tells what happened.
 */
import { CHAIN_BOARDS } from '../src/fair/chain/boards';
import { ChainGame, restless } from '../src/fair/chain/chainGame';
import { ChainScore } from '../src/fair/chain/score';
import { dist, pathLength } from '../src/game/geometry';
import type { LevelDef, Vec } from '../src/game/types';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const tries = Number(args[1] ?? 200);
const top = Number(flag('top') ?? 3);

let seed = 4711;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** A line someone might draw: straight, bent, a hook, a scribble for its weight, or a ring. */
function randomLine(most: number, high: number): Vec[] {
  const kind = rnd();
  const at: Vec = [0.3 + rnd() * 9.4, 0.5 + rnd() * high];
  const long = most * (0.35 + 0.65 * rnd());
  const turn = rnd() * Math.PI * 2;
  const go = ([x, y]: Vec, a: number, d: number): Vec => [Math.min(9.8, Math.max(0.2, x + Math.cos(a) * d)), Math.min(13.8, Math.max(0.2, y + Math.sin(a) * d))];
  if (kind < 0.5) return [at, go(at, turn, long)];
  if (kind < 0.7) {
    const mid = go(at, turn, long * (0.3 + 0.4 * rnd()));
    return [at, mid, go(mid, turn + (rnd() - 0.5) * 4, long / 2)];
  }
  if (kind < 0.85) {
    const w = 0.5 + rnd() * 0.8;
    return Array.from({ length: Math.floor(long / w) + 1 }, (_, i): Vec => go(at, i % 2 ? 0 : Math.PI / 2, i % 2 ? w : 0.15 * i));
  }
  const r = Math.min(1.2, long / 6.4);
  return Array.from({ length: 17 }, (_, i): Vec => go(at, turn + (i / 16) * Math.PI * 2, r));
}

/** On the board, and to the centimetre, so that a line can be copied from the report. */
const round = (line: Vec[]) => line.map(([x, y]): Vec => [+Math.min(9.9, Math.max(0.1, x)).toFixed(2), +Math.min(13.9, Math.max(0.1, y)).toFixed(2)]).filter((p, i, all) => i === 0 || dist(p, all[i - 1]) > 0.005);

export function playLine(level: LevelDef, line: Vec[]): ChainGame | null {
  const game = new ChainGame(level);
  if (!game.drawShape(line) && !game.drawn.length) return null;
  while (!game.done) game.step();
  return game;
}

const boards = args[0] && args[0] !== 'all' ? CHAIN_BOARDS.filter((b) => b.id === args[0]) : CHAIN_BOARDS;
for (const level of boards) {
  const strays = restless(level);
  if (strays.length) console.log(`${level.id}: NOT CALM: ${strays.join(', ')}`);
  const runs: Array<{ line: Vec[]; game: ChainGame; ink: number }> = [];
  const start = performance.now();
  for (let i = 0; i < tries; i++) {
    const line = round(randomLine(level.inkLimit!, level.noDraw ? level.noDraw[0].y - 1 : 13));
    const game = playLine(level, line);
    if (game) runs.push({ line, game, ink: pathLength(line) });
  }
  const best = () => runs.sort((a, b) => b.game.score.total - a.game.score.total);
  best();
  const drawn = runs.length;
  const at = (share: number) => scores[Math.min(scores.length - 1, Math.floor(scores.length * share))];
  const { score } = runs[0].game;
  const scores = runs.map((r) => r.game.score.total);
  console.log(
    `${level.id}: ${drawn} lines, ${((performance.now() - start) / drawn).toFixed(0)} ms each, ${level.pieces.length} pieces, ${score.things} things. ` +
      `Half score ${at(0.5)}, one in 4 ${at(0.25)}, one in 10 ${at(0.1)}, one in 50 ${at(0.02)}, one in 200 ${at(0.005)}, best ${score.total}`,
  );
  const scoresAt = [10, 30, 100, 300];
  let nudged = 0;
  for (let i = 0; i < Number(flag('refine') ?? 0); i++) {
    const { line } = best()[Math.floor(rnd() * rnd() * Math.min(8, runs.length))];
    const by = 0.6 * rnd();
    const [dx, dy] = [(rnd() - 0.5) * 2 * by, (rnd() - 0.5) * 2 * by];
    const next = round(line.map(([x, y], k): Vec => (rnd() < 0.3 && line.length < 6 ? [x, y] : [x + dx * (line.length < 6 ? rnd() + (k % 2) : 1), y + dy])));
    if (pathLength(next) > level.inkLimit! + 0.01) continue;
    const game = playLine(level, next);
    if (game) runs.push({ line: next, game, ink: pathLength(next) });
    if (scoresAt.includes(++nudged)) console.log(`  after ${nudged} nudges: ${best()[0].game.score.total}`);
  }
  best();
  for (const { line, game } of runs.slice(0, top)) {
    const { score: s } = game;
    console.log(
      `  ${s.total}: ${s.setOff.size} of ${s.things}, chain of ${s.longest?.n ?? 0}, ${game.time.toFixed(1)} s, ${line.length > 5 ? `${line.length} points, ` : ''}${JSON.stringify(line)}`,
    );
    if (process.argv.includes('--chain')) {
      console.log('    ' + ChainScore.chainTo(s.longest).map((l) => `${l.what!.id}(${l.n})`).join(' > '));
      console.log('    ' + s.hits.map((h) => `${h.time.toFixed(1)} ${h.what.id} ${h.verb} ${h.points}`).join(', '));
    }
  }
}

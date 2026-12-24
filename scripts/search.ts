/**
 * Solution search: throw random straight lines at a level and report which ones win.
 * The win rate is a rough difficulty gauge; the winners seed tests/solutions.ts.
 *   npx tsx scripts/search.ts <levelId> [tries]
 */
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { Vec } from '../src/game/types';

const level = LEVELS.find((l) => l.id === process.argv[2]);
if (!level) throw new Error('unknown level');
const tries = Number(process.argv[3] ?? 400);
const family = process.argv[4] ?? 'line';
const SECONDS = Number(process.argv[5] ?? 10);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

const wins: Array<{ pts: Vec[]; t: number }> = [];
let drawable = 0;
for (let n = 0; n < tries; n++) {
  let pts: Vec[];
  if (family === 'vee') {
    // apex-down wedge
    const ax = rnd() * 6 + 2, ay = rnd() * 6 + 3, hw = rnd() * 3 + 0.4, h = rnd() * 3 + 0.4;
    pts = [[ax - hw, ay + h], [ax, ay], [ax + hw, ay + h]];
  } else if (family === 'zig') {
    // a zig-zag column: lots of ink, i.e. a heavy weight
    const x0 = rnd() * 8 + 0.5, w = rnd() * 1.4 + 0.5, y0 = rnd() * 8 + 2, h = rnd() * 4 + 0.6, rows = 4 + Math.floor(rnd() * 12);
    pts = [];
    for (let i = 0; i <= rows; i++) pts.push([i % 2 === 0 ? x0 : Math.min(9.7, x0 + w), y0 + (h * i) / rows]);
  } else if (family === 'ell') {
    // random two-segment hook
    pts = [0, 1, 2].map(() => [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2] as Vec);
  } else {
    pts = [
      [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2],
      [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2],
    ];
  }
  const g = new Game(level);
  if (!g.drawShape(pts)) continue;
  drawable++;
  for (let i = 0; i < SECONDS * 60 && g.status === 'running'; i++) g.step();
  if (g.status === 'won') wins.push({ pts, t: g.time });
}
wins.sort((a, b) => a.t - b.t);
console.log(`${level.id}: ${wins.length}/${drawable} random lines win`);
for (const w of wins.slice(0, 8)) {
  console.log(`  t=${w.t.toFixed(2)}  ${JSON.stringify(w.pts.map((p) => p.map((v) => +v.toFixed(2))))}`);
}

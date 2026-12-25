/**
 * Solution search: throw random straight lines at a level and report which ones win.
 * The win rate is a rough difficulty gauge; the winners seed tests/solutions.ts.
 *   npx tsx scripts/search.ts <levelId> [tries] [line|vee|ell|zig|any] [seconds] [pins|nopins] [--ink=ice] [--shapes=2] [--norub] [--bonus]
 * On pin levels every pin goes to a random spot on the shape; `nopins` leaves them out, which
 * shows whether the level really needs them.
 * On levels with a choice of inks every shape gets a random one; `--ink` sticks to one, which shows
 * whether the choice matters. With `--shapes=2` a second shape follows, half the time straight away.
 * On levels with an eraser, shapes chosen at random are rubbed out at random moments; `--norub` leaves that out.
 * `--bonus` counts only the wins that meet the level's extra challenge.
 */
import { Game, PIN_REACH } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { dist, lerp, pathLength } from '../src/game/geometry';
import type { InkChoice, Vec } from '../src/game/types';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const level = LEVELS.find((l) => l.id === args[0]);
if (!level) throw new Error('unknown level');
const tries = Number(args[1] ?? 400);
const family = args[2] ?? 'line';
const SECONDS = Number(args[3] ?? 10);
const pinCount = args[4] === 'nopins' ? 0 : (level.pins ?? 0);
const onlyInk = flag('ink') as InkChoice | undefined;
const inks = new Game(level).inks;
if (onlyInk && !inks.includes(onlyInk)) throw new Error(`this level only has ${inks.join(', ')}`);
const shapeCount = Number(flag('shapes') ?? 1);
const rubCount = process.argv.includes('--norub') ? 0 : Math.min(level.erasers ?? 0, shapeCount);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** A random spot along the line, every centimetre equally likely. */
function spotOn(pts: Vec[]): Vec {
  let left = rnd() * pathLength(pts);
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (left <= d) return lerp(pts[i - 1], pts[i], d ? left / d : 0);
    left -= d;
  }
  return pts[pts.length - 1];
}

function randomShape(): Vec[] {
  const kind = family === 'any' ? ['line', 'line', 'vee', 'ell', 'zig'][Math.floor(rnd() * 5)] : family;
  let pts: Vec[];
  if (kind === 'vee') {
    // apex-down wedge
    const ax = rnd() * 6 + 2, ay = rnd() * 6 + 3, hw = rnd() * 3 + 0.4, h = rnd() * 3 + 0.4;
    pts = [[ax - hw, ay + h], [ax, ay], [ax + hw, ay + h]];
  } else if (kind === 'zig') {
    // a zig-zag column: lots of ink, i.e. a heavy weight
    const x0 = rnd() * 8 + 0.5, w = rnd() * 1.4 + 0.5, y0 = rnd() * 8 + 2, h = rnd() * 4 + 0.6, rows = 4 + Math.floor(rnd() * 12);
    pts = [];
    for (let i = 0; i <= rows; i++) pts.push([i % 2 === 0 ? x0 : Math.min(9.7, x0 + w), y0 + (h * i) / rows]);
  } else if (kind === 'ell') {
    // random two-segment hook
    pts = [0, 1, 2].map(() => [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2] as Vec);
  } else {
    pts = [
      [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2],
      [rnd() * 9.6 + 0.2, rnd() * 9 + 0.2],
    ];
  }
  return pts;
}

/** One ink per shape. Levels without a choice don't touch the random numbers, so their searches stay repeatable. */
const randomInk = (): InkChoice => onlyInk ?? (inks.length > 1 ? inks[Math.floor(rnd() * inks.length)] : inks[0]);

interface Later {
  at: number;
  ink: InkChoice;
  pts: Vec[];
}
const wins: Array<{ pts: Vec[]; ink: InkChoice; pins: Vec[]; later: Later[]; rubs: number[]; t: number }> = [];
let drawable = 0;
for (let n = 0; n < tries; n++) {
  const pts = randomShape();
  const g = new Game(level);
  const ink = (g.inkPick = randomInk());
  if (!g.drawShape(pts)) continue;
  drawable++;
  const pins: Vec[] = [];
  while (pins.length < pinCount) {
    const p = spotOn(pts);
    // A second tap close to a pin would take it out again.
    if (pins.every((q) => dist(p, q) > PIN_REACH)) pins.push(p);
    else if (pathLength(pts) < 2 * PIN_REACH * pinCount) break;
  }
  for (const p of pins) g.tapPin(p);
  g.start();
  const later: Later[] = [];
  while (later.length < shapeCount - 1) later.push({ at: rnd() < 0.5 ? 0 : rnd() * 4, ink: randomInk(), pts: randomShape() });
  later.sort((a, b) => a.at - b.at);
  const waiting = [...later];
  /** When each shape goes, by its number. */
  const rubs: number[] = [];
  while (rubs.filter(() => true).length < rubCount) {
    const i = Math.floor(rnd() * shapeCount);
    rubs[i] ??= (i ? later[i - 1].at : 0) + rnd() * 6;
  }
  for (let i = 0; i < SECONDS * 60 && g.status === 'running'; i++) {
    while (waiting.length && g.time >= waiting[0].at) {
      const next = waiting.shift()!;
      g.inkPick = next.ink;
      g.drawShape(next.pts);
    }
    rubs.forEach((at, i) => g.time >= at && g.shapes[i] && !g.shapes[i].gone && g.rubOut(g.shapes[i]));
    g.step();
  }
  if (g.status === 'won' && (!process.argv.includes('--bonus') || g.bonusMet)) wins.push({ pts, ink, pins, later, rubs, t: g.time });
}
wins.sort((a, b) => a.t - b.t);
console.log(`${level.id}: ${wins.length}/${drawable} random ${shapeCount > 1 ? 'attempts' : 'lines'} win`);
for (const w of wins.slice(0, 8)) {
  const show = (l: Vec[]) => JSON.stringify(l.map((p) => p.map((v) => +v.toFixed(2))));
  const name = (ink: InkChoice) => (inks.length > 1 ? `${ink} ` : '');
  const more = w.later.map((s) => `  then at ${s.at.toFixed(1)} ${name(s.ink)}${show(s.pts)}`).join('');
  const gone = w.rubs.map((at, i) => `  rub ${i} at ${at.toFixed(2)}`).join('');
  console.log(`  t=${w.t.toFixed(2)}  ${name(w.ink)}${show(w.pts)}${w.pins.length ? `  pins ${show(w.pins)}` : ''}${more}${gone}`);
}

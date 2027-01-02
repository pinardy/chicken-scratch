/**
 * Solution search: throw random straight lines at a level and report which ones win.
 * The win rate is a rough difficulty gauge; the winners seed tests/solutions.ts.
 *   npx tsx scripts/search.ts <levelId> [tries] [line|vee|ell|zig|any|rock|ring|hood] [seconds] [pins|nopins] [--ink=ice] [--shapes=2] [--norub] [--cuts=1] [--pulls=1] [--tips=2] [--bonus]
 * On pin levels every pin goes to a random spot on the shape; `nopins` leaves them out, which
 * shows whether the level really needs them.
 * On levels with a choice of inks every shape gets a random one; `--ink` sticks to one, which shows
 * whether the choice matters. With `--shapes=2` a second shape follows, half the time straight away.
 * On levels with an eraser, shapes chosen at random are rubbed out at random moments; `--norub` leaves that out.
 * On levels with a knife, all its cuts are made through random spots of what is drawn at random moments; `--cuts=0` leaves them out.
 * On levels with a slingshot one is pulled some random way at a random moment, once something lies in it: `--pulls=2` for more,
 * `--pulls=0` to leave it out. The family `rock` draws something small just above a pouch. With `--shapes=0` nothing is drawn.
 * The families `ring` and `hood` draw something round, and an arch with straight feet, anywhere on the board.
 * On levels where the board can be tipped, it is tipped all the way that many times (2 if not said), mostly to one side and the other by turns, for a
 * random while each; `--tips=0` leaves that out, which shows whether it matters.
 * On levels with ready-made shapes those are put in random places, turned in steps of 15 degrees, each at most once. `--free` takes
 * them away and draws instead, which shows whether it matters that nothing can be drawn there.
 * On levels where a piece is put somewhere first, that is all that is random: `--home` leaves it where the level has it.
 * `--bonus` counts only the wins that meet the level's extra challenge.
 * On levels with swaps two loose things picked at random change places at random moments, as often as the level allows; `--swaps=0` leaves that out.
 * On levels with rewinds some loose thing that has moved goes back at random moments, as often as the level allows; `--rewinds=0` leaves that out.
 * On levels with hops, some hen hops at each of that many random moments in the first eight seconds, if she can: `--hops=0` leaves them out,
 * which shows whether the level needs them. With `--shapes=0` the first of them is what sets the level going.
 * On levels with levers they are flipped at random moments; `--flips=0` leaves that out.
 * On levels with doubling something picked at random is doubled, as often as the level allows; `--clones=0` leaves that out.
 * On levels with a choice of pens every shape gets a random one; `--pen=thin` gives the level that pen alone, whichever it has itself,
 * which shows whether the pen matters.
 */
import { Vec2 } from 'planck';
import { Game, PIN_REACH } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { dist, lerp, pathLength } from '../src/game/geometry';
import { FULL } from '../src/game/sling';
import { STAMP_IDS, readStamp, stampLine } from '../src/game/stamps';
import type { InkChoice, PenId, Vec } from '../src/game/types';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const found = LEVELS.find((l) => l.id === args[0]);
if (!found) throw new Error('unknown level');
const onlyPen = flag('pen') as PenId | undefined;
const level = process.argv.includes('--free') ? { ...found, stamps: undefined } : onlyPen ? { ...found, pens: [onlyPen] } : found;
const tries = Number(args[1] ?? 400);
const family = args[2] ?? 'line';
const SECONDS = Number(args[3] ?? 10);
const pinCount = args[4] === 'nopins' ? 0 : (level.pins ?? 0);
const onlyInk = flag('ink') as InkChoice | undefined;
const inks = new Game(level).inks;
if (onlyInk && !inks.includes(onlyInk)) throw new Error(`this level only has ${inks.join(', ')}`);
const shapeCount = level.placing ? 0 : Number(flag('shapes') ?? 1);
const rubCount = process.argv.includes('--norub') ? 0 : Math.min(level.erasers ?? 0, shapeCount);
const cutCount = Math.min(level.knives ?? 0, Number(flag('cuts') ?? level.knives ?? 0));
const slingCount = level.pieces.filter((p) => p.sling).length;
const pullCount = slingCount ? Number(flag('pulls') ?? 1) : 0;
const tipCount = level.tilt ? Number(flag('tips') ?? 2) : 0;
const hopCount = Math.min(level.hops ?? 0, Number(flag('hops') ?? level.hops ?? 0));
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
  if (kind === 'rock') {
    const { at } = new Game(level!).slings!.slings[Math.floor(rnd() * slingCount)];
    const r = 0.15 + rnd() * 0.3;
    pts = Array.from({ length: 11 + Math.floor(rnd() * 3) * 10 }, (_, i) => [at[0] + Math.cos(i * 0.628) * r * (1 - i / 60), at[1] + 0.95 + Math.sin(i * 0.628) * r * (1 - i / 60)]);
  } else if (kind === 'ring') {
    const r = 0.1 + rnd() * 0.7;
    const [x, y] = [1 + rnd() * 8, 1 + rnd() * 12];
    pts = Array.from({ length: 13 }, (_, i) => [x + Math.cos(i * 0.524) * r, y + Math.sin(i * 0.524) * r]);
  } else if (kind === 'hood') {
    const [x, y, w, h] = [0.2 + rnd() * 7.5, 0.2 + rnd() * 12, 0.6 + rnd() * 1.6, 0.5 + rnd() * 1.4];
    pts = [[x, y], [x, y + h], [x + w, y + h], [x + w, y]];
  } else if (kind === 'vee') {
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

/** One of the ready-made shapes that are left, somewhere where there is room for it. */
function randomStamp(g: Game): Vec[] {
  const { left } = g.stamps!;
  for (let i = 0; left.length && i < 60; i++) {
    const pose = { id: left[Math.floor(rnd() * left.length)], at: [rnd() * 10, rnd() * 13] as Vec, turn: Math.floor(rnd() * 24) * 15 };
    if (g.stamps!.fits(pose)) return stampLine(pose);
  }
  return [[-1, -1], [-1, -1], [-1, -1]];
}

/** One ink per shape. Levels without a choice don't touch the random numbers, so their searches stay repeatable. */
const randomInk = (): InkChoice => onlyInk ?? (inks.length > 1 ? inks[Math.floor(rnd() * inks.length)] : inks[0]);

/** One pen per shape, where there is a choice. Levels without one don't touch the random numbers. */
const pens: PenId[] = [];
/** The pens of each attempt, by its first shape. */
const penned = new Map<Vec[], string>();
function randomPen(g: Game): void {
  const all = level.pens ?? [];
  if (all.length > 1) g.penPick = all[Math.floor(rnd() * all.length)];
  pens.push(g.penPick);
}

/** A pull some way below the pouch, or to its side: nobody shoots at their feet. Every other one is as far as it goes. */
function randomPull(): Tug {
  const a = Math.PI * (1 + rnd());
  const far = FULL * (rnd() < 0.5 ? 1 : 0.4 + 0.6 * rnd());
  return { at: rnd() < 0.5 ? 0 : rnd() * 6, sling: Math.floor(rnd() * slingCount), by: [Math.cos(a) * far, Math.sin(a) * far] };
}

/** Tipped to one side for a while, and then to the other as a rule. Every third time or so it comes level in between. */
function randomTips(): Array<{ at: number; to: number }> {
  const tips: Array<{ at: number; to: number }> = [];
  let side = rnd() < 0.5 ? -1 : 1;
  for (let at = rnd() * 1.5, i = 0; i < tipCount; i++) {
    tips.push({ at, to: side * level.tilt! });
    at += 0.5 + rnd() * 5;
    if (rnd() < 0.3 || i === tipCount - 1) {
      tips.push({ at, to: 0 });
      at += rnd() * 2;
    }
    if (rnd() < 0.8) side = -side;
  }
  return tips;
}

/** Straight through some spot of something drawn, wherever that is by now. */
function randomCut(g: Game): string {
  const bodies = g.drawn.filter((d) => !d.gone);
  if (!bodies.length) return '';
  const d = bodies[Math.floor(rnd() * bodies.length)];
  const link = d.rope && d.rope.links[Math.floor(rnd() * d.rope.links.length)];
  const { x, y } = (link?.body ?? d.body).getWorldPoint(new Vec2(...(link ? lerp(link.a, link.b, 0.5) : spotOn(d.points))));
  const a = rnd() * Math.PI;
  const [dx, dy] = [0.5 * Math.cos(a), 0.5 * Math.sin(a)];
  return g.cut([x - dx, y - dy], [x + dx, y + dy]) ? `cut at ${g.time.toFixed(2)} [${x.toFixed(2)}, ${y.toFixed(2)}] turned ${Math.round((a * 180) / Math.PI)}` : '';
}

/** Two loose things, whichever, change places at random moments: all the swaps the level has, or as many as `--swaps` says. */
const swapTimes = new WeakMap<Game, number[]>();
function randomSwap(g: Game): void {
  if (!g.swaps) return;
  if (!swapTimes.has(g)) swapTimes.set(g, Array.from({ length: Math.min(Number(flag('swaps') ?? 9), g.swaps.left) }, () => (rnd() < 0.3 ? 0 : rnd() * 6)).sort((a, b) => a - b));
  const times = swapTimes.get(g)!;
  while (times.length && g.time >= times[0]) {
    times.shift();
    const all = [...g.swaps.candidates()];
    const [a, b] = [all[Math.floor(rnd() * all.length)], all[Math.floor(rnd() * all.length)]];
    if (a && b && a !== b) g.swap(g.swaps.spotOn(a), g.swaps.spotOn(b, a));
  }
}

/**
 * On levels with frost: a pond is tapped at random moments, once more often than there are frosts, so that there may be a thaw among them.
 * `--frosts=0` leaves it out, which shows whether the level needs it.
 */
const frostPlans = new WeakMap<Game, number[]>();
function randomFrost(g: Game): void {
  if (!g.frosts || !g.pond?.water.length || flag('frosts') === '0') return;
  if (!frostPlans.has(g)) frostPlans.set(g, Array.from({ length: g.frosts.left + 1 }, () => rnd() * 6).sort((x, y) => x - y));
  const plan = frostPlans.get(g)!;
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    const r = g.pond.water[Math.floor(rnd() * g.pond.water.length)];
    g.frost([r.x + rnd() * r.w, r.y + r.h - 0.1]);
  }
}

/** Some hen that can, wherever she is by now. */
function randomHop(g: Game): string {
  const able = [...g.hops!.hoppers()].filter((h) => g.hops!.canHop(h));
  if (!able.length) return '';
  const { x, y } = able[Math.floor(rnd() * able.length)].body.getPosition();
  return g.hop([x, y]) ? `hop(${g.time.toFixed(2)}, ${x.toFixed(2)}, ${y.toFixed(2)})` : '';
}

/**
 * On levels with scarecrows each is stood somewhere at random where it can stand, most of them at once and the rest within a few
 * seconds. `--scares=0` leaves them out, which shows whether the level needs them.
 */
const scareCount = Math.min(level.scarecrows ?? 0, Number(flag('scares') ?? level.scarecrows ?? 0));
const scarePlans = new WeakMap<Game, number[]>();
function randomScares(g: Game): void {
  if (!scareCount) return;
  let plan = scarePlans.get(g);
  if (!plan) scarePlans.set(g, (plan = Array.from({ length: scareCount }, () => (rnd() < 0.7 ? 0 : rnd() * 4)).sort((a, b) => a - b)));
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    for (let k = 0; k < 40 && !g.scare([0.3 + rnd() * 9.4, rnd() * 13]); k++);
  }
}

/**
 * On levels with levers one of them is flipped at random moments, a third of them before the first shape: as often as the level allows, or up to three times
 * where there is no limit. `--flips=0` leaves that out, which shows whether the level needs it, and `--flips=2` has it done twice.
 */
const flipPlans = new WeakMap<Game, number[]>();
const flipped = new Map<Vec[], string[]>();
function randomFlips(g: Game, of: Vec[]): void {
  if (!g.levers) return;
  let plan = flipPlans.get(g);
  if (!plan) {
    const n = flag('flips') === undefined ? 1 + Math.floor(rnd() * Math.min(3, g.levers.left)) : Number(flag('flips'));
    flipPlans.set(g, (plan = Array.from({ length: n }, () => (rnd() < 0.33 ? 0 : rnd() * 6)).sort((a, b) => a - b)));
    flipped.set(of, []);
  }
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    const { x, y } = g.levers.levers[Math.floor(rnd() * g.levers.levers.length)].piece.body.getPosition();
    if (g.flip([x, y])) flipped.get(of)!.push(`flip(${g.time.toFixed(2)}, ${x}, ${y})`);
  }
}

/**
 * On levels with `clones` something or other is doubled, on any side, at random moments: a third of them at once, and the rest within six seconds.
 * `--clones=0` leaves that out, which shows whether the level needs it.
 */
const clonePlans = new WeakMap<Game, number[]>();
function randomClone(g: Game): void {
  if (!g.clones) return;
  if (!clonePlans.has(g)) clonePlans.set(g, Array.from({ length: Math.min(Number(flag('clones') ?? 9), g.clones.left) }, () => (rnd() < 0.35 ? 0 : rnd() * 6)).sort((a, b) => a - b));
  const plan = clonePlans.get(g)!;
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    const all = [...g.clones.candidates()];
    const thing = all[Math.floor(rnd() * all.length)];
    const spot = thing && g.clones.spotFor(thing, (['up', 'right', 'left', 'down'] as const)[Math.floor(rnd() * 4)]);
    if (spot) g.clone(spot);
  }
}

/**
 * On levels with gusts the wind blows at random moments in the first six seconds, mostly at something loose and now and then just anywhere, in steps
 * of 15 degrees: all the gusts the level has, or as many as `--gusts` says. `--gusts=0` shows whether the level needs them. With `--shapes=0` the first one
 * sets it all going.
 */
const gustPlans = new WeakMap<Game, number[]>();
const gustsOf = new WeakMap<Game, string[]>();
function randomGust(g: Game): void {
  if (!g.gusts) return;
  let plan = gustPlans.get(g);
  if (!plan) {
    plan = Array.from({ length: Math.min(Number(flag('gusts') ?? 9), g.gusts.left) }, (_, i) => (g.status === 'ready' && i === 0 ? 0 : rnd() * 6)).sort((a, b) => a - b);
    gustPlans.set(g, plan);
    gustsOf.set(g, []);
  }
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    const loose = [...g.pieces, ...g.drawn].filter((p) => p.body.isDynamic() && p.body.isActive());
    const at = loose[Math.floor(rnd() * loose.length)]?.body.getPosition();
    const from: Vec = at && rnd() < 0.8 ? [at.x + rnd() * 0.4 - 0.2, at.y + rnd() * 0.4 - 0.2] : [rnd() * 10, rnd() * 12];
    const a = (Math.floor(rnd() * 24) * Math.PI) / 12;
    const to: Vec = [from[0] + 1.6 * Math.cos(a), from[1] + 1.6 * Math.sin(a)];
    const show = (p: Vec) => `[${p.map((v) => v.toFixed(2)).join(', ')}]`;
    const when = g.time.toFixed(2);
    if (g.gust(from, to)) gustsOf.get(g)!.push(`gust(${when}, ${show(from)}, ${show(to)})`);
  }
}

/** Some loose thing that has moved goes back, at a random moment for each rewind the level has, or as many as `--rewinds` says. */
const rewindPlans = new WeakMap<Game, number[]>();
/** What was sent back, by the first shape of the attempt. */
const sentBack = new Map<Vec[], string>();
function randomRewind(g: Game, pts: Vec[]): void {
  if (!g.rewinds) return;
  if (!rewindPlans.has(g)) rewindPlans.set(g, Array.from({ length: Math.min(Number(flag('rewinds') ?? 9), g.rewinds.left) }, () => 1 + rnd() * (SECONDS - 4)).sort((a, b) => a - b));
  const plan = rewindPlans.get(g)!;
  while (plan.length && g.time >= plan[0]) {
    plan.shift();
    const all = [...g.rewinds.candidates()].filter((c) => g.rewinds!.then(c.body));
    if (!all.length) continue;
    const [x, y] = g.rewinds.spotOn(all[Math.floor(rnd() * all.length)]);
    if (g.rewind([x, y])) sentBack.set(pts, `${sentBack.get(pts) ?? ''}  rewind(${g.time.toFixed(2)}, ${x.toFixed(2)}, ${y.toFixed(2)})`);
  }
}

interface Tug {
  at: number;
  sling: number;
  /** From the pouch. */
  by: Vec;
}
interface Later {
  at: number;
  ink: InkChoice;
  pts: Vec[];
}
const wins: Array<{ pts: Vec[]; ink: InkChoice; pins: Vec[]; later: Later[]; rubs: number[]; tugs: string[]; tips: string[]; cuts: string[]; hops: string[]; gusts: string[]; t: number }> = [];
let drawable = 0;
for (let n = 0; n < tries; n++) {
  const g = new Game(level);
  const spot: Vec | null = level.placing && !process.argv.includes('--home') ? [level.placing.x + rnd() * level.placing.w, level.placing.y + rnd() * level.placing.h] : null;
  if (spot && !g.place(spot)) continue;
  const pts = g.placing ? [g.placing.at] : g.stamps ? randomStamp(g) : randomShape();
  const ink = (g.inkPick = randomInk());
  pens.length = 0;
  randomPen(g);
  if (shapeCount && !g.drawShape(pts)) continue;
  drawable++;
  const pins: Vec[] = [];
  while (pins.length < pinCount) {
    const p = spotOn(pts);
    // A second tap close to a pin would take it out again.
    if (pins.every((q) => dist(p, q) > PIN_REACH)) pins.push(p);
    else if (pathLength(pts) < 2 * PIN_REACH * pinCount) break;
  }
  if (shapeCount) for (const p of pins) g.tapPin(p);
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
  const pulls = Array.from({ length: pullCount }, randomPull).sort((a, b) => a.at - b.at);
  const tugs: string[] = [];
  const tipping = randomTips();
  const cutting = Array.from({ length: cutCount }, () => rnd() * 8).sort((a, b) => a - b);
  const cuts: string[] = [];
  const tips = tipping.map(({ at, to }) => `${at.toFixed(1)}: ${to}`);
  const hopping = Array.from({ length: hopCount }, (_, i) => (i || shapeCount ? rnd() * 8 : 0)).sort((a, b) => a - b);
  const hops: string[] = [];
  if (hopping.length && g.status === 'ready') hops.push(randomHop(g), ...hopping.splice(0, 1).map(() => ''));
  if (!shapeCount && g.gusts) randomGust(g);
  for (let i = 0; i < SECONDS * 60 && (g.status === 'running' || (pulls.length && g.status === 'ready')); i++) {
    // Nothing moves before something is let go, so there is nothing to wait for either.
    if (pulls.length && (g.time >= pulls[0].at || g.status === 'ready') && g.slings!.isCalm(pulls[0].sling)) {
      const { sling, by } = pulls.shift()!;
      const to: Vec = [0, 1].map((k) => +(g.slings!.slings[sling].at[k] + by[k]).toFixed(2)) as Vec;
      if (g.shoot({ sling, to })) tugs.push(`${sling} to [${to}] at ${g.time.toFixed(2)}`);
    } else if (g.status === 'ready') break;
    while (waiting.length && g.time >= waiting[0].at) {
      const next = waiting.shift()!;
      g.inkPick = next.ink;
      randomPen(g);
      if (g.stamps) next.pts = randomStamp(g);
      g.drawShape(next.pts);
    }
    while (cutting.length && g.time >= cutting[0]) {
      cutting.shift();
      cuts.push(randomCut(g));
    }
    while (tipping.length && g.time >= tipping[0].at) g.tip(tipping.shift()!.to);
    rubs.forEach((at, i) => g.time >= at && g.shapes[i] && !g.shapes[i].gone && g.rubOut(g.shapes[i]));
    randomSwap(g);
    while (hopping.length && g.time >= hopping[0]) hops.push(randomHop(g), ...hopping.splice(0, 1).map(() => ''));
    randomSwap(g);
    randomFrost(g);
    randomScares(g);
    randomFlips(g, pts);
    randomClone(g);
    randomGust(g);
    randomRewind(g, pts);
    g.step();
  }
  if (g.status === 'won' && (!process.argv.includes('--bonus') || g.bonusMet)) wins.push({ pts, ink, pins, later, rubs, tugs, tips, cuts, hops, gusts: gustsOf.get(g) ?? [], t: g.time });
  if ((level.pens?.length ?? 0) > 1) penned.set(pts, pens.join(', '));
}
wins.sort((a, b) => a.t - b.t);
console.log(`${level.id}: ${wins.length}/${drawable} random ${shapeCount > 1 ? 'attempts' : level.placing ? 'places' : 'lines'} win`);
for (const w of wins.slice(0, 8)) {
  const show = (l: Vec[]) => {
    const stamp = level.stamps && readStamp(l, STAMP_IDS);
    return stamp ? `${stamp.id} [${stamp.at.map((v) => +v.toFixed(2))}] turned ${Math.round(stamp.turn)}` : JSON.stringify(l.map((p) => p.map((v) => +v.toFixed(2))));
  };
  const name = (ink: InkChoice) => (inks.length > 1 ? `${ink} ` : '');
  const more = w.later.map((s) => `  then at ${s.at.toFixed(1)} ${name(s.ink)}${show(s.pts)}`).join('');
  const gone = w.rubs.map((at, i) => `  rub ${i} at ${at.toFixed(2)}`).join('');
  const flown = w.tugs.map((s) => `  pull ${s}`).join('');
  console.log(`  t=${w.t.toFixed(2)}  ${shapeCount ? name(w.ink) + show(w.pts) : level.placing ? `from ${show(w.pts)}` : ''}${w.pins.length ? `  pins ${show(w.pins)}` : ''}${more}${gone}${flown}${w.cuts.filter(Boolean).map((s) => `  ${s}`).join('')}${w.hops.filter(Boolean).map((s) => `  ${s}`).join('')}${w.gusts.map((s) => `  ${s}`).join('')}${w.tips.length ? `  tips ${w.tips.join(', ')}` : ''}`);
  if (flipped.get(w.pts)?.length) console.log(`    ${flipped.get(w.pts)!.join('  ')}`);
  if (sentBack.has(w.pts)) console.log(`  ${sentBack.get(w.pts)}`);
  if (penned.has(w.pts)) console.log(`    pens: ${penned.get(w.pts)}`);
}

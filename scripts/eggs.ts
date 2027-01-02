/**
 * Looks for a place to hide a chapter's golden egg (src/game/goldenEggs.ts), and a way to find it there.
 *   npx tsx scripts/eggs.ts <chapter | levelId ...> [--seconds=20] [--show=4] [--seed=1] [--clear=0.6] [--sure=14] [--json=file]
 * It plays each level over and over, with its known solutions (cuts, whistles and all) bent, moved and added to at random, and notes where loose things go in
 * the attempts that win. The places it prints are off the usual ways, reached by some of those attempts, and still found when that
 * attempt is repeated with a shaky hand (see hand.ts). For each: how far it is from anywhere the known solutions come (m), how many
 * of the random wins pass it, how many of 16 shaky ones find it, and the script. Look at a place before using it: it should need an idea.
 * `--clear` is how far from the usual ways it has to be (m), and `--sure` how many of the shaky ones have to find it.
 */
import { AABB, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import { writeFileSync } from 'node:fs';
import { EGG_R } from '../src/game/golden';
import type { Game } from '../src/game/engine';
import { DEG, dist } from '../src/game/geometry';
import { LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { readStamp, stampLine } from '../src/game/stamps';
import type { LevelDef, Vec } from '../src/game/types';
import { BONUS_SOLUTIONS } from '../tests/bonusSolutions';
import { replay } from '../tests/replay';
import type { ScriptedShape } from '../tests/shapes';
import { SOLUTIONS } from '../tests/solutions';
import { dice, shaken } from './hand';

const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name: string, or: number) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? or);
const SECONDS = flag('seconds', 20);
const SHOW = flag('show', 4);
const rnd = dice(flag('seed', 1) * 7919);
/** The places that are tried are this far apart (m). */
const GRID = 0.25;
/** An egg isn't hidden right beside where the usual solution goes. */
const CLEAR = flag('clear', 0.6);
/** So many of 16 shaky hands have to find it. */
const SURE = flag('sure', 14);
/** How long an attempt may take. */
const LONG = 24;

const bell = () => (rnd() + rnd() + rnd() - 1.5) * 1.3;
const pick = <T>(from: readonly T[]): T => from[Math.floor(rnd() * from.length)];
const near = (v: number) => +v.toFixed(2);

const circle = new CircleShape(new Vec2(0, 0), EGG_R);

/** Every place on a board, by number, and which of them something loose has touched. */
class Sweep {
  readonly wide = Math.floor(9.2 / GRID) + 1;
  readonly at = (i: number): Vec => [near(0.4 + (i % this.wide) * GRID), near(0.4 + Math.floor(i / this.wide) * GRID)];
  readonly touched = new Set<number>();
  constructor(readonly height: number) {}

  note(game: Game, fixed = false): void {
    // The note at the top of the board would cover anything higher.
    const high = Math.floor((this.height - 2.8) / GRID);
    for (const { body } of [...game.pieces, ...(game.silos?.grains ?? [])]) {
      if (fixed ? body.isDynamic() : !body.isDynamic() || !body.isActive()) continue;
      for (let f = body.getFixtureList(); f; f = f.getNext()) {
        if (f.isSensor()) continue;
        const shape = f.getShape();
        for (let c = 0; c < shape.getChildCount(); c++) {
          const box = new AABB(new Vec2(), new Vec2());
          shape.computeAABB(box, body.getTransform(), c);
          const from = (v: number) => Math.max(0, Math.ceil((v - EGG_R - 0.4) / GRID));
          const to = (v: number, most: number) => Math.min(most, Math.floor((v + EGG_R - 0.4) / GRID));
          for (let y = from(box.lowerBound.y); y <= to(box.upperBound.y, high); y++) {
            for (let x = from(box.lowerBound.x); x <= to(box.upperBound.x, this.wide - 1); x++) {
              const i = y * this.wide + x;
              if (this.touched.has(i)) continue;
              const [px, py] = this.at(i);
              if (testOverlap(shape, c, circle, 0, body.getTransform(), new Transform(new Vec2(px, py), 0))) this.touched.add(i);
            }
          }
        }
      }
    }
  }
}

/** Play it, and say where loose things went if it won. */
function played(level: LevelDef, script: ScriptedShape[], sweep = new Sweep(level.tall ?? 14), anyhow = false, shaky = false) {
  const { game, drawable } = replay(level, script, LONG, (g, i) => (i % 3 === 0 || g.status === 'won') && sweep.note(g));
  return anyhow || ((drawable || shaky) && game.status === 'won') ? { sweep, game } : null;
}

/** Something more to draw: anywhere, or in the way of what is moving. */
function extra(level: LevelDef, height: number, paths: Vec[]): ScriptedShape {
  const [px, py] = paths.length && rnd() < 0.6 ? pick(paths) : [0.3 + rnd() * 9.4, 0.3 + rnd() * (height - 1.5)];
  const [x, y] = [px + bell() * 0.5, py + bell() * 0.5];
  const [w, h] = [bell() * 3, bell() * 3];
  const kind = pick(['dot', 'line', 'line', 'vee', 'heap']);
  const points: Vec[] =
    kind === 'dot'
      ? [[x, y]]
      : kind === 'line'
        ? [[x, y], [x + w, y + h]]
        : kind === 'vee'
          ? [[x, y], [x + w, y + h], [x + 2 * w, y]]
          : Array.from({ length: 5 + Math.floor(rnd() * 8) }, (_, i): Vec => [x + (i % 2) * (0.5 + Math.abs(w) / 3), y + i * 0.2]);
  return { at: rnd() < 0.5 ? 0 : near(rnd() * 6), points: points.map((p): Vec => [near(p[0]), near(p[1])]), ...(level.inks && { ink: pick(level.inks) }) };
}

/** Anywhere the piece can be put. */
function spot({ placing }: LevelDef): Vec {
  const { x, y, w, h } = placing!;
  return [near(x + rnd() * w), near(y + rnd() * h)];
}

/** One of the levers there are. */
const aLever = (level: LevelDef): Vec => pick(level.pieces.filter((p) => p.lever).map((p): Vec => [p.x, p.y]));

/** A known solution, changed at random. */
function bent(level: LevelDef, solutions: ScriptedShape[][], paths: Vec[]): ScriptedShape[] {
  const height = level.tall ?? 14;
  const wild = rnd() < 0.5 ? 1 : 0.4;
  const script = pick(solutions).map((s): ScriptedShape => {
    if (rnd() < 0.25) return { ...s };
    const more: Partial<ScriptedShape> = {};
    if (s.at) more.at = near(Math.max(0, s.at + bell() * wild));
    if (s.rub !== undefined) more.rub = near(Math.max(0, s.rub + bell() * wild));
    if (s.place) return { ...s, place: spot(level) };
    if (s.cut) {
      const [dx, dy] = [bell() * wild, bell() * wild];
      const swing = (p: Vec): Vec => [near(p[0] + dx + bell() * wild), near(p[1] + dy + bell() * wild)];
      return { ...s, ...more, cut: { from: swing(s.cut.from), to: swing(s.cut.to) } };
    }
    if (s.whistle) return { ...s, ...more, whistle: [near(s.whistle[0] + bell() * wild), near(s.whistle[1] + bell() * wild)] };
    // A line each, for the moves that are a tap somewhere.
    const astray = ([x, y]: Vec): Vec => [near(x + bell() * wild), near(y + bell() * wild)];
    if (s.hop) return { ...s, ...more, hop: astray(s.hop) };
    if (s.swap) return { ...s, ...more, swap: { a: astray(s.swap.a), b: astray(s.swap.b) } };
    if (s.frost) return { ...s, ...more, frost: astray(s.frost) };
    if (s.scare) return { ...s, ...more, scare: astray(s.scare) };
    if (s.rewind) return { ...s, ...more, rewind: astray(s.rewind) };
    if (s.gust) return { ...s, ...more, gust: { at: astray(s.gust.at), to: astray(s.gust.to) } };
    if (s.clone) return { ...s, ...more, clone: astray(s.clone) };
    if (s.flip) return { ...s, ...more, flip: rnd() < 0.8 ? s.flip : aLever(level) };

    // The buttons know all the way or not at all.
    if (s.tip !== undefined) return { ...s, ...more };
    if (s.pull) return { ...s, ...more, pull: { ...s.pull, to: [near(s.pull.to[0] + bell() * wild), near(s.pull.to[1] + bell() * wild)] } };
    const [dx, dy] = [bell() * wild, bell() * wild];
    const pose = level.stamps && readStamp(s.points, level.stamps);
    if (pose) return { ...s, ...more, points: stampLine({ id: pose.id, at: [near(pose.at[0] + dx), near(pose.at[1] + dy)], turn: pose.turn + (rnd() < 0.4 ? pick([-30, -15, 15, 30, 90]) : 0) }) };
    const middle = [0, 1].map((k) => s.points.reduce((n, p) => n + p[k], 0) / s.points.length);
    const size = rnd() < 0.5 ? 1 : 1 + bell() * 0.5 * wild;
    const turn = rnd() < 0.7 ? 0 : bell() * 30 * wild * DEG;
    const loose = s.points.length < 7 && rnd() < 0.4 ? 0.5 * wild : 0;
    const move = ([x, y]: Vec, slack = loose): Vec => {
      const [u, v] = [(x - middle[0]) * size, (y - middle[1]) * size];
      return [near(middle[0] + u * Math.cos(turn) - v * Math.sin(turn) + dx + bell() * slack), near(middle[1] + u * Math.sin(turn) + v * Math.cos(turn) + dy + bell() * slack)];
    };
    return { ...s, ...more, points: s.points.map((p) => move(p)), pins: s.pins?.map((p) => move(p, 0)) };
  });
  // Most whistles are meant for something, wherever that is by then.
  for (const [i, s] of script.entries()) {
    if (!s.whistle || rnd() < 0.3) continue;
    const loose = attempt(() => replay(level, script.slice(0, i), s.at).game.pieces.filter((p) => p.body.isDynamic() && p.body.isActive()));
    const { x, y } = loose?.length ? pick(loose).body.getPosition() : { x: s.whistle[0], y: s.whistle[1] };
    s.whistle = [near(x), near(y)];
  }
  // A lever can be flipped once more or once less.
  if (level.pieces.some((p) => p.lever) && rnd() < 0.35) {
    const at = rnd() < 0.3 ? 0 : near(rnd() * 7);
    script.splice(script.findLastIndex((s) => s.at <= at) + 1, 0, { at, points: [], flip: aLever(level) });
  }
  if (!level.stamps && !level.dots && !level.placing) {
    for (let chance = 0.6; rnd() < chance; chance /= 2) {
      const e = extra(level, height, paths);
      const last = script.findLastIndex((s) => s.at <= e.at && !s.flag);
      script.splice(script.some((s) => s.flag) ? 0 : last + 1, 0, script.some((s) => s.flag) ? { ...e, at: 0 } : e);
    }
  }
  return script;
}

interface Place {
  level: string;
  at: Vec;
  far: number;
  /** Of the random wins, how many pass it. */
  share: number;
  sure: number;
  shapes: number;
  script: ScriptedShape[];
}

function search(level: LevelDef): Place[] {
  const height = level.tall ?? 14;
  const usual = new Sweep(height);
  const known = [SOLUTIONS[level.id], BONUS_SOLUTIONS[level.id]].filter(Boolean);
  const hand = dice(4242);
  for (const s of known) {
    played(level, s, usual, true);
    for (let i = 0; i < 3; i++) {
      // Where a try that fails ends up doesn't matter: it finds nothing.
      const win = played(level, shaken(level, s, hand), undefined, false, true);
      win?.sweep.touched.forEach((n) => usual.touched.add(n));
    }
  }
  const open = new Sweep(height);
  const taken = new Sweep(height);
  replay(level, known[0], 1 / 60, (g) => taken.note(g, true));
  const usually = [...usual.touched].map(open.at);
  const far = new Map<number, number>();
  const lone = (i: number) => {
    if (!far.has(i)) far.set(i, Math.min(9, ...usually.map((p) => dist(p, open.at(i)))));
    return far.get(i)!;
  };
  const fits = (i: number) => !usual.touched.has(i) && !taken.touched.has(i) && lone(i) >= CLEAR;

  /** How often the changed solutions win, and pass each place. */
  let [tries, wins] = [0, 0];
  const passed = new Map<number, number>();
  /** The surest way to each place, the one with the fewest shapes of those that are as sure. */
  const best = new Map<number, { sure: number; script: ScriptedShape[] }>();
  /** Ways that got somewhere new are changed further. */
  const pool: ScriptedShape[][] = [];
  const most = Math.max(...known.map((s) => s.length)) + 2;
  for (const until = performance.now() + 1000 * SECONDS; performance.now() < until; ) {
    const further = pool.length > 0 && rnd() < 0.5;
    const script = bent(level, further ? pool.slice(-40) : known, usually);
    const reach = (p: Vec) => p[0] >= 0.1 && p[0] <= 9.9 && p[1] >= 0.1 && p[1] <= height - 0.1;
    if (script.length > most || !script.every((s) => s.points.every(reach))) continue;
    const win = attempt(() => played(level, script));
    if (!further) tries++;
    if (!win) continue;
    if (!further) wins++;
    const there = [...win.sweep.touched].filter(fits);
    if (!further) for (const i of there) passed.set(i, (passed.get(i) ?? 0) + 1);
    const better = (i: number) => !best.has(i) || best.get(i)!.script.length > script.length;
    if (!there.some(better)) continue;
    const sure = steadiness(level, script, there);
    let isNew = false;
    for (const [i, n] of sure) {
      const had = best.get(i);
      if (had && (had.script.length < script.length || (had.script.length === script.length && had.sure >= n))) continue;
      best.set(i, { sure: n, script });
      isNew ||= !had;
    }
    if (isNew) pool.push(script);
  }

  // Higher than anything usually gets there is where it takes an idea. What next to nothing gets to is mostly luck.
  const peak = (i: number) => Math.max(0, ...usually.filter((p) => Math.abs(p[0] - open.at(i)[0]) < 0.6).map((p) => p[1]));
  const odd = level.difficulty === 'easy' ? 3 : level.difficulty === 'medium' ? 3.7 : 4.5;
  const share = (i: number) => (passed.get(i) ?? 0) / Math.max(1, wins);
  const extras = (i: number) => Math.max(0, best.get(i)!.script.length - known[0].length);
  /** Right in the way of what passes, so that it is hit and not grazed. */
  const middle = (i: number) => [i - 1, i + 1, i - open.wide, i + open.wide].filter((n) => best.has(n)).length;
  const worth = (i: number) => {
    const rare = -Math.log(Math.max(share(i), 1 / (wins + 2)));
    return Math.min(3, lone(i)) + 0.5 * Math.min(odd, rare) - 0.4 * Math.max(0, rare - odd - 1) + (open.at(i)[1] > peak(i) ? 1.2 : 0) + 0.3 * middle(i) - 0.5 * extras(i);
  };
  const found: Place[] = [];
  for (const i of [...best.keys()].sort((a, b) => worth(b) - worth(a))) {
    if (found.length >= SHOW) break;
    const at = open.at(i);
    if (found.some((f) => dist(f.at, at) < 1.2)) continue;
    let { sure, script } = best.get(i)!;
    // Shapes that were drawn for nothing go.
    for (let k = script.length - 1; k >= 0 && script.length > 1; k--) {
      const less = script.filter((_, n) => n !== k);
      const still = steadiness(level, less, [i]).get(i) ?? 0;
      if (still >= Math.min(15, sure)) [sure, script] = [still, less];
    }
    found.push({ level: level.id, at, far: near(lone(i)), share: +share(i).toFixed(3), sure, shapes: script.length, script });
  }
  console.log(`${level.id}: ${wins} of ${tries} win, ${best.size} places`);
  for (const p of found) console.log(`  [${p.at}] ${p.far} m off, ${(100 * p.share).toFixed(1)}% pass it, ${p.sure}/16  ${JSON.stringify(p.script)}`);
  return found;
}

/** Some changes ask for what can't be done. */
function attempt<T>(play: () => T): T | null {
  try {
    return play();
  } catch {
    return null;
  }
}

/** Nobody draws two shapes at once: what follows another comes up to a second after it. */
function unhurried(level: LevelDef, script: ScriptedShape[], hand: () => number): ScriptedShape[] {
  // Pins are for drawing in peace.
  if (level.pins) return script;
  let from = 0;
  return script.map((s, i) => {
    const wait = i ? hand() : 0;
    if (s.flag) return s;
    from = Math.max(s.at, i ? from + 0.2 : 0) + wait * 0.8;
    return { ...s, at: from };
  });
}

/** Of these places, the ones that enough of 16 shaky hands pass on the way to a win, and how many do. */
function steadiness(level: LevelDef, script: ScriptedShape[], places: number[]): Map<number, number> {
  const hand = dice(4242);
  const sure = new Map(places.map((i) => [i, 0]));
  for (let n = 1; n <= 16 && sure.size; n++) {
    const win = attempt(() => played(level, unhurried(level, shaken(level, script, hand), hand), undefined, false, true));
    for (const [i, had] of [...sure]) {
      const now = had + (win?.sweep.touched.has(i) ? 1 : 0);
      if (n - now > 16 - SURE) sure.delete(i);
      else sure.set(i, now);
    }
  }
  return sure;
}

const wanted = LEVELS.filter((l) => names.includes(l.id) || names.includes(sectionOf(l)));
if (!wanted.length) throw new Error(`a chapter (${SECTIONS.map((s) => s.id).join(', ')}) or the id of a level`);
const all = wanted.flatMap(search);
const file = process.argv.find((a) => a.startsWith('--json='))?.slice(7);
if (file) writeFileSync(file, JSON.stringify(all));

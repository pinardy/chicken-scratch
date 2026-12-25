import { pathLength } from '../src/game/geometry';
import type { Vec } from '../src/game/types';
import { DuoGame, type DuoBoard, type Hand, type Stroke } from '../src/fair/duo/duoGame';

/**
 * Two simple players for hen against fox, to see whether a board is fair. Each thinks of a few random things to draw, tries
 * them out in the head, and draws the best with a hand that is not quite steady.
 */

export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Where the hen comes by if nothing is drawn, as both can see for themselves after a round or two. */
const paths = new Map<DuoBoard, Vec[]>();
function pathOf(board: DuoBoard): Vec[] {
  let path = paths.get(board);
  if (!path) {
    const seen: Vec[] = (path = []);
    DuoGame.run(board, [], (game) => {
      const { x, y } = game.body('hen')!.getPosition();
      if (game.steps % 6 === 0) seen.push([x, y]);
    });
    paths.set(board, path);
  }
  return path;
}

/**
 * A shape somebody might draw: mostly a line, else a hook or a wedge, and now and then a dot or a scribble for its weight. More
 * often than not it goes right through where she comes by, or close to it.
 */
function anyShape(rnd: () => number, most: number, path: Vec[]): Vec[] {
  const near = rnd() < 0.6 ? path[Math.floor(rnd() * path.length)] : null;
  const at = (): Vec => (near ? [near[0] + (rnd() - 0.5) * 3, near[1] + (rnd() - 0.6) * 3] : [0.2 + rnd() * 9.6, 0.4 + rnd() * 12]);
  const from = at();
  const kind = rnd();
  if (kind < 0.06) return [from];
  if (kind < 0.16) {
    const [w, h] = [0.4 + rnd() * 0.8, 0.3 + rnd() * 0.7];
    return Array.from({ length: 4 + Math.floor(rnd() * 5) }, (_, i): Vec => [from[0] + (i % 2) * w, from[1] + (i * h) / 5]);
  }
  const step = (p: Vec): Vec => {
    const a = near && p === from ? Math.atan2(near[1] - p[1], near[0] - p[0]) + (rnd() - 0.5) : rnd() * Math.PI * 2;
    const far = 0.6 + rnd() * Math.min(5, most);
    return [Math.min(9.8, Math.max(0.2, p[0] + Math.cos(a) * far)), Math.min(13.5, Math.max(0.2, p[1] + Math.sin(a) * far * 0.8))];
  };
  const next = step(from);
  return kind < 0.7 ? [from, next] : [from, next, step(next)];
}

const nudged = (points: Vec[], rnd: () => number, by: number): Vec[] => {
  const [dx, dy] = [(rnd() - 0.5) * 2 * by, (rnd() - 0.5) * 2 * by];
  return points.map(([x, y]): Vec => [x + dx + (rnd() - 0.5) * 0.04, y + dy + (rnd() - 0.5) * 0.04]);
};

/** Draw these shapes on top of what is there, as far as they can be. */
export function draw(board: DuoBoard, hand: Hand, before: readonly Stroke[], shapes: Vec[][]): Stroke[] {
  const game = new DuoGame(board, hand, before);
  for (const s of shapes) game.drawShape(s);
  return game.strokes;
}

/** One or two shapes that can be drawn there, more or less as they were meant. */
export function anyPlay(board: DuoBoard, hand: Hand, rnd: () => number): Vec[][] {
  const { metres } = board.kits[hand];
  for (;;) {
    const shapes = Array.from({ length: rnd() < 0.6 ? 1 : 2 }, () => anyShape(rnd, metres, pathOf(board)));
    const drawn = draw(board, hand, [], shapes);
    const wanted = Math.min(metres, shapes.reduce((sum, s) => sum + pathLength(s), 0));
    const got = drawn.reduce((sum, s) => sum + s.cost, 0);
    if (drawn.length === shapes.length && got > 0.75 * wanted) return shapes;
  }
}

const hers = (board: DuoBoard, strokes: Stroke[]) => DuoGame.run(board, strokes).status === 'won';

export interface Duel {
  /** The share of rounds that the hen wins, when both think of so many things to draw. */
  share: (thoughts: number, rounds?: number) => number;
  /** With nothing on the board. */
  alone: boolean;
  /** The share of all the hen's plays that work when the fox draws nothing. */
  free: number;
  /** The share that works against each of the fox's plays, the worst for her first. */
  against: number[];
}

/** Try `foxes` things for the fox to draw, each against `hens` for the hen. */
export function duel(board: DuoBoard, foxes: number, hens: number, seed: number, tell = false): Duel {
  const rnd = dice(seed);
  const F = Array.from({ length: foxes }, () => anyPlay(board, 0, rnd));
  const H = Array.from({ length: hens }, () => anyPlay(board, 1, rnd));
  /** What each comes to as it is thought out, and as it is drawn. */
  const plan: boolean[][] = [];
  const real: boolean[][] = [];
  for (const f of F) {
    const there = draw(board, 0, [], f);
    const row = H.map((h) => hers(board, draw(board, 1, there, h)));
    plan.push(row);
    real.push(row.map((won, i) => won && hers(board, draw(board, 1, draw(board, 0, [], f.map((s) => nudged(s, rnd, 0.1))), H[i].map((s) => nudged(s, rnd, 0.1))))));
  }
  const pick = (n: number) => Math.floor(rnd() * n);
  const share = (k: number, rounds = 4000) => {
    let won = 0;
    for (let n = 0; n < rounds; n++) {
      // The fox expects her to come up with any of the things he can think of for her.
      const fears = Array.from({ length: k }, () => pick(hens));
      const options = Array.from({ length: k }, () => pick(foxes));
      const worth = (f: number) => fears.reduce((sum, h) => sum + (plan[f][h] ? 1 : 0), 0);
      const f = options.reduce((a, b) => (worth(b) < worth(a) ? b : a));
      const ideas = Array.from({ length: k }, () => pick(hens));
      const h = ideas.find((i) => plan[f][i]) ?? ideas[0];
      if (real[f][h]) won++;
    }
    return won / rounds;
  };
  const free = H.map((h) => hers(board, draw(board, 1, [], h)));
  const result: Duel = {
    share,
    alone: hers(board, []),
    free: free.filter(Boolean).length / hens,
    against: plan.map((row) => row.filter(Boolean).length / hens).sort((a, b) => a - b),
  };
  if (tell) {
    const pc = (n: number) => `${Math.round(100 * n)}%`;
    console.log(`${board.level.id}: alone ${result.alone ? 'hen' : 'fox'}, hen with no fox ${pc(result.free)}, against fox ${pc(result.against.reduce((a, b) => a + b) / foxes)}, worst ${result.against.slice(0, 6).map(pc)}`);
    console.log('  hen wins with thoughts', [1, 2, 3, 5, 8, 12, 20].map((k) => `${k}: ${pc(share(k))}`).join('  '));
    const best = H.map((h, i) => ({ h, n: plan.filter((r) => r[i]).length })).sort((a, b) => b.n - a.n).slice(0, 2);
    const show = (p: Vec[][]) => JSON.stringify(p.map((s) => s.map((v) => v.map((c) => +c.toFixed(1)))));
    for (const { h, n } of best) console.log(`  hen ${n}/${foxes} ${show(h)}`);
    const worst = F.map((f, i) => ({ f, n: plan[i].filter(Boolean).length })).sort((a, b) => a.n - b.n).slice(0, 2);
    for (const { f, n } of worst) {
      const { tries, answers } = answer(board, f, rnd, 200, 3);
      console.log(`  fox ${n}/${hens} ${show(f)}  answers ${answers.length} in ${tries}: ${show(answers[0] ?? [])}`);
    }
  }
  return result;
}

/** Look for things that she can still do about what the fox has drawn. */
export function answer(board: DuoBoard, fox: Vec[][], rnd: () => number, most: number, enough = 1): { tries: number; answers: Vec[][][] } {
  const there = draw(board, 0, [], fox);
  const answers: Vec[][][] = [];
  let tries = 0;
  while (tries < most && answers.length < enough) {
    tries++;
    const play = anyPlay(board, 1, rnd);
    if (hers(board, draw(board, 1, there, play))) answers.push(play);
  }
  return { tries, answers };
}

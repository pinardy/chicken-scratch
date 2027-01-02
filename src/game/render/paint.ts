import { isAnimal } from '../animals';
import type { DrawnShape, Game, PieceInstance, Pose } from '../engine';
import { isHen } from '../followers';
import { dist, lerp, pathLength } from '../geometry';
import { SHAKE_TIME, SPLASH_TIME, isOpen, lidOf, lieOf, type Nest, type Pot } from '../paint';
import type { Rope } from '../rope';
import { STROKE_W } from '../stroke';
import { turnOf } from '../turns';
import type { PieceDef, Vec } from '../types';
import { outlineOf } from './animals';
import { jellyPath } from './jelly';
import { piecePath } from './pieces';
import { COLORS, INK_INSET, SH, TAU, trace } from './theme';

/**
 * Paint: the pots, the showers under them, the nests with a lid, and whatever has got a colour (paint.ts).
 *
 * Every colour comes with a mark, and both are on all of these. Yellow is a spot and blue a ring, and what the two make when they are mixed, green,
 * is a spot in a ring. Each mark is the same whichever way up it is, as painted things roll. In shades of grey the four are as far apart as they can be.
 */
interface Dye {
  fill: string;
  /** Around it, and for a mark right on the board. */
  edge: string;
  /** The mark on it. */
  mark: string;
}
const DYE: Record<number, Dye> = {
  1: { fill: '#df3b2e', edge: '#6b150e', mark: '#fffaf0' },
  2: { fill: '#ffdc3a', edge: '#7a5200', mark: '#2b1a12' },
  3: { fill: '#1f3fa8', edge: '#0d1d57', mark: '#fffaf0' },
  4: { fill: '#5fbf55', edge: '#1d5418', mark: '#2b1a12' },
};
export const lookOf = (colour: number): Dye => DYE[colour] ?? DYE[1];

const TIN = { fill: '#d5dbe0', dark: '#98a4b0', edge: '#39414c' };
/** In the dark. */
const PALE = 'rgba(226, 234, 255, 0.92)';

/** How fast paint falls, for show (m/s), and how far apart the marks in it are (m). */
const FALLS = 3.2;
const EVERY = 1.5;
/** A step this big between two rays (m), and the paint falls past something. */
const JUMP = 0.3;
/** It runs this far over what it falls on, so that no gap is left at anything round (m). */
const OVER = 0.05;
/** A blob of paint on a line, and how far apart those are. */
const BLOB = 0.17;
const BLOBS = 1.1;

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ marks

const STAR: Vec[] = Array.from({ length: 10 }, (_, i): Vec => {
  const a = TAU / 4 + (i / 10) * TAU;
  const r = i % 2 ? 0.46 : 1.08;
  return [r * Math.cos(a), r * Math.sin(a) - 0.05];
});

/** Add the mark of a colour to the path, this big from the middle out. Fill it by the `evenodd` rule. */
export function markPath(ctx: Pick<Ctx, 'moveTo' | 'lineTo' | 'arc' | 'closePath'>, colour: number, r: number, [x, y]: Vec = [0, 0]): void {
  const disc = (size: number) => {
    ctx.moveTo(x + size * r, y);
    ctx.arc(x, y, size * r, 0, TAU);
  };
  if (colour === 1) {
    STAR.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * r, y + b * r) : ctx.moveTo(x + a * r, y + b * r)));
    ctx.closePath();
  } else if (colour === 2) disc(0.68);
  else {
    disc(1);
    disc(0.64);
    if (colour === 4) disc(0.34);
  }
}

function mark(ctx: Ctx, colour: number, r: number, at: Vec, color: string): void {
  ctx.beginPath();
  markPath(ctx, colour, r, at);
  ctx.fillStyle = color;
  ctx.fill('evenodd');
}

/** A blob of the colour with its mark in it. */
function badge(ctx: Ctx, colour: number, at: Vec, r: number, line = 0.035): void {
  const look = lookOf(colour);
  ctx.beginPath();
  ctx.arc(at[0], at[1], r, 0, TAU);
  ctx.fillStyle = look.fill;
  ctx.fill();
  ctx.strokeStyle = look.edge;
  ctx.lineWidth = line;
  ctx.stroke();
  mark(ctx, colour, r * 0.68, at, look.mark);
}

// -------------------------------------------------------------- pots and paint

/** The showers and the pots they come from. `still` is for people who prefer less motion. */
export function paintShowers(ctx: Ctx, game: Game, still: boolean): void {
  const { paint } = game;
  if (!paint) return;
  const flow = still ? 0 : paint.time + game.alpha / 60;
  for (const p of paint.pots) paintShower(ctx, p, flow, paint.time > 0 && !still);
  for (const p of paint.pots) paintPot(ctx, p);
}

/** The rays that fall on the same thing, as the lines along which the paint ends there. */
function runsOf(p: Pot): Array<{ i: number; n: number }> {
  const runs: Array<{ i: number; n: number }> = [];
  p.far.forEach((far, i) => {
    const run = runs.at(-1);
    if (far <= 0) return;
    if (run && run.i + run.n === i && Math.abs(far - p.far[i - 1]) < JUMP) run.n++;
    else runs.push({ i, n: 1 });
  });
  return runs;
}

function paintShower(ctx: Ctx, p: Pot, flow: number, falling: boolean): void {
  const look = lookOf(p.colour);
  const [dx, dy] = p.dir;
  const n = p.from.length;
  const wide = (2 * p.half) / n;
  /** From the side of a ray to a spot so far along it. */
  const at = (i: number, side: number, far: number): Vec => [p.from[i][0] + dx * far - dy * side * wide, p.from[i][1] + dy * far + dx * side * wide];
  for (const { i: first, n: many } of runsOf(p)) {
    const rays = Array.from({ length: many }, (_, k) => first + k);
    const end = (i: number) => p.far[i] + (p.met[i] ? OVER : 0);
    ctx.beginPath();
    trace(ctx, [...rays.flatMap((i): Vec[] => [at(i, -0.5, -0.04), at(i, 0.5, -0.04)]), ...[...rays].reverse().flatMap((i): Vec[] => [at(i, 0.5, end(i)), at(i, -0.5, end(i))])]);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = look.fill;
    ctx.fill();
    // Streaks, at odds with each other.
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = look.fill;
    ctx.lineWidth = wide * 0.55;
    ctx.setLineDash([0.7, 0.3, 0.35, 0.25]);
    for (const i of rays) {
      ctx.lineDashOffset = -flow * FALLS + ((i * 7) % 5) * 0.37;
      ctx.beginPath();
      ctx.moveTo(...at(i, 0, 0));
      ctx.lineTo(...at(i, 0, end(i)));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // What can be made out against any sky: its two edges, and where it lands.
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (const [i, side] of [[first, -0.5], [first + many - 1, 0.5]]) {
      ctx.moveTo(...at(i, side, 0));
      ctx.lineTo(...at(i, side, end(i)));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (rays.some((i) => p.met[i])) {
      for (const [width, color] of [[0.13, look.edge], [0.08, look.fill]] as const) {
        ctx.beginPath();
        ctx.moveTo(...at(first, -0.4, p.far[first] + 0.01));
        for (const i of rays) ctx.lineTo(...at(i, 0, p.far[i] + 0.01));
        ctx.lineTo(...at(first + many - 1, 0.4, p.far[first + many - 1] + 0.01));
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      if (falling) {
        ctx.fillStyle = look.fill;
        for (const i of rays) {
          const t = (flow * 2.3 + ((i * 13) % 7) / 7) % 1;
          const side = i % 2 ? 1 : -1;
          const [x, y] = at(i, side * 1.6 * t, p.far[i] - 0.05 - 0.9 * t * (1 - t));
          ctx.beginPath();
          ctx.arc(x, y, 0.045 * (1 - 0.6 * t), 0, TAU);
          ctx.fill();
        }
      }
    }
  }
  // Its marks come down with it, side by side in turn.
  const lanes = Math.max(1, Math.round((2 * p.half) / 0.42));
  const r = Math.min(0.13, p.half * 0.5);
  ctx.beginPath();
  for (let lane = 0; lane < lanes; lane++) {
    const off = -p.half + ((lane + 0.5) * 2 * p.half) / lanes;
    const i = Math.min(n - 1, Math.floor(((lane + 0.5) * n) / lanes));
    const [x, y] = [p.from[i][0] - dy * (off + p.half - (i + 0.5) * wide), p.from[i][1] + dx * (off + p.half - (i + 0.5) * wide)];
    const most = Math.min(p.far[i], 60) - r;
    for (let far = ((flow * FALLS + (lane % 2 ? 0.95 : 0.35) * EVERY) % EVERY); far < most; far += EVERY) if (far > r) markPath(ctx, p.colour, r, [x + dx * far, y + dy * far]);
  }
  ctx.fillStyle = look.edge;
  ctx.fill('evenodd');
}

/** How thick the rims of a pot are, and where its marks go between them. */
const bandOf = (h: number) => Math.min(0.13, h * 0.2);
function potMarks({ w, h }: { w: number; h: number }): { r: number; xs: number[] } {
  const r = Math.min((h - 2 * bandOf(h)) * 0.42, w * 0.3);
  const n = Math.max(1, Math.floor(w / (3.6 * r)));
  return { r, xs: Array.from({ length: n }, (_, i) => -w / 2 + ((i + 0.5) * w) / n) };
}

function paintPot(ctx: Ctx, p: Pot): void {
  if (p.def.shape.kind !== 'box') return;
  const { w, h } = p.def.shape;
  const look = lookOf(p.colour);
  const { x, y } = p.body.getPosition();
  const box = () => {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
  };
  for (const shadow of [true, false]) {
    ctx.save();
    ctx.translate(x + (shadow ? SH[0] : 0), y + (shadow ? SH[1] : 0));
    ctx.rotate(lieOf(p));
    box();
    ctx.fillStyle = shadow ? COLORS.shadow : TIN.fill;
    ctx.fill();
    if (!shadow) {
      ctx.clip();
      const band = bandOf(h);
      // Full to the brim, and it has run down on the outside.
      ctx.fillStyle = look.fill;
      ctx.fillRect(-w / 2, -h / 2 + band, w, h - 2 * band);
      ctx.fillStyle = TIN.dark;
      ctx.fillRect(-w / 2, h / 2 - band, w, 0.03);
      ctx.fillRect(-w / 2, -h / 2 + band - 0.03, w, 0.03);
      ctx.beginPath();
      const holes = Math.max(2, Math.round(w / 0.16));
      for (let i = 0; i < holes; i++) {
        const at = -w / 2 + ((i + 0.5) * w) / holes;
        ctx.moveTo(at + 0.03, -h / 2 + band * 0.4);
        ctx.arc(at, -h / 2 + band * 0.4, 0.03, 0, TAU);
      }
      ctx.fillStyle = TIN.edge;
      ctx.fill();
      const { r, xs } = potMarks(p.def.shape);
      for (const at of xs) mark(ctx, p.colour, r, [at, 0], look.mark);
      box();
      ctx.strokeStyle = TIN.edge;
      ctx.lineWidth = 0.08;
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ nests

function inNest(ctx: Ctx, game: Game, n: Nest, pose: Pose, paint: (cup: { w: number; h: number; t: number }) => void): void {
  const s = n.piece.def.shape;
  if (s.kind !== 'cup' || !n.body.isActive() || game.fires?.isBurnt(n.body)) return;
  const p = game.pose(n.piece, pose);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a);
  paint(s);
  ctx.restore();
}

/** Where the big mark in a nest is, and how big. A bit up, where whoever sits in there doesn't hide it. */
const signOf = ({ w, h, t }: { w: number; h: number; t: number }) => ({ at: [0, t / 2 + 0.1 * (h - t)] as Vec, r: Math.min(0.42, (h - t) * 0.34, (w - 2 * t) * 0.34) });

/** What is seen of a nest behind whoever sits in it. */
export function paintNestBacks(ctx: Ctx, game: Game, pose: Pose): void {
  for (const n of game.paint?.nests ?? []) {
    inNest(ctx, game, n, pose, (s) => {
      const { w, h, t } = s;
      ctx.beginPath();
      ctx.rect(-w / 2 + t, -h / 2 + t, w - 2 * t, h - t);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.45)';
      ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = lookOf(n.colour).fill;
      ctx.fill();
      ctx.globalAlpha = 1;
      const { at, r } = signOf(s);
      badge(ctx, n.colour, at, r, 0.045);
    });
  }
}

/** The lids: a roof of two flaps, that hang down inside while something goes through. */
export function paintLids(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const { paint } = game;
  for (const n of paint?.nests ?? []) {
    const look = lookOf(n.colour);
    const since = paint!.time - n.refusedAt;
    const no = since < SHAKE_TIME;
    inNest(ctx, game, n, pose, (s) => {
      const [left, right, top] = lidOf(s);
      const ajar = still ? Number(isOpen(n)) : n.ajar;
      if (no && !still) ctx.translate(0.035 * Math.sin(since * 48) * (1 - since / SHAKE_TIME), 0);
      ctx.beginPath();
      if (ajar) {
        for (const [hinge, way] of [[left, -1], [right, 1]] as const) {
          const [vx, vy] = [top[0] - hinge[0], top[1] - hinge[1]];
          // From the outside of the rim to the inside.
          const hx = hinge[0] - way * ajar * (s.t + 0.05);
          const a = ajar * way * (TAU / 4 + 0.25);
          // Kept within the nest, which may not be as deep as its lid is wide.
          const k = Math.min(1, 1 - ajar * (1 - (0.8 * s.h) / Math.hypot(vx, vy)));
          const [ux, uy] = [(vx * Math.cos(a) - vy * Math.sin(a)) * k, (vx * Math.sin(a) + vy * Math.cos(a)) * k];
          const [nx, ny] = [(-uy / Math.hypot(ux, uy)) * 0.045, (ux / Math.hypot(ux, uy)) * 0.045];
          trace(ctx, [[hx + nx, hinge[1] + ny], [hx + ux + nx, hinge[1] + uy + ny], [hx + ux - nx, hinge[1] + uy - ny], [hx - nx, hinge[1] - ny]]);
        }
      } else trace(ctx, [left, right, top]);
      ctx.fillStyle = look.fill;
      ctx.fill();
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      if (!ajar) {
        // Where the flaps meet.
        ctx.beginPath();
        ctx.moveTo(...top);
        ctx.lineTo(top[0], left[1]);
        ctx.lineWidth = 0.03;
        ctx.stroke();
        const r = (top[1] - left[1]) * 0.3;
        for (const side of [-1, 1]) mark(ctx, n.colour, r, [top[0] + side * s.w * 0.17, left[1] + r * 1.15], look.mark);
      }
      // It says what it wants instead.
      if (no) badge(ctx, n.colour, [top[0], top[1] + 0.95], 0.34, 0.05);
    });
  }
}

// ----------------------------------------------------------- what is painted

/** How much of a coat is on yet, 0..1. */
const wetness = (game: Game, at: number, still: boolean) => (still ? 1 : Math.min(1, (game.paint!.time - at) / 0.18 + 0.25));

/** A coat of paint on every piece that has one. */
export function paintCoats(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const { paint } = game;
  if (!paint?.stains.size) return;
  for (const piece of game.pieces) {
    const stain = paint.stains.get(piece.body);
    if (!stain || !piece.body.isActive() || game.eggs?.isBroken(piece.body)) continue;
    const def = game.snow?.asItIs(piece.body) ?? game.ice?.asItIs(piece.body) ?? piece.def;
    const p = game.pose(piece, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    const walks = game.followers?.followers.find((f) => f.body === piece.body) ?? game.walkers?.of(piece.body);
    if (walks) ctx.scale(walks.dir, turnOf(piece.body) < 0 ? -1 : 1);
    else ctx.rotate(p.a);
    coat(ctx, game, piece, def, stain.colour, wetness(game, stain.at, still));
    ctx.restore();
  }
  for (const d of game.drawn) if (!d.gone && (d.links || d.rope)) paintParts(ctx, game, d, pose);
  if (still) return;
  for (const [body, { at, colour, spot }] of paint.stains) {
    const t = (paint.time - at) / SPLASH_TIME;
    if (t >= 1 || !body.isActive()) continue;
    const { x, y } = body.getWorldPoint({ x: spot[0], y: spot[1] });
    ctx.fillStyle = lookOf(colour).fill;
    ctx.strokeStyle = lookOf(colour).edge;
    ctx.lineWidth = 0.02;
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7) * (TAU / 2);
      const r = 0.15 + 0.75 * t * (i % 2 ? 1 : 0.7);
      ctx.beginPath();
      ctx.arc(x + r * Math.cos(a), y + r * Math.sin(a) - 0.7 * t * t, 0.075 * (1 - t), 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** Its back, wing and belly, in shares of its radius. The face and whatever it wears stay clean. */
function birdCoat(ctx: Ctx, r: number): void {
  const at = (x: number, y: number): Vec => [x * r, y * r];
  ctx.beginPath();
  ctx.arc(0, 0, r, 0.83 * (TAU / 2), 1.86 * (TAU / 2));
  ctx.quadraticCurveTo(...at(0.62, -0.62), ...at(0.4, -0.44));
  ctx.quadraticCurveTo(...at(0.2, -0.28), ...at(0.08, -0.4));
  ctx.quadraticCurveTo(...at(-0.08, -0.5), ...at(-0.06, -0.08));
  ctx.quadraticCurveTo(...at(-0.02, 0.24), ...at(-0.2, 0.3));
  ctx.quadraticCurveTo(...at(-0.3, 0.56), ...at(-0.5, 0.36));
  ctx.quadraticCurveTo(...at(-0.66, 0.24), ...at(-0.86, 0.51));
  ctx.closePath();
}

function coat(ctx: Ctx, game: Game, piece: PieceInstance, def: PieceDef, colour: number, done: number): void {
  const look = lookOf(colour);
  const s = def.shape;
  if (s.kind === 'ball' && (isHen(def) || def.skin === 'chick')) {
    ctx.save();
    ctx.scale(done, done);
    birdCoat(ctx, s.r);
    ctx.fillStyle = look.fill;
    ctx.fill();
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    mark(ctx, colour, 0.4 * s.r, [-0.4 * s.r, -0.3 * s.r], look.mark);
    ctx.restore();
    return;
  }
  // He goes his own ways, and has a painter of his own. A blob will do.
  if (s.kind === 'fox') return badge(ctx, colour, [0, 0], 0.2 * done);
  if (isAnimal(s)) {
    ctx.beginPath();
    for (const part of outlineOf(game, piece)) trace(ctx, part);
  } else if (def.jelly) jellyPath(ctx, def, game.jellies?.of(piece.body));
  else piecePath(ctx, def);
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.62 * done;
  ctx.fillStyle = look.fill;
  ctx.fillRect(-20, -20, 40, 40);
  ctx.restore();
  const { at, r } = blobOn(def);
  badge(ctx, colour, at, r * done);
}

/** Where the blob with the mark goes on a piece, and how big it is. */
function blobOn(def: PieceDef): { at: Vec; r: number } {
  const s = def.shape;
  const fit = (w: number, h: number) => Math.max(0.15, Math.min(0.32, 0.38 * Math.min(w, h)));
  switch (s.kind) {
    case 'ball':
    case 'star':
      return { at: [0, 0], r: Math.max(0.12, 0.6 * s.r) };
    case 'cup':
      return { at: [0, -s.h / 2 + s.t / 2], r: 0.17 };
    case 'box':
    case 'plank':
      return { at: [0, 0], r: fit(s.w, s.h) };
    case 'cart':
      return { at: [0, 0], r: 0.24 };
    case 'poly': {
      const n = s.points.length;
      return { at: [s.points.reduce((sum, p) => sum + p[0], 0) / n, s.points.reduce((sum, p) => sum + p[1], 0) / n], r: 0.2 };
    }
    default:
      return { at: [0, 0], r: 0.2 };
  }
}

/** The colour of a drawn line that is all in one piece, for its picture. */
export const stainOf = (game: Game, d: DrawnShape): number => (d.links ? 0 : (game.paint?.colourOf(d.body) ?? 0));

/** Paint on a line, in its own frame: runs of it, and blobs with the mark. In between, what it is drawn with can still be seen. */
export function paintStained(ctx: Ctx, points: readonly Vec[], colour: number, wide = STROKE_W): void {
  const look = lookOf(colour);
  const long = pathLength(points as Vec[]);
  if (long > 0.3) {
    ctx.save();
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = look.fill;
    ctx.lineWidth = wide - INK_INSET;
    ctx.setLineDash([0.5, 0.18]);
    ctx.stroke();
    ctx.restore();
  }
  const n = Math.max(1, Math.round(long / BLOBS));
  for (let i = 0; i < n; i++) badge(ctx, colour, along(points, (long * (i + 0.5)) / n), BLOB);
}

/** Room that a blob takes around a line. */
export const BLOB_ROOM = BLOB + 0.02;

function along(points: readonly Vec[], far: number): Vec {
  for (let i = 1; i < points.length; i++) {
    const d = dist(points[i - 1], points[i]);
    if (far <= d) return lerp(points[i - 1], points[i], d ? far / d : 0);
    far -= d;
  }
  return points[points.length - 1];
}

/** Rope, and a line that has burnt in two: each part has a colour of its own, or none. */
function paintParts(ctx: Ctx, game: Game, d: DrawnShape, pose: Pose): void {
  const { paint, fires } = game;
  if (d.rope) {
    for (const rope of d.ropes ?? [d.rope]) paintLinks(ctx, game, rope);
    return;
  }
  for (const part of fires?.fuseOf(d)?.parts ?? []) {
    const colour = paint!.colourOf(part.body);
    if (!colour) continue;
    const p = game.pose(part, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintStained(ctx, part.bits.flatMap((b, i) => (i ? b.points.slice(1) : b.points)), colour);
    ctx.restore();
  }
}

function paintLinks(ctx: Ctx, game: Game, rope: Rope): void {
  /** Links next to each other in the same colour make one stretch of it. */
  const runs: Array<{ colour: number; points: Vec[] }> = [];
  let last: number | undefined;
  for (const { body, a, b } of rope.links) {
    const colour = body.isActive() ? game.paint!.colourOf(body) : undefined;
    const goesOn = colour === last;
    last = colour;
    if (!colour) continue;
    const [p, q] = [a, b].map(([x, y]): Vec => {
      const w = body.getWorldPoint({ x, y });
      return [w.x, w.y];
    });
    if (!goesOn) runs.push({ colour, points: [p] });
    runs[runs.length - 1].points.push(q);
  }
  for (const { points, colour } of runs) paintStained(ctx, points, colour);
}

// ------------------------------------------------------------------ at night

/** The marks can be made out in the dark, with the edges of each shower. */
export function paintNightMarks(ctx: Ctx, game: Game, pose: Pose): void {
  const { paint } = game;
  if (!paint) return;
  for (const p of paint.pots) {
    if (p.def.shape.kind !== 'box') continue;
    const { x, y } = p.body.getPosition();
    const { r: size, xs } = potMarks(p.def.shape);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lieOf(p));
    for (const at of xs) mark(ctx, p.colour, size, [at, 0], PALE);
    ctx.restore();
    const [dx, dy] = p.dir;
    ctx.beginPath();
    for (const i of [0, p.from.length - 1]) {
      ctx.moveTo(...p.from[i]);
      ctx.lineTo(p.from[i][0] + dx * p.far[i], p.from[i][1] + dy * p.far[i]);
    }
    const r = 0.13;
    const mid = Math.floor(p.from.length / 2);
    ctx.setLineDash([0.12, 0.16]);
    ctx.strokeStyle = PALE;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.setLineDash([]);
    for (let far = 0.6; far < Math.min(60, p.far[mid]) - r; far += EVERY) mark(ctx, p.colour, r, [p.from[mid][0] + dx * far, p.from[mid][1] + dy * far], PALE);
  }
  for (const n of paint.nests) {
    inNest(ctx, game, n, pose, (s) => {
      const { at, r } = signOf(s);
      mark(ctx, n.colour, r * 0.68, at, PALE);
      ctx.beginPath();
      if (!isOpen(n)) trace(ctx, lidOf(s));
      ctx.strokeStyle = PALE;
      ctx.lineWidth = 0.05;
      ctx.stroke();
    });
  }
  for (const piece of game.pieces) {
    const stain = paint.stains.get(piece.body);
    if (!stain || !piece.body.isActive()) continue;
    const p = game.pose(piece, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    const s = piece.def.shape;
    const bird = s.kind === 'ball' && (isHen(piece.def) || piece.def.skin === 'chick');
    if (bird) mark(ctx, stain.colour, 0.4 * s.r, [-0.4 * s.r, -0.3 * s.r], PALE);
    else {
      const { at, r } = blobOn(piece.def);
      mark(ctx, stain.colour, r * 0.68, at, PALE);
    }
    ctx.restore();
  }
}

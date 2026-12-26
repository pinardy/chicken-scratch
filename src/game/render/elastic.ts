import type { Game, Pose } from '../engine';
import type { Rope } from '../rope';
import { STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_INSET, INK_LOOKS } from './theme';

/** Elastic: thin and pale where it is stretched, thick and dark where it is slack, with ribs across it that spread apart as it gives. */

/** From slack to all the way out, in this many shades, so that most of a line goes down in one stroke. */
const SHADES = 7;
const SLACK = { edge: '#4d5a0c', fill: '#a9bd22' };
const TIGHT = { edge: '#7f8a3a', fill: '#f3f7cf' };
/** As a multiple of the length it wants: as drawn, and as far as it goes (see elastic.ts). */
const DRAWN = 2;
const FAR = 4;

const mix = (a: string, b: string, t: number): string => {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t)).join(', ')})`;
};
/** The colour it is drawn in is the one in the middle. */
const shades = Array.from({ length: SHADES }, (_, i) => {
  const t = (2 * i) / (SHADES - 1);
  const { edge, fill } = INK_LOOKS.elastic;
  return t < 1 ? { edge: mix(SLACK.edge, edge, t), fill: mix(SLACK.fill, fill, t) } : { edge: mix(edge, TIGHT.edge, t - 1), fill: mix(fill, TIGHT.fill, t - 1) };
});

const shadeOf = (stretch: number): number => {
  const t = stretch < DRAWN ? Math.max(0, stretch - 1) / (DRAWN - 1) : 1 + (stretch - DRAWN) / (FAR - DRAWN);
  return Math.round((Math.min(2, t) / 2) * (SHADES - 1));
};
/** It never gets wider than its outline. Pulled out, it keeps its bulk. */
const widthOf = (shade: number): number => {
  const t = (2 * shade) / (SHADES - 1);
  const stretch = t < 1 ? 1 + t : DRAWN + (t - 1) * (FAR - DRAWN);
  return STROKE_W * Math.min(1, Math.sqrt(1.55 / stretch));
};

/** Where it runs this frame: the ends of each link's share of it, one more than there are links. Only good until the next call. */
const nodes: Vec[] = [];
const shadesOf: number[] = [];

function follow(game: Game, { links, ties, band }: Rope, pose: Pose): void {
  const n = links.length;
  const heads: Vec[] = [];
  const tails: Vec[] = [];
  for (const l of links) {
    game.pose(l, pose);
    const [c, s] = [Math.cos(pose.a), Math.sin(pose.a)];
    const put = ([x, y]: Vec): Vec => [pose.x + x * c - y * s, pose.y + x * s + y * c];
    heads.push(put(l.a));
    tails.push(put(l.b));
  }
  const between = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const knot = (i: 0 | 1, end: Vec): Vec => {
    const tie = ties[i];
    if (!tie?.body.isActive()) return end;
    // What it is tied to is painted between two steps as well.
    const item = game.pieces.find((p) => p.body === tie.body) ?? game.drawn.find((d) => d.body === tie.body);
    if (!item) {
      const { x, y } = tie.body.getWorldPoint({ x: tie.local[0], y: tie.local[1] });
      return [x, y];
    }
    game.pose(item, pose);
    const [c, s] = [Math.cos(pose.a), Math.sin(pose.a)];
    return [pose.x + tie.local[0] * c - tie.local[1] * s, pose.y + tie.local[0] * s + tie.local[1] * c];
  };
  nodes.length = shadesOf.length = 0;
  const seam = band?.ring && n > 2 ? between(tails[n - 1], heads[0]) : null;
  nodes.push(seam ?? knot(0, heads[0]));
  for (let i = 1; i < n; i++) nodes.push(between(tails[i - 1], heads[i]));
  nodes.push(seam ?? knot(1, tails[n - 1]));
  links.forEach(({ a, b }, i) => {
    const long = Math.hypot(nodes[i + 1][0] - nodes[i][0], nodes[i + 1][1] - nodes[i][1]);
    shadesOf.push(shadeOf(long / Math.hypot(b[0] - a[0], b[1] - a[1])));
  });
}

/** Through the middle of link after link, from the end of link `from` to that of link `to`, bending where they meet. */
function trace(ctx: CanvasRenderingContext2D, from: number, to: number, ring: boolean): void {
  const last = nodes.length - 1;
  const mid = (i: number): Vec => [(nodes[i][0] + nodes[i + 1][0]) / 2, (nodes[i][1] + nodes[i + 1][1]) / 2];
  // A ring has no ends: it begins and leaves off halfway along a link.
  if (from === 0) ctx.moveTo(...(ring ? mid(last - 1) : nodes[0]));
  else ctx.moveTo(...mid(from - 1));
  if (from === 0 && ring) ctx.quadraticCurveTo(...nodes[0], ...mid(0));
  else if (from === 0) ctx.lineTo(...mid(0));
  else ctx.quadraticCurveTo(...nodes[from], ...mid(from));
  for (let i = from + 1; i <= to; i++) ctx.quadraticCurveTo(...nodes[i], ...mid(i));
  if (to === last - 1 && !ring) ctx.lineTo(...nodes[last]);
}

function strokeRuns(ctx: CanvasRenderingContext2D, ring: boolean, color: (shade: number) => string, less: number): void {
  for (let from = 0; from < shadesOf.length; ) {
    let to = from;
    while (to + 1 < shadesOf.length && shadesOf[to + 1] === shadesOf[from]) to++;
    ctx.beginPath();
    trace(ctx, from, to, ring);
    ctx.strokeStyle = color(shadesOf[from]);
    ctx.lineWidth = widthOf(shadesOf[from]) - less;
    ctx.stroke();
    from = to + 1;
  }
}

/** With a `shadow` offset, only the shadow. Gives back where its two knots are, if it has them. */
export function paintElastic(ctx: CanvasRenderingContext2D, game: Game, rope: Rope, pose: Pose, shadow?: Vec): Array<Vec | null> {
  follow(game, rope, pose);
  const ring = Boolean(rope.band?.ring) && rope.links.length > 2;
  if (shadow) {
    ctx.save();
    ctx.translate(...shadow);
    ctx.beginPath();
    trace(ctx, 0, shadesOf.length - 1, ring);
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = widthOf(shadesOf[shadesOf.length >> 1]);
    ctx.stroke();
    ctx.restore();
    return [];
  }
  strokeRuns(ctx, ring, (s) => shades[s].edge, 0);
  strokeRuns(ctx, ring, (s) => shades[s].fill, INK_INSET);
  ribs(ctx);
  return [rope.ties[0]?.body.isActive() ? nodes[0] : null, rope.ties[1]?.body.isActive() ? nodes[nodes.length - 1] : null];
}

/** A rib in the middle of each link, and one between each two. */
function ribs(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  for (let i = 1; i < nodes.length; i++) {
    const [[ax, ay], [bx, by]] = [nodes[i - 1], nodes[i]];
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const half = widthOf(shadesOf[i - 1]) / 2 - INK_INSET * 0.55;
    const [nx, ny] = [(-(by - ay) / d) * half, ((bx - ax) / d) * half];
    for (const t of [0.25, 0.75]) {
      const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t];
      ctx.moveTo(x - nx, y - ny);
      ctx.lineTo(x + nx, y + ny);
    }
  }
  ctx.strokeStyle = INK_LOOKS.elastic.edge;
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = 0.032;
  ctx.stroke();
  ctx.globalAlpha /= 0.55;
}

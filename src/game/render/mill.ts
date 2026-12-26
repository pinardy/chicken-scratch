import type { Game, Pose } from '../engine';
import { hubRadius, sailOutline, sailsOf, type Mill, type Mills } from '../mills';
import type { PieceDef } from '../types';
import { COLORS, INK_LOOKS, P, SH, TAU, trace } from './theme';

/**
 * Windmills. Only the sails and the hub are solid, and those are painted boldly, right up to their outline. The
 * tower behind them is as pale as the rest of the scenery, and a dotted ring shows how far the sails come.
 */
const M = {
  tower: 'rgba(255, 252, 240, 0.5)',
  towerLine: 'rgba(120, 98, 70, 0.34)',
  ring: 'rgba(58, 36, 24, 0.42)',
  /** It takes power anywhere in here (see circuits.ts). */
  live: INK_LOOKS.copper.edge,
  sweep: 'rgba(255, 250, 240, 0.16)',
  slat: '#c4473a',
  slatLight: '#fbe7c6',
  arm: '#8a5a2b',
  edge: '#4a1a12',
  hub: '#e8b84a',
  arrow: '#fffaf0',
  arrowEdge: '#4a1a12',
};

type Ctx = CanvasRenderingContext2D;

/** What never moves: the tower, and the circle that the sails sweep. */
export function paintMillPosts(ctx: Ctx, { mills }: Mills): void {
  for (const { def } of mills) {
    if (def.shape.kind !== 'mill') continue;
    const { r } = def.shape;
    paintTower(ctx, def.x, def.y, r);
    ctx.beginPath();
    ctx.arc(def.x, def.y, r, 0, TAU);
    ctx.fillStyle = M.sweep;
    ctx.fill();
    ctx.setLineDash([0.01, 0.22]);
    ctx.strokeStyle = def.wired ? M.live : M.ring;
    ctx.lineWidth = 0.055;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Two legs down to the ground with laths between them, like the wind pump in the corner of a field. */
function paintTower(ctx: Ctx, x: number, y: number, r: number): void {
  const top = 0.1 + 0.02 * r;
  const foot = Math.min(0.75, top + 0.07 * y);
  const half = (at: number) => top + ((foot - top) * (y - at)) / y;
  ctx.beginPath();
  trace(ctx, [[x - top, y], [x + top, y], [x + foot, 0], [x - foot, 0]]);
  ctx.fillStyle = M.tower;
  ctx.fill();
  ctx.save();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = M.towerLine;
  ctx.stroke();
  ctx.beginPath();
  const n = Math.max(1, Math.round(y / 1.1));
  for (let i = 0; i < n; i++) {
    const [hi, lo] = [y * (1 - i / n), y * (1 - (i + 1) / n)];
    const side = i % 2 ? 1 : -1;
    ctx.moveTo(x + side * half(hi), hi);
    ctx.lineTo(x - side * half(lo), lo);
  }
  ctx.stroke();
  ctx.restore();
}

export function paintMills(ctx: Ctx, game: Game, pose: Pose): void {
  const all = game.mills;
  if (!all) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const mill of all.mills) {
      const p = game.pose(game.pieces.find((q) => q.body === mill.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (pass === 'shadow') paintShadow(ctx, mill.def);
      else paintSails(ctx, mill.def);
      ctx.restore();
    }
  }
  // Before it starts, and again when something holds it up, an arrow for every sail shows where it wants to go.
  for (const mill of all.mills) if (game.status === 'ready' || (game.status === 'running' && all.isStuck(mill))) paintWay(ctx, mill);
}

function paintShadow(ctx: Ctx, def: PieceDef): void {
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  for (const sail of sailsOf(def)) trace(ctx, sail);
  ctx.fill('nonzero');
}

function paintSails(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind !== 'mill') return;
  const { r, sails } = def.shape;
  const outline = sailOutline(r);
  const [, [end, low], [, tip]] = outline;
  const root = outline[3][1];
  const start = hubRadius(r) * 1.25;
  const slats = Math.max(3, Math.round((end - start) / 0.2));
  const step = (end - start) / slats;
  ctx.lineCap = 'butt';
  for (let i = 0; i < sails; i++) {
    ctx.save();
    ctx.rotate((i / sails) * TAU);
    ctx.beginPath();
    trace(ctx, outline);
    ctx.fillStyle = M.slat;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Slats across, with daylight on every other one.
    ctx.fillStyle = M.slatLight;
    for (let k = 0; k < slats; k += 2) ctx.fillRect(start + k * step, low, step, tip - low);
    // The arm they are nailed to.
    const arm = Math.max(0.035, root * 0.42);
    ctx.fillStyle = M.arm;
    ctx.fillRect(0, -arm, end, 2 * arm);
    ctx.strokeStyle = M.edge;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    for (const y of [-arm, arm]) {
      ctx.moveTo(0, y);
      ctx.lineTo(end, y);
    }
    ctx.stroke();
    ctx.restore();
    // The edge is painted inside the outline, so that what is seen is what is solid.
    ctx.clip();
    ctx.strokeStyle = M.edge;
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    trace(ctx, outline);
    ctx.stroke();
    ctx.restore();
  }
  const hub = hubRadius(r);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, hub - 0.025, 0, TAU);
  ctx.fillStyle = M.hub;
  ctx.fill();
  ctx.strokeStyle = M.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  // The bolt that nails it to the board.
  ctx.beginPath();
  ctx.arc(0, 0, hub * 0.36, 0, TAU);
  ctx.fillStyle = P.nail;
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

/** Curved arrows between the sails. The longer they are, the faster it turns. */
function paintWay(ctx: Ctx, { def, body, speed }: Mill): void {
  if (def.shape.kind !== 'mill') return;
  const { r, sails } = def.shape;
  const gap = TAU / sails;
  const way = Math.sign(speed);
  const at = r * 0.72;
  const head = Math.min(0.2, 0.1 + 0.04 * r);
  // Clear of the sail it starts from, and of the next.
  const clear = Math.asin(Math.min(0.9, (0.13 + 0.035 * r) / at));
  const room = gap - 2 * clear - head / at;
  const sweep = Math.max(Math.min(0.12, room), Math.min(room, Math.abs(speed) * 0.55));
  ctx.lineCap = 'round';
  for (const [width, color] of [[0.17, M.arrowEdge], [0.08, M.arrow]] as const) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < sails; i++) {
      const from = body.getAngle() + i * gap + way * clear;
      const to = from + way * sweep;
      ctx.moveTo(def.x + at * Math.cos(from), def.y + at * Math.sin(from));
      ctx.arc(def.x, def.y, at, from, to, way < 0);
      const [tx, ty] = [def.x + at * Math.cos(to), def.y + at * Math.sin(to)];
      // Barbs lean back from the tip.
      for (const side of [-1, 1]) {
        const back = to + way * (Math.PI / 2) + Math.PI + side * 0.65;
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + head * Math.cos(back), ty + head * Math.sin(back));
      }
    }
    ctx.lineWidth = width;
    ctx.stroke();
  }
}


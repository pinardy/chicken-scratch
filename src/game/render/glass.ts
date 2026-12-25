import { BURST_TIME, SPLIT_AT, isGlass, type Crate, type Crates } from '../crates';
import type { Game, Pose } from '../engine';
import type { PieceDef } from '../types';
import { P, SH, TAU } from './theme';

/**
 * Panes of glass: whatever is behind them shows through, with a frame of green glass edge and slanting glints across. That is what
 * tells them from crates (boards), from planks, and from ice, which is blue and cloudy.
 */
const G = {
  glass: 'rgba(196, 238, 236, 0.5)',
  sheen: 'rgba(255, 255, 255, 0.85)',
  soft: 'rgba(255, 255, 255, 0.4)',
  edge: '#2f7d78',
  wire: 'rgba(47, 125, 120, 0.75)',
  crack: '#22524f',
  shard: 'rgba(206, 243, 241, 0.88)',
  /** Glass lets most of the light through. */
  shadow: 'rgba(43, 26, 18, 0.1)',
};

type Ctx = CanvasRenderingContext2D;

/** From this many m/s on, there is a wire mesh in the glass. */
const WIRED = 9;

const sizeOf = (def: PieceDef) => (def.shape.kind === 'box' ? def.shape : { w: 1, h: 1 });

/** Whole panes, and the cracks in them. They can go, so they are on the live layer even when fixed. */
export function paintPanes(ctx: Ctx, game: Game, pose: Pose): void {
  for (const pane of game.crates?.crates ?? []) {
    if (!isGlass(pane.def) || pane.brokenAt !== null) continue;
    const p = game.pose(game.pieces.find((q) => q.body === pane.body)!, pose);
    const { w, h } = sizeOf(pane.def);
    ctx.save();
    ctx.translate(p.x + SH[0], p.y + SH[1]);
    ctx.rotate(p.a);
    ctx.fillStyle = G.shadow;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintPane(ctx, pane.def);
    paintStar(ctx, pane);
    ctx.restore();
  }
}

/** Called in the piece's own frame. */
export function paintPane(ctx: Ctx, def: PieceDef): void {
  const { w, h } = sizeOf(def);
  const along = w >= h;
  const [len, thick] = along ? [w, h] : [h, w];
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = G.glass;
  ctx.fill();
  ctx.clip();
  // Work in a frame where x runs along the pane.
  if (!along) ctx.rotate(Math.PI / 2);

  if ((def.breaks ?? 0) >= WIRED) {
    ctx.beginPath();
    const step = Math.max(0.12, Math.min(0.3, thick * 0.6));
    for (let x = -len / 2 - thick; x < len / 2; x += step) {
      ctx.moveTo(x, -thick / 2);
      ctx.lineTo(x + thick, thick / 2);
      ctx.moveTo(x + thick, -thick / 2);
      ctx.lineTo(x, thick / 2);
    }
    ctx.strokeStyle = G.wire;
    ctx.lineWidth = 0.025;
    ctx.stroke();
  }

  // Light along one side, and a wide and a narrow glint side by side every so often.
  ctx.fillStyle = G.soft;
  ctx.fillRect(-len / 2, thick / 2 - Math.max(0.05, thick * 0.3), len, thick);
  ctx.strokeStyle = G.sheen;
  const pairs = Math.max(1, Math.round(len / 0.9));
  for (const [off, width] of [[0, 0.09], [0.16, 0.04]]) {
    ctx.beginPath();
    for (let i = 0; i < pairs; i++) {
      const x = -len / 2 + ((i + 0.5) / pairs) * len + off;
      const lean = Math.min(0.35, thick * 0.9);
      ctx.moveTo(x - lean, -thick / 2);
      ctx.lineTo(x + lean, thick / 2);
    }
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Dark wood holds what is nailed to the board, here in a clamp at either end.
  if (def.fixed) {
    const clamp = Math.min(0.13, len * 0.16);
    for (const end of [-1, 1]) {
      ctx.fillStyle = P.timber;
      ctx.fillRect(end < 0 ? -len / 2 : len / 2 - clamp, -thick / 2, clamp, thick);
      ctx.fillStyle = P.nail;
      ctx.beginPath();
      ctx.arc(end * (len / 2 - clamp / 2), 0, Math.min(0.035, thick * 0.2), 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = G.edge;
  ctx.lineWidth = 0.05;
  ctx.lineJoin = 'miter';
  ctx.strokeRect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04);
}

/** Cracks that run out from where it was hit, longer if that nearly did it. */
function paintStar(ctx: Ctx, { def, worst, scar }: Crate): void {
  if (worst < SPLIT_AT[0]) return;
  const { w, h } = sizeOf(def);
  const reach = worst < SPLIT_AT[1] ? 0.3 : 0.65;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.translate(...scar);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.5 * chance(i, 1);
    const r = reach * (0.6 + 0.6 * chance(i, 2));
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a + 0.2) * r * 0.5, Math.sin(a + 0.2) * r * 0.5);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.strokeStyle = G.sheen;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  ctx.strokeStyle = G.crack;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.restore();
}

/** The same scatter every time, without keeping a list of shards anywhere. */
const chance = (i: number, k: number): number => {
  const v = Math.sin(i * 91.7 + k * 263.3) * 43758.5453;
  return v - Math.floor(v);
};

/** What flies for a moment when a pane goes. With `still`, for people who prefer reduced motion, it lies where it is and fades. */
export function paintShards(ctx: Ctx, { crates, time }: Crates, still: boolean): void {
  for (const pane of crates) {
    if (!isGlass(pane.def) || pane.brokenAt === null) continue;
    const age = time - pane.brokenAt;
    if (age >= BURST_TIME) continue;
    const t = still ? 0.05 : age;
    const { w, h } = sizeOf(pane.def);
    const { x, y } = pane.body.getPosition();
    const a = pane.body.getAngle();
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const n = Math.min(34, Math.round(14 + 9 * Math.max(w, h)));
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.min(1, (1 - age / BURST_TIME) * (still ? 1 : 1.8));
    ctx.lineJoin = 'miter';
    for (let i = 0; i < n; i++) {
      const u = (chance(i, 1) - 0.5) * w;
      const v = (chance(i, 2) - 0.5) * h;
      const from = [u * cos - v * sin, u * sin + v * cos];
      // Fastest near where it was hit, and on the way that went.
      const near = 1 / (1 + 1.5 * Math.hypot(u - pane.scar[0], v - pane.scar[1]));
      const turn = chance(i, 3) * TAU;
      const speed = 0.6 + 2.6 * near * chance(i, 4);
      const vx = Math.cos(turn) * speed + pane.shove[0] * (1 + 3.4 * near);
      const vy = Math.sin(turn) * speed + pane.shove[1] * (1 + 3.4 * near) + 0.8;
      const size = 0.09 + 0.17 * chance(i, 5);
      ctx.save();
      ctx.translate(from[0] + vx * t, from[1] + vy * t - 5 * t * t);
      ctx.rotate(turn + (chance(i, 6) - 0.5) * 16 * t);
      ctx.beginPath();
      ctx.moveTo(-size * 0.5, -size * 0.35);
      ctx.lineTo(size, -size * 0.1);
      ctx.lineTo(-size * (0.1 + 0.4 * chance(i, 7)), size * 0.7);
      ctx.closePath();
      ctx.fillStyle = i % 4 ? G.shard : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = G.edge;
      ctx.lineWidth = 0.025;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

import type { Game, Pose } from '../engine';
import type { PieceDef, Vec } from '../types';
import { TAU, trace } from './theme';

/**
 * Dominoes: tiles of pale card with two halves, and one to three eggs on each. Which ones goes by the name of the piece, so that a row is
 * a mixed one and every tile keeps its face. One that has to stay up is a different thing altogether: dark blue, with a star.
 */
const D = {
  face: '#fff3d9',
  side: 'rgba(120, 82, 40, 0.2)',
  shine: 'rgba(255, 255, 255, 0.85)',
  edge: '#3a261a',
  /** By how many there are on that half. */
  pips: ['#c8412f', '#2f7f8f', '#c07a10'],
  pipEdge: '#3a261a',
  kept: '#2d4a78',
  keptLight: '#4a6da3',
  star: '#f8cf4e',
};

type Ctx = CanvasRenderingContext2D;

/** A number that is the same each time for the same name, and unlike that of the next name. */
function draw(name: string): number {
  let n = 2166136261;
  for (const c of name) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  return (n ^ (n >>> 13)) >>> 0;
}

/** How many eggs there are on the upper and the lower half: 1 to 3. */
export function pipsOf({ id }: PieceDef): [number, number] {
  const n = draw(id) % 9;
  return [1 + Math.floor(n / 3), 1 + (n % 3)];
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1, h: 1 });

/** Called with the outline as the current path, like the other painters in pieces.ts. */
export function paintDomino(ctx: Ctx, def: PieceDef): string {
  const { w, h } = sizeOf(def);
  ctx.fillStyle = D.face;
  ctx.fill();
  ctx.clip();
  // Work in a frame where it stands on end.
  const tall = h >= w;
  if (!tall) ctx.rotate(Math.PI / 2);
  const [t, l] = tall ? [w, h] : [h, w];
  ctx.fillStyle = D.side;
  ctx.fillRect(t / 2 - 0.2 * t, -l / 2, 0.2 * t, l);
  ctx.fillStyle = D.edge;
  ctx.fillRect(-0.34 * t, -0.016, 0.68 * t, 0.032);
  pipsOf(def).forEach((n, i) => paintHalf(ctx, n, t, l / 2, i ? -l / 4 : l / 4));
  return D.edge;
}

/** Eggs one above the other, as big as there is room for. */
function paintHalf(ctx: Ctx, n: number, t: number, l: number, y: number): void {
  const step = (l * 0.86) / 3;
  const r = Math.min(0.28 * t, 0.4 * step);
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.ellipse(-0.02 * t, y + (i - (n - 1) / 2) * step, r * 0.94, r * 1.12, 0, 0, TAU);
    ctx.fillStyle = D.pips[n - 1];
    ctx.fill();
  }
}

/** Those that must not fall, over what `paintDomino` made of them: whether one does is up to the level and not to the piece. */
export function paintKept(ctx: Ctx, game: Game, pose: Pose): void {
  for (const tile of game.dominoes?.tiles ?? []) {
    if (!tile.kept || !tile.body.isActive()) continue;
    // As big as it is now: mushrooms may have been at it.
    const piece = game.pieces.find((q) => q.body === tile.body);
    if (!piece) continue;
    const { w, h } = sizeOf(piece.def);
    const p = game.pose(piece, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = D.kept;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = D.keptLight;
    ctx.fillRect(-w / 2, -h / 2, 0.22 * w, h);
    ctx.restore();
    ctx.strokeStyle = D.edge;
    ctx.lineWidth = 0.045;
    ctx.stroke();
    // On a narrow tile the star is wider than the tile, like a badge pinned to it.
    const r = Math.max(0.17, 0.42 * Math.min(w, h));
    ctx.translate(...(h >= w ? [0, h / 2 - 1.25 * r] : [0, 0]) as Vec);
    ctx.rotate(-p.a);
    ctx.beginPath();
    trace(ctx, Array.from({ length: 10 }, (_, i): Vec => {
      const a = TAU / 4 + (i / 10) * TAU;
      return [(i % 2 ? 0.48 : 1) * r * Math.cos(a), (i % 2 ? 0.48 : 1) * r * Math.sin(a)];
    }));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = D.edge;
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.fillStyle = D.star;
    ctx.fill();
    ctx.restore();
  }
}

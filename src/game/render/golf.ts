import type { Game } from '../engine';
import { DEG } from '../geometry';
import { BOARD_W, type PieceDef, type Vec } from '../types';
import { layerOf } from './pieces';
import { COLORS, P, TAU, trace } from './theme';

/** What makes a level a hole of ink golf (`level.hole`): turf on everything that is nailed down, and a flag in the nest. */
const G = {
  soil: '#8a5733',
  soilDark: '#6d4226',
  soilEdge: '#4a2a17',
  grass: '#4f9a3f',
  grassLight: '#86cf66',
  pole: '#fff6e3',
};

/** The ground right under the nest, which never sees the sky. */
export const BED = 'bed';

const POLE = 2.7;
const FLAG: Vec = [1.15, 0.8];

/** The flag stands behind the nest, with its foot in it. It leans over whichever side has the room. */
export function paintFlag(ctx: CanvasRenderingContext2D, game: Game): void {
  const nest = game.pieces.find((p) => p.def.shape.kind === 'cup')?.def;
  if (!nest || nest.shape.kind !== 'cup') return;
  const side = nest.x + FLAG[0] > BOARD_W - 0.1 ? -1 : 1;
  const foot = nest.y - nest.shape.h / 2 + 0.1;
  const top = nest.y + nest.shape.h / 2 + POLE;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [color, width] of [[P.eye, 0.13], [G.pole, 0.07]] as const) {
    ctx.beginPath();
    ctx.moveTo(nest.x, foot);
    ctx.lineTo(nest.x, top);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.beginPath();
  trace(ctx, [[nest.x, top], [nest.x + side * FLAG[0], top - FLAG[1] / 2], [nest.x, top - FLAG[1]]]);
  ctx.fillStyle = COLORS.goal;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  // Text stands on its head in a world where up is up.
  ctx.translate(nest.x + side * FLAG[0] * 0.33, top - FLAG[1] / 2);
  ctx.scale(1, -1);
  ctx.fillStyle = P.cream;
  ctx.font = "700 0.5px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(game.level.hole), 0, 0.03);
  ctx.restore();
}

/** Ground instead of timber. Like everything else it is painted exactly inside what collides. */
export function paintTurf(ctx: CanvasRenderingContext2D, game: Game): void {
  for (const { def } of game.pieces) {
    if (!def.fixed || def.skin || layerOf(def) !== 'static') continue;
    const outline = cornersOf(def);
    if (!outline) continue;
    ctx.save();
    ctx.beginPath();
    trace(ctx, outline);
    ctx.fillStyle = G.soil;
    ctx.fill();
    ctx.save();
    ctx.clip();
    paintStones(ctx, outline);
    // Grass grows on whatever faces the sky.
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (def.id === BED || (a[0] - b[0]) / long < 0.4) return;
      for (const [color, width] of [[G.grass, 0.32], [G.grassLight, 0.12]] as const) {
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    });
    ctx.restore();
    ctx.beginPath();
    trace(ctx, outline);
    ctx.strokeStyle = G.soilEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.restore();
  }
}

/** Counter-clockwise, in metres on the board. */
function cornersOf({ shape, x, y, angle = 0 }: PieceDef): Vec[] | null {
  let points: Vec[];
  if (shape.kind === 'poly') points = shape.points;
  else if (shape.kind === 'box') {
    const [w, h] = [shape.w / 2, shape.h / 2];
    points = [[-w, -h], [w, -h], [w, h], [-w, h]];
  } else return null;
  const [cos, sin] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
  return points.map(([px, py]) => [x + px * cos - py * sin, y + px * sin + py * cos]);
}

/** Pebbles on a grid that every block shares, so that blocks side by side look like one piece of ground. */
function paintStones(ctx: CanvasRenderingContext2D, outline: Vec[]): void {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  ctx.fillStyle = G.soilDark;
  ctx.beginPath();
  for (let row = Math.floor(Math.min(...ys) / 0.62); row * 0.62 < Math.max(...ys); row++) {
    for (let col = Math.floor(Math.min(...xs) / 0.9) - 1; col * 0.9 < Math.max(...xs) + 1; col++) {
      const odd = Math.abs((row * 7 + col * 13) % 5);
      const px = col * 0.9 + (row % 2 ? 0.45 : 0) + odd * 0.06;
      const py = row * 0.62 + 0.2 + odd * 0.05;
      ctx.moveTo(px + 0.09, py);
      ctx.ellipse(px, py, 0.05 + odd * 0.012, 0.035, 0, 0, TAU);
    }
  }
  ctx.fill();
}

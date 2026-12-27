import type { Belt } from '../belts';
import type { Game } from '../engine';
import type { Vec } from '../types';
import { sign } from './gates';
import { COLORS, P, SH } from './theme';

/**
 * Conveyor belts: a rubber band with cleats that runs round a yellow side board. The arrows on the board go the
 * way the top goes, more of them for a faster belt, so that it can all be told from one that stands still.
 */
const B = {
  rubber: '#3a4149',
  rubberEdge: '#1d2329',
  cleat: '#a9b5bd',
  board: '#f2cc5e',
  arrow: '#4a2f12',
  cable: '#8a6a45',
  cableEdge: 'rgba(43, 26, 18, 0.75)',
};

const BAND = 0.13;
const CLEAT_GAP = 0.34;
/** Belts this fast (m/s) have two arrows in a row, and three. */
const BRISK = 1.4;
const FAST = 2.6;
/** The cleats of a fast belt would seem to stand still or go backwards from one frame to the next. They never go by faster than this. */
const BLUR = 4;

/** `clock` stands still for people who prefer less movement, and then so do the belts. */
export function paintBelts(ctx: CanvasRenderingContext2D, game: Game, clock: number): void {
  if (!game.belts) return;
  const { belts } = game.belts;
  for (const b of belts) for (const button of b.buttons) paintCable(ctx, b, button.body.getPosition(), button.sunk);
  for (const pass of ['shadow', 'body'] as const) {
    for (const b of belts) {
      if (b.def.shape.kind !== 'box') continue;
      const { x, y } = b.body.getPosition();
      const { w, h } = b.def.shape;
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(b.body.getAngle());
      if (pass === 'shadow') {
        ctx.fillStyle = COLORS.shadow;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      } else {
        // Between steps it has come only part of the way, like everything that moves.
        const run = clock === 0 ? 0 : (b.run - ((1 - game.alpha) * b.speed) / 60) * Math.min(1, BLUR / Math.abs(b.usual));
        paintBelt(ctx, b, w, h, run);
      }
      ctx.restore();
    }
  }
}

function paintBelt(ctx: CanvasRenderingContext2D, b: Belt, w: number, h: number, run: number): void {
  const band = Math.min(BAND, h * 0.28);
  ctx.fillStyle = B.rubber;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Cleats, as one dashed line round the middle of the band. A whole number of them, so that they meet up.
  const [x, y] = [w / 2 - band / 2, h / 2 - band / 2];
  const around = 4 * (x + y);
  const gap = around / Math.max(4, Math.round(around / CLEAT_GAP));
  ctx.beginPath();
  ctx.moveTo(-x, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, -y);
  ctx.lineTo(-x, -y);
  ctx.closePath();
  ctx.lineCap = 'butt';
  ctx.setLineDash([0.09, gap - 0.09]);
  ctx.lineDashOffset = -run;
  ctx.strokeStyle = B.cleat;
  ctx.lineWidth = band * 0.62;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = B.rubberEdge;
  ctx.lineWidth = 0.045;
  ctx.strokeRect(-w / 2 + 0.0225, -h / 2 + 0.0225, w - 0.045, h - 0.045);

  const [bw, bh] = [w / 2 - band, h / 2 - band];
  if (bw <= 0 || bh <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-bw, -bh, 2 * bw, 2 * bh);
  ctx.fillStyle = B.board;
  ctx.fill();
  ctx.save();
  ctx.clip();
  paintArrows(ctx, b, bw, bh, run);
  ctx.restore();
  ctx.strokeStyle = B.rubberEdge;
  ctx.lineWidth = 0.035;
  ctx.strokeRect(-bw, -bh, 2 * bw, 2 * bh);
  ctx.restore();
  if (b.sign === null) return;
  ctx.rotate(-b.body.getAngle());
  sign(ctx, b.sign, [0, 0], Math.min(0.32, w / 2, h / 2) - 0.01, b.buttons.some((x) => x.down));
}

function paintArrows(ctx: CanvasRenderingContext2D, b: Belt, bw: number, bh: number, run: number): void {
  const speed = Math.abs(b.usual);
  const row = speed >= FAST ? 3 : speed >= BRISK ? 2 : 1;
  // They point the way of the side that is up, whichever that is.
  const up = Math.cos(b.body.getAngle()) < -1e-6 ? -1 : 1;
  const way = Math.sign(b.speed || b.usual) * up;
  const tall = Math.min(0.24, bh * 0.68);
  const thick = Math.max(0.05, tall * 0.42);
  const step = thick * 1.9;
  // Groups of arrows, evenly spread, so that a standing belt has a whole one in view.
  const gap = Math.max(0.55, row * step + tall + 0.3);
  const n = Math.max(1, Math.round((2 * bw) / gap));
  const pitch = (2 * bw) / n;
  const shift = (((run * up) % pitch) + pitch) % pitch;
  ctx.beginPath();
  for (let i = -1; i <= n; i++) {
    const middle = -bw + (i + 0.5) * pitch + shift;
    for (let k = 0; k < row; k++) {
      const tip = middle + way * ((k - (row - 1) / 2) * step + tall / 2);
      ctx.moveTo(tip - way * tall, tall);
      ctx.lineTo(tip, 0);
      ctx.lineTo(tip - way * tall, -tall);
    }
  }
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = B.arrow;
  ctx.lineWidth = thick;
  ctx.stroke();
  ctx.lineJoin = 'round';
}

/** From the button to what it turns round. It hangs loose until the button is down, like the rope of a gate. */
export function paintCable(ctx: CanvasRenderingContext2D, belt: Pick<Belt, 'body'>, { x, y }: { x: number; y: number }, sunk: number): void {
  const to = belt.body.getPosition();
  const a: Vec = [x, y];
  const slack = Math.min(0.5, 0.09 * Math.hypot(x - to.x, y - to.y)) * (1 - sunk);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.quadraticCurveTo((a[0] + to.x) / 2, (a[1] + to.y) / 2 - slack, to.x, to.y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = B.cableEdge;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  ctx.strokeStyle = sunk === 1 ? P.straw : B.cable;
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

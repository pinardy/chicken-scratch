import type { Game, Pose } from '../engine';
import type { Blades, Snips } from '../snips';
import { COLORS, P, SH, TAU, inkLook, trace } from './theme';

/**
 * Scissors. Where they cut is a dashed line on the board, as on a coupon. The blades open slowly over it and quiver
 * before they snap, and the dial on the rivet runs down to the moment itself, which also works without any movement.
 */
const S = {
  steel: '#e4ebf0',
  shade: '#b3c1cb',
  edge: '#3c4a55',
  grip: '#d2453a',
  gripLight: '#ee7a68',
  gripEdge: '#5e1712',
  dash: '#3a2418',
  dashHalo: 'rgba(255, 250, 240, 0.85)',
  dial: '#fffaf0',
  left: '#f0c24f',
  soon: '#e0432c',
};
/** How far each blade swings out at the most when they are open, and the handle behind it, which has less room. */
const SWING = 0.36;
const GRIP_SWING = 0.15;

type Ctx = CanvasRenderingContext2D;

/** On the backdrop: the line that they cut along. */
export function paintCutLines(ctx: Ctx, { blades }: Snips): void {
  ctx.save();
  ctx.lineCap = 'butt';
  for (const { def, rivet, tip } of blades) {
    ctx.save();
    ctx.translate(def.x, def.y);
    ctx.rotate(((def.angle ?? 0) * Math.PI) / 180);
    for (const [width, color, more] of [[0.1, S.dashHalo, 0.025], [0.045, S.dash, 0]] as const) {
      ctx.beginPath();
      // Whole dashes from the tip inwards, so that it is plain where it ends.
      for (let x = tip; x > rivet + 0.1; x -= 0.24) {
        ctx.moveTo(x + more, 0);
        ctx.lineTo(Math.max(rivet, x - 0.14 - more), 0);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** `still` is for people who prefer less motion. */
export function paintSnips(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const all = game.snips;
  if (!all) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const b of all.blades) {
      const p = game.pose(game.pieces.find((q) => q.body === b.body)!, pose);
      const { open, quiver } = all.pose(b);
      const shake = quiver && !still && game.status === 'running' ? 0.05 * Math.sin(all.steps * 1.9) : 0;
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.translate(b.rivet, 0);
      paintBlades(ctx, b, open + shake, pass === 'shadow');
      if (pass === 'body') {
        const { left, of } = all.wait(b);
        ctx.rotate(-p.a);
        paintDial(ctx, b, left / of, quiver);
      }
      ctx.restore();
    }
  }
}

/** Both halves. The one that goes up in front goes down behind the rivet. */
function paintBlades(ctx: Ctx, { rivet, back, tip, half }: Blades, open: number, shadow: boolean): void {
  const long = tip - rivet;
  const grip = rivet - back;
  const ring = Math.min(grip * 0.27, half * 0.4);
  const wide = Math.min(0.17, 0.07 + long * 0.06);
  // Long ones needn't open as far.
  const swing = Math.min(SWING, (half * 1.6) / long);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.save();
    ctx.rotate(-open * GRIP_SWING);
    paintGrip(ctx, grip, ring, half, shadow);
    ctx.restore();
    ctx.rotate(open * swing);
    // Straight along the cutting edge, and rounded at the back.
    ctx.beginPath();
    ctx.moveTo(-0.08, 0);
    ctx.lineTo(long, 0);
    ctx.quadraticCurveTo(long * 0.72, wide, long * 0.4, wide);
    ctx.lineTo(-0.08, wide * 0.8);
    ctx.closePath();
    ctx.fillStyle = shadow ? COLORS.shadow : S.steel;
    ctx.fill();
    if (!shadow) {
      ctx.strokeStyle = S.edge;
      ctx.lineWidth = 0.04;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.1, wide * 0.42);
      ctx.lineTo(long * 0.72, wide * 0.36);
      ctx.strokeStyle = S.shade;
      ctx.lineWidth = 0.035;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** A ring for a finger, on a shank that comes from the rivet. It goes back along -x and up. */
function paintGrip(ctx: Ctx, grip: number, ring: number, half: number, shadow: boolean): void {
  const x = ring - grip;
  const thick = Math.min(0.11, ring * 0.62);
  const shank = Math.min(0.11, half * 0.26);
  ctx.beginPath();
  trace(ctx, [[0, -shank * 0.4], [0, shank], [x + ring * 0.4, ring * 1.8], [x + ring * 0.8, ring * 0.5]]);
  const paint = (width: number, color: string, round: number) => {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.fill();
    if (width) ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, ring, ring - thick / 2, 0, TAU);
    ctx.lineWidth = thick + round;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    trace(ctx, [[0, -shank * 0.4], [0, shank], [x + ring * 0.4, ring * 1.8], [x + ring * 0.8, ring * 0.5]]);
  };
  if (shadow) return paint(0, COLORS.shadow, 0);
  paint(0.05, S.gripEdge, 0);
  paint(0, S.grip, -0.05);
  ctx.beginPath();
  ctx.arc(x, ring, ring - thick / 2, 1.9, 3.3);
  ctx.strokeStyle = S.gripLight;
  ctx.lineWidth = thick * 0.3;
  ctx.stroke();
}

/** Runs down to the next snap, clockwise from the top. */
function paintDial(ctx: Ctx, { half, rivet, back }: Blades, left: number, soon: boolean): void {
  const r = Math.max(0.12, Math.min(0.24, half * 0.42, (rivet - back) * 0.3));
  const disc = (radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  disc(r, P.eye);
  disc(r - 0.035, soon ? '#ffd9cf' : S.dial);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r - 0.035, Math.PI / 2, Math.PI / 2 + TAU * Math.min(0.9999, left), false);
  ctx.closePath();
  ctx.fillStyle = soon ? S.soon : S.left;
  ctx.fill();
}

/** A steady 0..1 for scrap i, without any state. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 263.3) * 24634.6345;
  return v - Math.floor(v);
};

/** Over the shapes: a few scraps where a line has just been cut. */
export function paintScraps(ctx: Ctx, snips: Snips | null, still: boolean): void {
  for (const cut of snips?.cuts ?? []) {
    const t = snips!.fallOf(cut);
    if (t === null) continue;
    const { fill, edge } = inkLook(cut.ink);
    const [x, y] = cut.at;
    ctx.globalAlpha = Math.min(1, 2 - 2 * t);
    // A white nick, where the blades met.
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      const from = still ? 0.2 : 0.14 + 0.3 * t;
      ctx.moveTo(x + from * Math.cos(a), y + from * Math.sin(a));
      ctx.lineTo(x + (from + 0.12) * Math.cos(a), y + (from + 0.12) * Math.sin(a));
    }
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 0.045;
    ctx.stroke();
    if (still) continue;
    for (let i = 0; i < 5; i++) {
      const side = chance(i, 1) - 0.5;
      ctx.save();
      ctx.translate(x + side * (0.1 + 1.6 * t), y + (0.4 + 0.9 * chance(i, 2)) * t - 1.8 * t * t);
      ctx.rotate(chance(i, 3) * TAU + side * 9 * t);
      const long = 0.09 + 0.07 * chance(i, 4);
      ctx.fillStyle = edge;
      ctx.fillRect(-long / 2 - 0.02, -0.05, long + 0.04, 0.1);
      ctx.fillStyle = fill;
      ctx.fillRect(-long / 2, -0.03, long, 0.06);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

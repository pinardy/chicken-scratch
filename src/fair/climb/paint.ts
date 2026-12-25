import type { Pose } from '../../game/engine';
import { currentOutfit } from '../../game/flock';
import { paintHen } from '../../game/render/hen';
import { LivePainter, kernelPath } from '../../game/render/live';
import { drawPiece, layerOf } from '../../game/render/pieces';
import { COLORS, P, SH, TAU, strokeMark, toWorldSpace, type Overlay, type View } from '../../game/render/theme';
import { STROKE_W } from '../../game/stroke';
import { BOARD_H, BOARD_W, type Vec } from '../../game/types';
import type { ClimbGame } from './climbGame';
import { HEN_R } from './course';
import { write } from './sky';

type Ctx = CanvasRenderingContext2D;

const NAIL_R = 0.085;
/** How long the ink from a kernel of corn is shown going up (s). */
const TREAT = 0.9;
/** Where the first line goes, for those who are new to it. */
const GUIDE: Vec[] = [[3.8, 2.3], [6.2, 2.3]];

/** What moves on the climb. The game's own painter does most of it; here are the things a level paints once, and the hen. */
export class ClimbPainter {
  private readonly live: LivePainter;
  private readonly ctx: Ctx;
  private readonly pose: Pose = { x: 0, y: 0, a: 0 };
  /** Which way she looks. */
  private way = 1;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly view: View,
  ) {
    this.live = new LivePainter(canvas, view);
    this.ctx = canvas.getContext('2d')!;
  }

  /** `best` is the height to beat, or 0. `still` leaves out what only moves for show. */
  paint(game: ClimbGame, overlay: Overlay, best: number, still: boolean): void {
    const { ctx, view } = this;
    const others = game.pieces.filter((p) => p !== game.hen && p.def.shape.kind !== 'star');
    this.live.paint(Object.create(game, { pieces: { value: others } }) as ClimbGame, overlay);
    toWorldSpace(ctx, view);
    for (const pass of ['shadow', 'body'] as const) {
      for (const p of others) if (layerOf(p.def) === 'static') drawPiece(ctx, p.def, game.pose(p, this.pose), pass);
    }
    const low = view.top - BOARD_H;
    if (best > 0 && best > low - 1 && best < view.top + 1) this.paintBest(best);
    for (const { def } of game.pieces) if (def.shape.kind === 'star') paintCorn(ctx, def.x, def.y, def.shape.r);
    this.paintNails(game);
    if (game.count.lines === 0 && !game.stroke) this.paintGuide(overlay.clock);
    this.paintHer(game, still);
    this.paintTreat(game, still);
  }

  private paintBest(y: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(BOARD_W, y);
    ctx.setLineDash([0.28, 0.2]);
    strokeMark(ctx);
    ctx.setLineDash([]);
    ctx.font = `600 32px 'Fredoka Variable', system-ui, sans-serif`;
    const text = 'Your best';
    const wide = (ctx.measureText(text).width * 0.42) / 32 + 0.36;
    ctx.beginPath();
    ctx.roundRect(BOARD_W - wide - 0.12, y + 0.12, wide, 0.6, 0.12);
    ctx.fillStyle = COLORS.goal;
    ctx.fill();
    write(ctx, text, BOARD_W - 0.3, y + 0.28, 0.42, '#fff6e3', 'right');
  }

  /** What still holds each line up. */
  private paintNails(game: ClimbGame): void {
    const { ctx } = this;
    for (const d of game.drawn) {
      const { nails, loose } = game.hanging(d);
      if (loose) continue;
      const { x, y } = d.body.getPosition();
      const ends = d.points.length < 2 ? [d.points[0]] : [d.points[0], d.points[d.points.length - 1]];
      ends.forEach(([px, py], i) => {
        // The hole where one was, so that it can be seen that this line has been used.
        const there = nails === 2 || (nails === 1 && (i === 0 || d.points.length < 2));
        ctx.beginPath();
        ctx.arc(x + px, y + py, there ? NAIL_R : NAIL_R * 0.6, 0, TAU);
        ctx.fillStyle = there ? P.barn : P.eye;
        ctx.fill();
        if (!there) return;
        ctx.strokeStyle = P.eye;
        ctx.lineWidth = 0.035;
        ctx.stroke();
      });
    }
  }

  private paintGuide(clock: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.setLineDash([0.24, 0.32]);
    ctx.lineDashOffset = -clock * 0.6;
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(clock * 4);
    ctx.beginPath();
    ctx.moveTo(...GUIDE[0]);
    ctx.lineTo(...GUIDE[1]);
    strokeMark(ctx, STROKE_W * 0.8, 'ink');
    ctx.restore();
  }

  /** She squashes as she lands and stretches as she takes off, and leans the way she goes. */
  private paintHer(game: ClimbGame, still: boolean): void {
    const { ctx } = this;
    const { x, y } = game.pose(game.hen, this.pose);
    const v = game.hen.body.getLinearVelocity();
    if (Math.abs(v.x) > 0.4) this.way = Math.sign(v.x);
    const since = (game.steps - game.hopAt) / 60;
    const give = still || since > 0.5 ? 0 : 0.24 * Math.exp(-7 * since) * Math.cos(22 * since);
    for (const pass of ['shadow', 'body'] as const) {
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y - HEN_R);
      ctx.scale(1 + give, 1 - give);
      ctx.translate(0, HEN_R);
      if (!still) ctx.rotate(-0.05 * v.x);
      if (pass === 'shadow') {
        ctx.beginPath();
        ctx.arc(0, 0, HEN_R, 0, TAU);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else {
        ctx.scale(this.way, 1);
        paintHen(ctx, HEN_R, currentOutfit());
      }
      ctx.restore();
    }
  }

  private paintTreat(game: ClimbGame, still: boolean): void {
    const { ate } = game;
    const since = ate ? (game.steps - ate.step) / 60 : TREAT;
    if (!ate || since >= TREAT) return;
    this.ctx.globalAlpha = Math.min(1, 2 * (1 - since / TREAT));
    const y = ate.at[1] + 0.5 + (still ? 0 : 0.8 * since);
    for (const [dx, dy, color] of [[-0.035, 0, COLORS.inkEdge], [0.035, 0, COLORS.inkEdge], [0, 0.035, COLORS.inkEdge], [0, -0.035, COLORS.inkEdge], [0, 0, COLORS.mark]] as const) write(this.ctx, '+ ink', ate.at[0] + dx, y + dy, 0.55, color, 'center');
    this.ctx.globalAlpha = 1;
  }
}

/** A kernel to collect. Unlike the ones in the levels it is as bright as can be: she is to go for it. */
function paintCorn(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.25);
  halo.addColorStop(0, 'rgba(255, 246, 205, 0.85)');
  halo.addColorStop(1, 'rgba(255, 246, 205, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  kernelPath(ctx, r);
  ctx.fillStyle = COLORS.mark;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -0.3 * r, 0.14 * r, 0.2 * r, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255, 246, 227, 0.9)';
  ctx.fill();
  ctx.restore();
}

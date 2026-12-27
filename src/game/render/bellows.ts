import { SINK, plannedReach, type Pair } from '../bellows';
import type { Game } from '../engine';
import { COLORS, P, SH } from './theme';

/**
 * Bellows: two boards with a bag of pleated leather in between and a brass nozzle at one end, all of it inside of what things collide with. How far
 * they blow is a pale, dashed box on the backdrop, with one to three arrows for how hard they can. The gust itself is painted as a fan's wind is (yard.ts).
 */
const B = {
  leather: '#a4432f',
  fold: '#6f2419',
  shine: '#cf7455',
  board: '#c98f4e',
  boardLight: '#e6b877',
  brass: '#e9bd4b',
  brassDark: '#a87a1e',
  mouth: '#3b2620',
  stud: '#f6dc92',
  plan: 'rgba(255, 255, 255, 0.2)',
  halo: 'rgba(255, 255, 255, 0.8)',
  edge: '#3f7596',
  night: 'rgba(190, 220, 240, 0.6)',
};
type Ctx = CanvasRenderingContext2D;

/** Up to these forces one arrow, or two. */
const ARROWS = [12, 24];

/** On the backdrop: how far each pair will blow. */
export function paintBellowsWays(ctx: Ctx, game: Game, night = false): void {
  for (const p of game.bellows?.pairs ?? []) {
    const { from, dir, width } = p.wind;
    const reach = plannedReach(p, game.world);
    const n = reach.length;
    ctx.save();
    ctx.translate((from[0][0] + from[n - 1][0]) / 2, (from[0][1] + from[n - 1][1]) / 2);
    ctx.rotate(Math.atan2(dir[1], dir[0]));
    ctx.beginPath();
    ctx.moveTo(0, -width / 2);
    reach.forEach((far, i) => {
      ctx.lineTo(far, ((i / n) - 0.5) * width);
      ctx.lineTo(far, ((i + 1) / n - 0.5) * width);
    });
    ctx.lineTo(0, width / 2);
    if (!night) {
      ctx.fillStyle = B.plan;
      ctx.fill();
    }
    const lines = night ? [[0.05, B.night] as const] : ([[0.1, B.halo], [0.045, B.edge]] as const);
    const draw = () => {
      for (const [size, color] of lines) {
        ctx.lineWidth = size;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    };
    ctx.setLineDash([0.16, 0.16]);
    ctx.lineCap = 'butt';
    draw();
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    const { force } = p.def.bellows!;
    const far = reach[n >> 1];
    const wing = Math.min(0.2, width * 0.28);
    ctx.beginPath();
    for (let k = ARROWS.filter((f) => force > f).length; k >= 0; k--) {
      const x = 0.4 + k * 0.24;
      if (x + wing > far) continue;
      ctx.moveTo(x, wing);
      ctx.lineTo(x + wing, 0);
      ctx.lineTo(x, -wing);
    }
    draw();
    ctx.restore();
  }
}

export function paintBellows(ctx: Ctx, game: Game): void {
  const { bellows } = game;
  if (!bellows) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const p of bellows.pairs) {
      const { x, y } = p.body.getPosition();
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(p.body.getAngle());
      paintPair(ctx, p, p.was + (p.air - p.was) * game.alpha, pass === 'shadow');
      ctx.restore();
    }
  }
}

function paintPair(ctx: Ctx, { def }: Pair, air: number, shadow: boolean): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const top = h / 2 - SINK * h * (1 - air);
  if (shadow) {
    ctx.fillStyle = COLORS.shadow;
    ctx.fillRect(-w / 2, -h / 2, w, top + h / 2);
    return;
  }
  const board = Math.min(0.15, h * 0.17);
  const [low, high] = [-h / 2 + board, top - board];
  // The bag: as many pleats whatever is in it, only flatter.
  const pleats = Math.max(2, Math.round(h / 0.2));
  const deep = Math.min(0.12, w * 0.1);
  const edge = w / 2 - 0.03;
  const at = (i: number) => low + ((high - low) * i) / (2 * pleats);
  ctx.beginPath();
  for (let i = 0; i <= 2 * pleats; i++) ctx.lineTo(edge - (i % 2 ? 0 : deep), at(i));
  for (let i = 2 * pleats; i >= 0; i--) ctx.lineTo(-edge + (i % 2 ? 0 : deep), at(i));
  ctx.closePath();
  ctx.fillStyle = B.leather;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = B.fold;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  for (let i = 1; i < 2 * pleats; i++) {
    const inner = i % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(-edge + (inner ? deep : 0.02), at(i));
    ctx.lineTo(edge - (inner ? deep : 0.02), at(i));
    ctx.strokeStyle = inner ? B.fold : B.shine;
    ctx.lineWidth = Math.min(inner ? 0.05 : 0.03, ((high - low) / pleats) * 0.3);
    ctx.stroke();
  }
  // The boards, with a row of studs that hold the leather.
  for (const y of [-h / 2, top - board]) {
    ctx.fillStyle = B.board;
    ctx.fillRect(-w / 2, y, w, board);
    ctx.fillStyle = B.boardLight;
    ctx.fillRect(-w / 2, y + board * 0.62, w, board * 0.38);
    ctx.strokeStyle = P.woodEdge;
    ctx.lineWidth = 0.04;
    ctx.strokeRect(-w / 2 + 0.02, y + 0.02, w - 0.04, board - 0.04);
    const studs = Math.max(2, Math.round(w / 0.4));
    ctx.beginPath();
    for (let i = 0; i < studs; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / studs;
      ctx.moveTo(x + 0.028, y + board * 0.4);
      ctx.arc(x, y + board * 0.4, 0.028, 0, Math.PI * 2);
    }
    ctx.fillStyle = B.stud;
    ctx.fill();
  }
  // The nozzle, in the half that stays where it is.
  const side = def.bellows!.left ? -1 : 1;
  const mid = -h / 2 + (h * (1 - SINK)) / 2;
  const wide = h * (1 - SINK) * 0.47;
  const long = Math.min(0.6, w * 0.34);
  ctx.save();
  ctx.scale(side, 1);
  ctx.beginPath();
  ctx.moveTo(w / 2, mid + wide);
  ctx.quadraticCurveTo(w / 2 - long * 0.35, mid + wide * 0.45, w / 2 - long, mid + wide * 0.4);
  ctx.lineTo(w / 2 - long, mid - wide * 0.4);
  ctx.quadraticCurveTo(w / 2 - long * 0.35, mid - wide * 0.45, w / 2, mid - wide);
  ctx.closePath();
  ctx.fillStyle = B.brass;
  ctx.fill();
  ctx.strokeStyle = B.brassDark;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.fillStyle = B.mouth;
  ctx.fillRect(w / 2 - 0.07, mid - wide * 0.86, 0.07, wide * 1.72);
  ctx.restore();
}

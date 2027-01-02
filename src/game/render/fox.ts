import { FLIGHT, FLINCH } from '../foxes';
import type { Game, Pose } from '../engine';
import type { Vec } from '../types';
import type { Fox } from '../yard';
import { P, TAU, trace } from './theme';

/** What sets a big fox apart: the hat of a cunning one, the neckerchief and the hearts of one with nerve, and how he takes a hit. */
const F = {
  hat: '#4f7a3f',
  hatDark: '#33542a',
  plume: '#b5392c',
  scarf: '#b5392c',
  scarfDark: '#7d2218',
  spot: '#fff4dc',
  coat: '#e2752a',
  heart: '#c8372b',
  star: '#f0c24f',
  dust: 'rgba(235, 222, 194, 0.8)',
};

type Ctx = CanvasRenderingContext2D;

const blob = (ctx: Ctx, color: string, pts: Vec[], edge?: number) => {
  ctx.beginPath();
  trace(ctx, pts);
  if (edge) {
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = edge;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill();
};

/** How squashed he is, 0..1, and whether he has his eyes shut. */
export const flinching = ({ scare }: Fox): number => (scare && !scare.fled && scare.since < FLINCH ? Math.max(0, 1 - scare.since / 0.45) : 0);
const dazed = ({ scare }: Fox) => Boolean(scare && !scare.fled && scare.since < FLINCH);

/** Over the painted fox, in his own frame: facing right, one unit long. */
export function dressFox(ctx: Ctx, fox: Fox): void {
  const { def } = fox;
  const thin = 0.03 / (def.shape.kind === 'fox' ? def.shape.w : 1);
  if (def.nerve) {
    // A robber's neckerchief, knotted at the back.
    blob(ctx, F.scarfDark, [[0.03, 0.1], [0.08, 0.06], [0, -0.03], [-0.03, 0.04]], thin);
    blob(ctx, F.scarf, [[0.07, 0.13], [0.06, 0.03], [0.14, -0.07], [0.24, -0.06], [0.16, -0.16], [0.08, -0.08], [0.03, 0.05]], thin);
    ctx.fillStyle = F.spot;
    for (const [x, y] of [[0.075, 0.02], [0.115, -0.045], [0.155, -0.105]]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.013, 0, TAU);
      ctx.fill();
    }
  }
  if (def.cunning) {
    // A forester's cap with a feather that was never his.
    blob(ctx, F.plume, [[0.16, 0.24], [0.05, 0.36], [0.06, 0.29], [0.1, 0.22]], thin);
    blob(ctx, F.hat, [[0.1, 0.18], [0.45, 0.165], [0.33, 0.24], [0.24, 0.315], [0.16, 0.29]], thin);
    blob(ctx, F.hatDark, [[0.08, 0.165], [0.48, 0.15], [0.36, 0.2], [0.13, 0.215]]);
  }
  if (dazed(fox)) {
    // Eyes screwed up.
    ctx.beginPath();
    ctx.arc(0.295, 0.095, 0.055, 0, TAU);
    ctx.fillStyle = F.coat;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.26, 0.125);
    ctx.lineTo(0.325, 0.095);
    ctx.lineTo(0.26, 0.065);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.022;
    ctx.stroke();
  }
}

/** Hearts, stars and a quick way out. Over everything else, as a load on his back must not hide how he is doing. */
export function paintNerves(ctx: Ctx, game: Game, still: boolean, pose: Pose, paintFox: (ctx: Ctx, fox: Fox) => void): void {
  for (const fox of [...(game.yard?.nerves?.foxes ?? []), ...(game.flood?.runaways ?? []), ...(game.storm?.runaways ?? []), ...(game.bees?.runaways ?? []), ...(game.geysers?.runaways ?? []), ...(game.rivals?.runaways ?? []), ...(game.scarecrows?.runaways ?? [])]) {
    const { def, body } = fox;
    if (def.shape.kind !== 'fox') continue;
    const { w } = def.shape;
    const { since, fled, left } = fox.scare!;
    if (fled) {
      if (since < FLIGHT) paintFlight(ctx, fox, w, still, paintFox, game.flood?.deep);
      continue;
    }
    const p = game.pose(game.pieces.find((q) => q.body === body)!, pose);
    const over = p.y + 0.33 * w + 0.42;
    paintHearts(ctx, p.x, over > game.height - 0.35 ? p.y - 0.33 * w - 0.35 : over, left, def.nerve!, since);
    if (since < FLINCH) {
      for (let i = 0; i < 3; i++) {
        const a = (still ? 0 : since * 5) + (i * TAU) / 3;
        star(ctx, p.x + fox.dir * 0.24 * w + 0.27 * w * Math.cos(a), p.y + 0.27 * w + 0.07 * w * Math.sin(a), 0.13);
      }
    }
  }
}

/** One heart for every hit it takes. Those that are gone are hollow and cracked. */
function paintHearts(ctx: Ctx, x: number, y: number, left: number, of: number, since: number): void {
  const gap = 0.42;
  const wide = of * gap + 0.16;
  const at = Math.min(9.95 - wide / 2, Math.max(0.05 + wide / 2, x));
  ctx.beginPath();
  ctx.roundRect(at - wide / 2, y - 0.23, wide, 0.46, 0.23);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  for (let i = 0; i < of; i++) {
    const has = i < left;
    // The one that has just gone gives a jump.
    const r = 0.17 * (i === left && since < 0.3 ? 1.5 - since * 1.6 : 1);
    ctx.save();
    ctx.translate(at + (i - (of - 1) / 2) * gap, y - 0.01);
    ctx.scale(r, r);
    ctx.beginPath();
    ctx.moveTo(0, -0.95);
    ctx.bezierCurveTo(-1.5, 0.1, -0.9, 1.25, 0, 0.5);
    ctx.bezierCurveTo(0.9, 1.25, 1.5, 0.1, 0, -0.95);
    ctx.closePath();
    if (has) {
      ctx.fillStyle = F.heart;
      ctx.fill();
    }
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = has ? 0.22 : 0.16;
    ctx.stroke();
    if (!has) {
      ctx.beginPath();
      ctx.moveTo(0, 0.5);
      ctx.lineTo(-0.2, 0.15);
      ctx.lineTo(0.2, -0.15);
      ctx.lineTo(0, -0.8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** He leaps off whatever he stood on, and is out of there at the nearer side: over the water, if there is any (`ground` is how deep). */
function paintFlight(ctx: Ctx, fox: Fox, w: number, still: boolean, paintFox: (ctx: Ctx, fox: Fox) => void, ground = 0): void {
  const { since: t } = fox.scare!;
  const { x, y } = fox.body.getPosition();
  const dir = x < 5 ? -1 : 1;
  if (t < 0.7) {
    ctx.fillStyle = F.dust;
    for (let i = 0; i < 6; i++) {
      const out = ((i - 2.5) / 2.5) * (still ? 0.8 : 0.4 + t);
      ctx.beginPath();
      ctx.arc(x + out * w * 0.6, y - 0.3 * w + 0.1 * (i % 3), 0.2 * w * (1 - t / 0.7), 0, TAU);
      ctx.fill();
    }
  }
  if (still) return;
  const low = ground + 0.33 * w;
  const fall = y - low + 4.5 * t - 8 * t * t;
  const run = t * 5 + 3 * t * t;
  ctx.save();
  ctx.translate(x + dir * run, low + (fall > 0 ? fall : 0.18 * w * Math.abs(Math.sin(t * 11))));
  paintFox(ctx, { ...fox, dir, walked: 0 });
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * TAU) / 10;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
  }
  ctx.closePath();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.fillStyle = F.star;
  ctx.fill();
}

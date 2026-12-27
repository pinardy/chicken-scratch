import type { Game, Pose } from '../engine';
import { DEG, dist } from '../geometry';
import { isRope } from '../inks';
import { HOOK_R, REACH, WHEEL_R, wheelOf, type Gondola } from '../zip';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark } from './theme';

/**
 * Zip lines: a pole, a steel wire from its top and a hook at either end. They are pale and thin, as everything passes in front of them. A gondola
 * is a painted tub in an iron bow, and the wheel at the top of that runs on the wire.
 */
const Z = {
  pole: '#b98d63',
  poleEdge: '#7c5836',
  wire: '#dfe6ea',
  steel: '#4d5a66',
  steelEdge: '#232b33',
  tub: '#c4473a',
  tubDark: '#8f2b20',
  tubEdge: '#4f150f',
  trim: '#fff3da',
  wheel: '#f0c24f',
  wheelDark: '#a87c16',
};

type Ctx = CanvasRenderingContext2D;

/** Poles and wires, behind everything that can be touched. */
export function paintWires(ctx: Ctx, { zip }: Game): void {
  if (!zip) return;
  for (const { def } of zip.wires) {
    if (def.shape.kind !== 'box') continue;
    const { w, h } = def.shape;
    ctx.save();
    ctx.translate(def.x, def.y);
    ctx.rotate((def.angle ?? 0) * DEG);
    ctx.beginPath();
    ctx.roundRect(-w * 0.32, -h / 2, w * 0.64, h + 0.05, 0.06);
    ctx.fillStyle = Z.pole;
    ctx.fill();
    ctx.strokeStyle = Z.poleEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    // Rungs, as on a pylon.
    ctx.beginPath();
    for (let y = -h / 2 + 0.35; y < h / 2 - 0.2; y += 0.55) {
      ctx.moveTo(-w * 0.5, y);
      ctx.lineTo(w * 0.5, y);
    }
    ctx.lineWidth = 0.06;
    ctx.stroke();
    ctx.restore();
  }
  for (const { ends } of zip.wires) {
    for (const [dx, dy, width, color] of [[SH[0], SH[1], 0.07, COLORS.shadow], [0, 0, 0.1, Z.steelEdge], [0, 0, 0.045, Z.wire]] as const) {
      ctx.beginPath();
      ctx.moveTo(ends[0][0] + dx, ends[0][1] + dy);
      ctx.lineTo(ends[1][0] + dx, ends[1][1] + dy);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
}

/** The hooks go over the lines that hang on them, with a bit of twine to one that passes a little way off. */
export function paintHooks(ctx: Ctx, { zip, stroke, strokeInk }: Game): void {
  if (!zip) return;
  const { hung } = zip;
  for (const { ends } of zip.wires) {
    for (const [x, y] of ends) {
      for (const h of hung) {
        if (dist(h.at, [x, y]) > REACH || dist(h.at, [x, y]) < HOOK_R) continue;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(...h.at);
        ctx.strokeStyle = P.twine;
        ctx.lineWidth = 0.06;
        ctx.stroke();
      }
      disc(ctx, [x, y], HOOK_R + 0.05, Z.steelEdge);
      disc(ctx, [x, y], HOOK_R + 0.015, Z.steel);
      disc(ctx, [x, y], HOOK_R * 0.5, Z.wire);
    }
  }
  if (!stroke) return;
  const { hooks, wheels } = zip.preview(stroke, isRope(strokeInk));
  for (const [spots, r] of [[hooks, HOOK_R + 0.17], [wheels, WHEEL_R + 0.14]] as const) {
    for (const at of spots) {
      ctx.beginPath();
      ctx.arc(...at, r, 0, TAU);
      strokeMark(ctx, 0.06);
    }
  }
}

/** The bow that a gondola hangs in, behind the tub and whoever is on board. */
export function paintBows(ctx: Ctx, game: Game, pose: Pose): void {
  for (const g of game.zip?.gondolas ?? []) {
    if (!g.body.isActive()) continue;
    place(ctx, game, g, pose, () => paintBow(ctx, g.def));
  }
}

function paintBow(ctx: Ctx, def: PieceDef): void {
  bowPath(ctx, def);
  for (const [color, width] of [[Z.steelEdge, 0.12], [Z.steel, 0.065]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function bowPath(ctx: Ctx, def: PieceDef): void {
  ctx.beginPath();
  if (def.shape.kind !== 'cup') return;
  const { w, h, t } = def.shape;
  const side = w / 2 - t / 2;
  ctx.moveTo(-side, h / 2 - 0.12);
  ctx.lineTo(-side, h / 2 + 0.05);
  ctx.lineTo(...wheelOf(def));
  ctx.lineTo(side, h / 2 + 0.05);
  ctx.lineTo(side, h / 2 - 0.12);
}

/** In the dark: the bow and the wheel in outline, over that of the tub. */
export function outlineBow(ctx: Ctx, def: PieceDef): void {
  const [x, y] = wheelOf(def);
  bowPath(ctx, def);
  ctx.moveTo(x + WHEEL_R, y);
  ctx.arc(x, y, WHEEL_R, 0, TAU);
  ctx.stroke();
}

/** The wheels go in front of the lines they run on, and before anything moves a sign says which way. */
export function paintWheels(ctx: Ctx, game: Game, pose: Pose): void {
  const { zip } = game;
  if (!zip) return;
  for (const g of zip.gondolas) {
    if (!g.body.isActive()) continue;
    place(ctx, game, g, pose, () => {
      ctx.translate(...wheelOf(g.def));
      disc(ctx, [SH[0], SH[1]], WHEEL_R, COLORS.shadow);
      disc(ctx, [0, 0], WHEEL_R, Z.steelEdge);
      disc(ctx, [0, 0], WHEEL_R - 0.035, Z.wheel);
      ctx.rotate(-g.run / WHEEL_R);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const [x, y] = [Math.cos((k * Math.PI) / 3) * (WHEEL_R - 0.05), Math.sin((k * Math.PI) / 3) * (WHEEL_R - 0.05)];
        ctx.moveTo(-x, -y);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = Z.wheelDark;
      ctx.lineWidth = 0.035;
      ctx.stroke();
      disc(ctx, [0, 0], 0.06, Z.steelEdge);
    });
    if (game.status !== 'ready') continue;
    const look = zip.outlook(g);
    if (look) paintWay(ctx, look);
    // It hangs from nothing yet: this is as far as it reaches for a line.
    else {
      ctx.beginPath();
      ctx.arc(...zip.wheelAt(g), REACH + 0.05, 0, TAU);
      ctx.setLineDash([0.16, 0.14]);
      strokeMark(ctx, 0.05);
      ctx.setLineDash([]);
    }
  }
}

/** Chevrons over the line, ahead of the wheel. */
function paintWay(ctx: Ctx, { at, dir, way }: { at: Vec; dir: Vec; way: number }): void {
  if (!way) return;
  const [dx, dy] = [dir[0] * way, dir[1] * way];
  // On whichever side of the line is up.
  const up = dx < 0 ? -1 : 1;
  ctx.beginPath();
  for (const far of [0.45, 0.68, 0.91]) {
    const [x, y] = [at[0] + dx * far - dy * 0.27 * up, at[1] + dy * far + dx * 0.27 * up];
    ctx.moveTo(x - dx * 0.07 - dy * 0.12, y - dy * 0.07 + dx * 0.12);
    ctx.lineTo(x + dx * 0.07, y + dy * 0.07);
    ctx.lineTo(x - dx * 0.07 + dy * 0.12, y - dy * 0.07 - dx * 0.12);
  }
  strokeMark(ctx, 0.06);
}

/** Called with the outline of the tub as the current path. It fills, clips, adds detail, and returns the edge colour. */
export function paintTub(ctx: Ctx, def: PieceDef): string {
  ctx.fillStyle = Z.tub;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'cup') return Z.tubEdge;
  const { w, h, t } = def.shape;
  ctx.fillStyle = Z.tubDark;
  ctx.fillRect(-w / 2, -h / 2, w, t * 0.45);
  ctx.fillStyle = Z.trim;
  ctx.fillRect(-w / 2, h / 2 - 0.13, w, 0.13);
  ctx.fillRect(-w / 2, -h / 2 + t * 0.62, w, t * 0.2);
  return Z.tubEdge;
}

function place(ctx: Ctx, game: Game, g: Gondola, pose: Pose, paint: () => void): void {
  const p = game.pose(game.pieces.find((q) => q.body === g.body)!, pose);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a);
  paint();
  ctx.restore();
}

function disc(ctx: Ctx, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

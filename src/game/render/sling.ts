import type { Game } from '../engine';
import { dist, lerp } from '../geometry';
import type { Mark } from '../marks';
import { FULL, pouchOf, slingParts } from '../sling';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/**
 * Slingshots. The fork is painted exactly inside its collision shape, like everything else. The bands and the pouch are too for
 * as long as they rest; when they are pulled, the pouch goes with the finger and whatever lies in it goes along, between the two bands.
 */
const S = {
  bark: '#7a4d2e',
  barkLight: '#96653f',
  band: '#d0503f',
  bandEdge: '#6e1d14',
  leather: '#a86a38',
  leatherEdge: '#4a2a14',
  stitch: 'rgba(255, 240, 214, 0.75)',
};

/** The pouch is this many points long. It wraps this far round what is in it, either way from its back. */
const POINTS = 7;
const WRAP = 1.15;
/** Pulled this far (metres), it is wrapped all the way. */
const TAUT = 0.45;

const inFrame = (ctx: CanvasRenderingContext2D, def: PieceDef, paint: () => void) => {
  ctx.save();
  ctx.translate(def.x, def.y);
  ctx.rotate(((def.angle ?? 0) * Math.PI) / 180);
  paint();
  ctx.restore();
};

function parts(ctx: CanvasRenderingContext2D, list: Vec[][]): void {
  ctx.beginPath();
  for (const pts of list) trace(ctx, pts);
}

/** Behind everything that moves: the forks, and the far band of each. */
export function paintForks(ctx: CanvasRenderingContext2D, game: Game, calm: boolean): void {
  if (!game.slings) return;
  for (const [i, { def }] of game.slings.slings.entries()) {
    const { fork } = slingParts(def);
    const { u, tip } = pouchOf(def);
    inFrame(ctx, { ...def, x: def.x + SH[0], y: def.y + SH[1] }, () => {
      parts(ctx, fork);
      ctx.fillStyle = COLORS.shadow;
      ctx.fill();
    });
    inFrame(ctx, def, () => {
      // The edge goes round the whole of it, so all of that first and then the wood over the seams.
      parts(ctx, fork);
      ctx.strokeStyle = P.timberEdge;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.fillStyle = S.bark;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      const foot = -(def.shape.kind === 'box' ? def.shape.h : 0) / 2;
      const grain: Vec[][] = [
        [[-0.03 * u, foot], [-0.03 * u, tip - 0.62 * u]],
        [[-0.45 * u, tip - 0.36 * u], [-0.45 * u, tip]],
        [[0.45 * u, tip - 0.36 * u], [0.45 * u, tip]],
        [[-0.1 * u, tip - 0.62 * u], [-0.4 * u, tip - 0.4 * u]],
        [[0.1 * u, tip - 0.62 * u], [0.4 * u, tip - 0.4 * u]],
      ];
      for (const [a, b] of grain) {
        ctx.moveTo(...a);
        ctx.lineTo(...b);
      }
      ctx.strokeStyle = S.barkLight;
      ctx.lineWidth = 0.035 * u;
      ctx.stroke();
      ctx.restore();
    });
    const { wrap, hooks } = strapOf(game, i, calm);
    band(ctx, hooks[1], wrap[wrap.length - 1], u);
  }
}

/** In front of what lies in the pouch: the pouch itself, and the near band. */
export function paintBands(ctx: CanvasRenderingContext2D, game: Game, calm: boolean): void {
  if (!game.slings) return;
  for (const [i, { def }] of game.slings.slings.entries()) {
    const { u } = pouchOf(def);
    const { wrap, hooks } = strapOf(game, i, calm);
    band(ctx, hooks[0], wrap[0], u);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, width, dash] of [[S.leatherEdge, 0.085, null], [S.leather, 0.055, null], [S.stitch, 0.012, [0.05, 0.05]]] as const) {
      ctx.beginPath();
      wrap.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = color;
      ctx.lineWidth = width * u;
      ctx.setLineDash(dash ? dash.map((d) => d * u) : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Where the bands are tied on.
    inFrame(ctx, def, () => {
      const { tip, arm } = pouchOf(def);
      for (const side of [-1, 1]) {
        const x = side * (u / 2 - arm / 2);
        ctx.fillStyle = S.bandEdge;
        ctx.fillRect(x - arm / 2, tip - 0.215 * u, arm, 0.1 * u);
        ctx.fillStyle = S.band;
        ctx.fillRect(x - arm / 2, tip - 0.2 * u, arm, 0.03 * u);
        ctx.fillRect(x - arm / 2, tip - 0.155 * u, arm, 0.03 * u);
      }
    });
  }
}

/** Where the pouch is right now, from its left end to its right, and where the bands are tied on. On the board. */
function strapOf(game: Game, i: number, calm: boolean): { wrap: Vec[]; hooks: [Vec, Vec] } {
  const { def, at } = game.slings!.slings[i];
  const { u, tip, floor, inside, arm, y: middle } = pouchOf(def);
  const back = game.slings!.pouch(i, game.pull, calm);
  const a = ((def.angle ?? 0) * Math.PI) / 180;
  const put = ([x, y]: Vec): Vec => [def.x + x * Math.cos(a) - y * Math.sin(a), def.y + x * Math.sin(a) + y * Math.cos(a)];
  const low = floor - 0.035 * u;
  // At rest it is what the engine has it be.
  const rest: Vec[] = [[-inside, low + 0.21 * u], [-0.295 * u, low + 0.105 * u], [-0.2 * u, low], [0, low], [0.2 * u, low], [0.295 * u, low + 0.105 * u], [inside, low + 0.21 * u]];
  const far = Math.hypot(...back);
  const t = Math.min(1, far / TAUT);
  const way = far > 0.001 ? Math.atan2(back[1], back[0]) : a - Math.PI / 2;
  const r = middle - floor + 0.04 * u;
  const wrap = rest.map((p, k): Vec => {
    const [x, y] = put(p);
    const turn = way + (k / (POINTS - 1) - 0.5) * 2 * WRAP;
    const round: Vec = [at[0] + back[0] + Math.cos(turn) * r, at[1] + back[1] + Math.sin(turn) * r];
    return lerp([x + back[0], y + back[1]], round, t);
  });
  const hook = (side: number) => put([side * (u / 2 - arm / 2), tip - 0.165 * u]);
  return { wrap, hooks: [hook(-1), hook(1)] };
}

function band(ctx: CanvasRenderingContext2D, from: Vec, to: Vec, u: number): void {
  // Rubber gets thinner as it is stretched.
  const width = u * Math.max(0.035, 0.06 - 0.018 * dist(from, to));
  ctx.lineCap = 'round';
  for (const [color, w] of [[S.bandEdge, width + 0.03], [S.band, width]] as const) {
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- taking aim

/** Further than full stretch makes no difference, so it isn't shown. */
const within = (from: Vec, to: Vec): Vec => {
  const d = dist(from, to);
  return d > FULL ? lerp(from, to, FULL / d) : to;
};

/** While a slingshot is being pulled: the start of the flight, and how far back the finger is. */
export function paintAim(ctx: CanvasRenderingContext2D, game: Game): void {
  const { pull, slings } = game;
  if (!pull || !slings) return;
  const sling = slings.slings[pull.sling];
  const aim = slings.aim(pull);
  if (!sling || !aim) return;
  if (dist(sling.at, pull.to) > 0.05) {
    const end = within(sling.at, pull.to);
    const way = Math.atan2(end[1] - sling.at[1], end[0] - sling.at[0]);
    // Full stretch.
    ctx.beginPath();
    ctx.arc(sling.at[0], sling.at[1], FULL, way - 0.32, way + 0.32);
    ctx.setLineDash([0.02, 0.16]);
    ctx.strokeStyle = COLORS.goalHalo;
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.strokeStyle = COLORS.inkEdge;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.setLineDash([]);
    grip(ctx, [sling.at[0] + aim.back[0], sling.at[1] + aim.back[1]], end, aim.power > 0, 0.4 * sling.pouch.u);
  }
  const dots = slings.dots(pull);
  dots.forEach(([x, y], i) => {
    const r = 0.105 - 0.009 * i;
    ctx.beginPath();
    ctx.arc(x, y, r + 0.035, 0, TAU);
    ctx.fillStyle = COLORS.inkEdge;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
  });
}

/** A thread from the back of the pouch to the finger, and a ring there. Without a ring it isn't far enough to be a shot. */
function grip(ctx: CanvasRenderingContext2D, from: Vec, to: Vec, on: boolean, pouch: number): void {
  const d = dist(from, to);
  if (d > pouch + 0.2) {
    ctx.beginPath();
    ctx.moveTo(...lerp(from, to, pouch / d));
    ctx.lineTo(...lerp(from, to, 1 - 0.17 / d));
    strokeMark(ctx, 0.03, 'ink');
  }
  ctx.beginPath();
  ctx.arc(to[0], to[1], on ? 0.17 : 0.06, 0, TAU);
  if (on) strokeMark(ctx, 0.06, 'ink');
  else {
    ctx.fillStyle = COLORS.inkEdge;
    ctx.fill();
  }
}

// --------------------------------------------------- pulls that are only shown

/** What a hint says: pull it back to the ring. */
export function paintPullHint(ctx: CanvasRenderingContext2D, { pull }: Mark): void {
  if (!pull) return;
  const to = within(pull.from, pull.to);
  ctx.save();
  ctx.setLineDash([0.22, 0.2]);
  ctx.beginPath();
  ctx.moveTo(...pull.from);
  ctx.lineTo(...lerp(pull.from, to, 1 - 0.3 / dist(pull.from, to)));
  strokeMark(ctx, 0.08, 'ink');
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(to[0], to[1], 0.3, 0, TAU);
  strokeMark(ctx, 0.07);
  ctx.restore();
}

/** How far it was pulled last time. */
export function paintPullGhost(ctx: CanvasRenderingContext2D, { pull }: Mark, alpha: number): void {
  if (!pull) return;
  const to = within(pull.from, pull.to);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.045;
  ctx.setLineDash([0.1, 0.12]);
  ctx.beginPath();
  ctx.moveTo(...pull.from);
  ctx.lineTo(...to);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(to[0], to[1], 0.2, 0, TAU);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.35)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The same on a picture of a win, in the style of the lines there. */
export function paintPullTrace(ctx: CanvasRenderingContext2D, { pull }: Mark): void {
  if (!pull) return;
  const to = within(pull.from, pull.to);
  for (const [color, width] of [['rgba(58, 36, 24, 0.55)', 0.13], ['rgba(255, 250, 240, 0.95)', 0.07]] as const) {
    ctx.beginPath();
    ctx.moveTo(...pull.from);
    ctx.lineTo(...to);
    ctx.moveTo(to[0] + 0.18, to[1]);
    ctx.arc(to[0], to[1], 0.18, 0, TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

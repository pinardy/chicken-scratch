import type { Game, PieceInstance, Pose } from '../engine';
import { currentOutfit } from '../flock';
import { CLING, type Sticky } from '../talents';
import type { PieceDef, Talent, Vec } from '../types';
import { paintPlumage } from './hen';
import { COLORS, INK_LOOKS, P, TAU, type Overlay } from './theme';

/*
 * What tells a hen with a talent from the others, by shape and not by colour alone: the heavy one carries a barbell whose plates stick out at
 * either side, the light one is a small hen in a ball of down with one long feather, and the sticky one stands in big honey boots.
 * In units of her radius, y up and facing right, as all that she wears (hen.ts), and not much further out than a hat.
 */
const C = {
  iron: '#56606f',
  ironEdge: '#1f2530',
  ironShine: '#aab4c2',
  down: '#ffffff',
  downEdge: '#6f86a3',
  quill: '#cfe6f5',
  dry: '#b08a5c',
  dryEdge: '#5b3c1c',
};
const HONEY = INK_LOOKS.honey;
/** How big she is inside all that down. */
const WITHIN = 0.74;
const LINE = 0.085;
/** From her edge to the middle of the clock (m), and how wide that is. */
const CLOCK = 0.2;
const CLOCK_W = 0.14;
/** For the last bit of it (s) the clock blinks. */
const LAST = 0.5;

type Ctx = CanvasRenderingContext2D;

/** On the backdrop, which is painted once: what never moves. Nothing of this. */
export function paintTalentsStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces: the long feather. */
export function paintTalentsBack(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  for (const p of shown(game, 'feather')) inFrame(ctx, game, p, pose, () => {
    featherPath(ctx);
    fillLine(ctx, C.quill, C.downEdge);
    ctx.beginPath();
    ctx.moveTo(0, 0.6);
    ctx.quadraticCurveTo(0, 1.35, -0.75, 1.72);
    ctx.lineWidth = 0.055;
    ctx.stroke();
  });
}

/** Right over the hens, and under what has been drawn. */
export function paintGear(ctx: Ctx, game: Game, pose: Pose): void {
  for (const p of shown(game)) {
    const talent = p.def.talent!;
    const s = talent === 'sticky' ? game.talents!.stickies.find((x) => x.piece === p) : undefined;
    inFrame(ctx, game, p, pose, () => {
      if (talent === 'heavy') paintBarbell(ctx);
      else if (talent === 'feather') paintDown(ctx, Boolean(p.def.walks));
      else paintBoots(ctx, Boolean(s?.fresh || s?.hold));
    });
  }
}

/** In front of everything: the spot where she clings, and how much longer. */
export function paintTalents(ctx: Ctx, game: Game, overlay: Overlay, pose: Pose): void {
  for (const s of game.talents!.stickies) if (s.hold && s.body.isActive()) paintHold(ctx, game, s, overlay.clock === 0, pose);
}

/** At night, what she wears has an outline like all that moves (night.ts). */
export function outlineTalents(ctx: Ctx, game: Game, color: string, pose: Pose): void {
  for (const p of game.talents ? shown(game) : []) inFrame(ctx, game, p, pose, () => {
    ctx.beginPath();
    if (p.def.talent === 'heavy') platePath(ctx);
    else if (p.def.talent === 'feather') featherPath(ctx);
    else bootPath(ctx);
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.12;
    ctx.stroke();
  });
}

function shown({ pieces, fires, eggs }: Game, only?: Talent): PieceInstance[] {
  return pieces.filter((p) => p.def.talent && (!only || p.def.talent === only) && p.def.shape.kind === 'ball' && !fires?.isBurnt(p.body) && !eggs?.isBroken(p.body));
}

function inFrame(ctx: Ctx, game: Game, p: PieceInstance, pose: Pose, paint: () => void): void {
  const at = game.pose(p, pose);
  const r = radiusOf(p.def);
  const w = game.walkers?.of(p.body);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.a);
  // Who walks in her sleep faces the way she goes.
  ctx.scale(w && w.dir < 0 ? -r : r, r);
  ctx.lineCap = ctx.lineJoin = 'round';
  paint();
  ctx.restore();
}

const radiusOf = ({ shape }: PieceDef): number => (shape.kind === 'ball' ? shape.r : 0.4);

function fillLine(ctx: Ctx, fill: string, edge: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = LINE;
  ctx.stroke();
}

// --------------------------------------------------------------- heavy

function platePath(ctx: Ctx): void {
  for (const side of [-1, 1]) {
    ctx.roundRect(side * 0.76 - 0.17, -0.94, 0.34, 0.94, 0.1);
    ctx.roundRect(side * 1.02 - 0.11, -0.8, 0.22, 0.66, 0.08);
  }
}

function paintBarbell(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-0.8, -0.47);
  ctx.lineTo(0.8, -0.47);
  ctx.strokeStyle = C.ironEdge;
  ctx.lineWidth = 0.3;
  ctx.stroke();
  ctx.strokeStyle = C.ironShine;
  ctx.lineWidth = 0.14;
  ctx.stroke();
  ctx.beginPath();
  platePath(ctx);
  fillLine(ctx, C.iron, C.ironEdge);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 0.76 - 0.06, -0.2);
    ctx.lineTo(side * 0.76 - 0.06, -0.62);
  }
  ctx.strokeStyle = C.ironShine;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  // She means it.
  ctx.beginPath();
  ctx.moveTo(0.02, 0.6);
  ctx.lineTo(0.44, 0.46);
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.12;
  ctx.stroke();
}

// ------------------------------------------------------------- feather

/** One long feather, up and back from her crown. */
function featherPath(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(0, 0.6);
  ctx.bezierCurveTo(0.5, 1.3, 0.1, 1.9, -0.95, 1.85);
  ctx.bezierCurveTo(-0.75, 1.4, -0.7, 0.9, 0, 0.6);
  ctx.closePath();
}

const TUFTS = 9;
function paintDown(ctx: Ctx, asleep: boolean): void {
  // The tips of the down are where the others have their edge, so that she looks as big as she is to whatever she bumps into.
  for (const [r, color] of [[0.36, C.downEdge], [0.36 - LINE, C.down]] as const) {
    ctx.beginPath();
    for (let i = 0; i < TUFTS; i++) {
      const a = ((i + 0.5) / TUFTS) * TAU;
      const [x, y] = [0.74 * Math.cos(a), 0.74 * Math.sin(a)];
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.75, 0, TAU);
  ctx.fillStyle = C.down;
  ctx.fill();
  ctx.save();
  ctx.translate(0.08, 0);
  ctx.beginPath();
  ctx.arc(0, 0, WITHIN, 0, TAU);
  paintPlumage(ctx, WITHIN, { breed: currentOutfit().breed, hat: 'straw' });
  ctx.restore();
  // Down over her edge, too.
  ctx.beginPath();
  for (let i = 0; i < TUFTS; i++) {
    const a = (i / TUFTS) * TAU;
    ctx.moveTo(0.06 + 0.78 * Math.cos(a - 0.3), 0.78 * Math.sin(a - 0.3));
    ctx.quadraticCurveTo(0.06 + 0.56 * Math.cos(a), 0.56 * Math.sin(a), 0.06 + 0.78 * Math.cos(a + 0.3), 0.78 * Math.sin(a + 0.3));
  }
  ctx.fillStyle = C.down;
  ctx.fill();
  if (!asleep) return;
  // Her eyes are shut.
  ctx.beginPath();
  ctx.moveTo(0.1, 0.16);
  ctx.lineTo(0.34, 0.16);
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.1;
  ctx.stroke();
}

// -------------------------------------------------------------- sticky

/** A pair of boots, toes to the front. */
function bootPath(ctx: Ctx): void {
  for (const x of [-0.42, 0.28]) {
    ctx.moveTo(x - 0.25, -0.36);
    ctx.lineTo(x + 0.2, -0.36);
    ctx.lineTo(x + 0.2, -0.68);
    ctx.quadraticCurveTo(x + 0.5, -0.7, x + 0.46, -1.02);
    ctx.lineTo(x - 0.25, -1.02);
    ctx.closePath();
  }
}

function paintBoots(ctx: Ctx, honey: boolean): void {
  const [fill, edge] = honey ? [HONEY.fill, HONEY.edge] : [C.dry, C.dryEdge];
  ctx.beginPath();
  if (honey) {
    // It hangs from her soles in drops.
    for (const [x, y, r] of [[-0.52, -1.06, 0.12], [-0.14, -1.08, 0.1], [0.2, -1.08, 0.12], [0.58, -1.05, 0.1]]) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    fillLine(ctx, fill, edge);
    ctx.beginPath();
  }
  bootPath(ctx);
  fillLine(ctx, fill, edge);
  ctx.beginPath();
  for (const x of [-0.42, 0.28]) {
    if (honey) {
      ctx.moveTo(x - 0.1, -0.5);
      ctx.lineTo(x - 0.1, -0.8);
    } else {
      // Dry and cracked.
      ctx.moveTo(x - 0.14, -0.54);
      ctx.lineTo(x + 0.02, -0.68);
      ctx.lineTo(x - 0.06, -0.8);
      ctx.lineTo(x + 0.14, -0.92);
    }
  }
  ctx.strokeStyle = honey ? HONEY.shine!.color : edge;
  ctx.lineWidth = honey ? 0.09 : 0.06;
  ctx.stroke();
}

function paintHold(ctx: Ctx, game: Game, s: Sticky, still: boolean, pose: Pose): void {
  const hold = s.hold!;
  const { x, y } = game.pose(s.piece, pose);
  const r = radiusOf(s.piece.def);
  const spot = hold.to.getWorldPoint({ x: hold.spot[0], y: hold.spot[1] });
  const d = Math.hypot(spot.x - x, spot.y - y) || 1;
  const [ux, uy] = [(spot.x - x) / d, (spot.y - y) / d];
  ctx.save();
  ctx.lineCap = 'round';
  // A dollop where they touch, spread out to both sides along it.
  const dollop: Array<[Vec, number]> = [[[0, 0.02], 0.15], [[0.2, 0.05], 0.1], [[-0.2, 0.05], 0.1]];
  for (const [color, less] of [[HONEY.edge, 0], [HONEY.fill, 0.035]] as const) {
    ctx.beginPath();
    for (const [[across, back], size] of dollop) {
      const [px, py] = [spot.x - uy * across - ux * back, spot.y + ux * across - uy * back];
      ctx.moveTo(px + size - less, py);
      ctx.arc(px, py, size - less, 0, TAU);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
  const left = Math.max(0, hold.left / CLING);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(x, y, r + CLOCK, 0, TAU);
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = CLOCK_W + 0.07;
  ctx.stroke();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = CLOCK_W;
  ctx.stroke();
  if (still || hold.left > LAST || Math.floor(hold.left * 10) % 2) {
    ctx.beginPath();
    ctx.arc(x, y, r + CLOCK, TAU / 4, TAU / 4 - left * TAU, true);
    ctx.strokeStyle = HONEY.fill;
    ctx.stroke();
  }
  ctx.restore();
}

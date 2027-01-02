import { canopyOf, reachOf, type Chute } from '../chutes';
import type { Game, Pose } from '../engine';
import { lessMotion } from '../motion';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, type Overlay } from './theme';

/*
 * Parachutes. Folded, it is a red pack strapped to whoever has one, inside her outline, so that a player sees who does before anything moves.
 * Open, it is a canopy of red and cream gores on twine. The canopy collides with nothing: what counts about it is the strip right above
 * her (chutes.ts), which is where the strings run.
 */
const C = {
  red: '#c8402f',
  redDeep: '#9c2f22',
  edge: '#4a1c14',
  strap: '#5a3421',
};
/** How many gores the canopy has. */
const GORES = 5;
/** How far it sways, in radians, and how fast, for each step it has been open. */
const SWAY = 0.05;
const SWAY_PACE = 0.06;

type Ctx = CanvasRenderingContext2D;

/** On the backdrop, which is painted once: what never moves. Nothing of this. */
export function paintChutesStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces: nothing either. Cloth and pack go over whoever wears them. */
export function paintChutesBack(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

/** In front of everything: nothing, as lines and water go over the cloth. */
export function paintChutes(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

/** Right over the pieces and under what has been drawn, so that a line through the canopy can be seen to go through it. */
export function paintCanopies(ctx: Ctx, game: Game, overlay: Overlay, pose: Pose): void {
  if (!game.chutes) return;
  const still = overlay.clock === 0 || lessMotion();
  const shown = game.chutes.chutes.filter((c) => isThere(game, c));
  for (const pass of ['shadow', 'body'] as const) {
    for (const c of shown) {
      if (c.open <= 0) continue;
      const p = game.pose(c.piece, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(-c.up[0], c.up[1]) + c.lean + (still ? 0 : SWAY * c.open * Math.sin(c.age * SWAY_PACE)));
      const look = clothOf(c);
      if (pass === 'shadow') {
        canopyPath(ctx, look);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else {
        paintStrings(ctx, look);
        paintCanopy(ctx, look);
      }
      ctx.restore();
    }
  }
  for (const c of shown) {
    const p = game.pose(c.piece, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintPack(ctx, c.piece.def, reachOf(c.body), c.open);
    ctx.restore();
  }
}

/** At night, an open canopy has an outline like all that moves (night.ts). */
export function outlineChutes(ctx: Ctx, game: Game, color: string, pose: Pose): void {
  for (const c of game.chutes?.chutes ?? []) {
    if (c.open <= 0 || !isThere(game, c)) continue;
    const p = game.pose(c.piece, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(-c.up[0], c.up[1]) + c.lean);
    canopyPath(ctx, clothOf(c));
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.055;
    ctx.stroke();
    ctx.restore();
  }
}

/** Whoever has been broken, burnt, melted or carried off has no parachute to show. */
const isThere = (game: Game, { body }: Chute): boolean =>
  body.isActive() && !game.eggs?.isBroken(body) && !game.fires?.isBurnt(body) && !game.crates?.isBroken(body) && !game.snow?.isMelted(body) && !game.ice?.isMelted(body);

/** The canopy as it is right now, in a frame with her middle at the origin and the way to the canopy as y. */
interface Cloth {
  half: number;
  rim: number;
  high: number;
  /** Where the strings meet, on her. */
  knot: number;
}

function clothOf(c: Chute): Cloth {
  const r = reachOf(c.body);
  const { half, rim, top } = canopyOf(r);
  // It comes out of the pack narrow, and fills.
  const t = c.open * c.open * (3 - 2 * c.open);
  const knot = 0.55 * r;
  return { half: half * (0.2 + 0.8 * t), rim: knot + (rim - knot) * (0.35 + 0.65 * t), high: (top - rim) * (0.6 + 0.4 * t), knot };
}

/** Where seam number i (0..GORES) is at the rim, and a quarter of an ellipse from there to the top. */
const seamAt = ({ half }: Cloth, i: number): number => -half * Math.cos((Math.PI * i) / GORES);

function canopyPath(ctx: Ctx, look: Cloth): void {
  const { half, rim, high } = look;
  ctx.beginPath();
  ctx.moveTo(-half, rim);
  ctx.ellipse(0, rim, half, high, 0, Math.PI, 0, true);
  // The hem is scalloped: each gore bellies up between its strings.
  for (let i = GORES; i > 0; i--) {
    const [a, b] = [seamAt(look, i), seamAt(look, i - 1)];
    ctx.quadraticCurveTo((a + b) / 2, rim + 0.22 * high, b, rim);
  }
  ctx.closePath();
}

function paintCanopy(ctx: Ctx, look: Cloth): void {
  const { half, rim, high } = look;
  // Gores of red and cream in turn, from the outside in. A seam is the same ellipse as the edge, only narrower.
  ctx.save();
  canopyPath(ctx, look);
  ctx.clip();
  for (let i = 0; 2 * i < GORES; i++) {
    ctx.beginPath();
    ctx.ellipse(0, rim, Math.abs(seamAt(look, i)), high, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? P.cream : C.red;
    ctx.fill();
  }
  ctx.restore();
  canopyPath(ctx, look);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  // The vent at the top, which is what tells it from a balloon.
  ctx.beginPath();
  ctx.ellipse(0, rim + high, half * 0.16, high * 0.07, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.edge;
  ctx.fill();
}

function paintStrings(ctx: Ctx, look: Cloth): void {
  const { rim, knot } = look;
  ctx.beginPath();
  for (let i = 0; i <= GORES; i++) {
    const x = seamAt(look, i);
    ctx.moveTo(x, rim);
    ctx.lineTo(Math.sign(x) * 0.12 * look.half, knot);
  }
  ctx.strokeStyle = P.twine;
  ctx.lineWidth = 0.03;
  ctx.stroke();
}

/** The pack, in her own frame: on a bird's back, round an egg's middle, and tied to a box like a parcel. Empty, it is flat. */
function paintPack(ctx: Ctx, def: PieceDef, r: number, open: number): void {
  const full = 1 - 0.45 * open;
  const bird = def.shape.kind === 'ball' && ['hen', 'chick'].includes(def.skin ?? 'hen');
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.strap;
  if (def.shape.kind === 'box') {
    const { w, h } = def.shape;
    const s = Math.min(w, h);
    ctx.lineWidth = Math.min(0.09, 0.12 * s);
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 0.04, 0);
    ctx.lineTo(w / 2 - 0.04, 0);
    ctx.moveTo(0, -h / 2 + 0.04);
    ctx.lineTo(0, h / 2 - 0.04);
    ctx.stroke();
    bundle(ctx, [0, 0], Math.min(0.5, 0.44 * s), Math.min(0.4, 0.36 * s) * full, 0);
  } else if (bird) {
    // She faces right, so her back is on the left. One strap goes round her front.
    ctx.lineWidth = 0.09 * r;
    ctx.beginPath();
    ctx.arc(-0.1 * r, 0.1 * r, 0.62 * r, -Math.PI * 0.42, Math.PI * 0.12);
    ctx.stroke();
    bundle(ctx, [-0.46 * r, 0.2 * r], 0.52 * r * full, 0.68 * r, 0.3);
  } else {
    ctx.lineWidth = 0.09 * r;
    ctx.beginPath();
    ctx.moveTo(-0.72 * r, -0.05 * r);
    ctx.lineTo(0.72 * r, -0.05 * r);
    ctx.stroke();
    bundle(ctx, [0, -0.05 * r], 0.7 * r, 0.5 * r * full, 0);
  }
}

/** A red bundle with a flap and a buckle. */
function bundle(ctx: Ctx, [x, y]: Vec, w: number, h: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const round = Math.min(w, h) * 0.32;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, round);
  ctx.fillStyle = C.red;
  ctx.fill();
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = Math.min(0.045, w * 0.12);
  ctx.stroke();
  // The flap.
  ctx.beginPath();
  ctx.moveTo(-w / 2 + round * 0.6, h * 0.12);
  ctx.quadraticCurveTo(0, -h * 0.12, w / 2 - round * 0.6, h * 0.12);
  ctx.strokeStyle = C.redDeep;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -h * 0.02, Math.min(w, h) * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.restore();
}

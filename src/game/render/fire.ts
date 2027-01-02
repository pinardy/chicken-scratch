import type { DrawnShape, Game, Pose } from '../engine';
import { LINE_FLAME, PUFF_TIME, SPOT_BURN, flameOf, outline, type Bit, type Fires, type Kindling, type Puff } from '../fire';
import { dotOf, widthOf } from '../nibs';
import { STROKE_W, DOT_R } from '../stroke';
import type { PieceDef, Vec } from '../types';
import { F, paintTongues, type Ctx, type Tongue } from './flame';
import { piecePath } from './pieces';
import { paintRope } from './rope';
import { COLORS, INK_INSET, P, SH, TAU, inkLook } from './theme';

/** Fire: campfires and coals, burning pieces, and what is left of a line that burns like a fuse. The flames themselves are in flame.ts. */

// ------------------------------------------------------------------- flames

/** Flames in a wind lean with it. Only for show: it is no easier to touch them there. */
function windAt({ yard }: Game, [x, y]: Vec): Vec {
  let blown: Vec = [0, 0];
  for (const w of yard?.winds ?? []) {
    if (w.gust === 0) continue;
    const mid = w.from[w.from.length >> 1];
    const along = (x - mid[0]) * w.dir[0] + (y - mid[1]) * w.dir[1];
    const across = (y - mid[1]) * w.dir[0] - (x - mid[0]) * w.dir[1];
    if (along <= 0 || along >= w.reach || Math.abs(across) > w.width / 2 + 0.1) continue;
    const ray = Math.min(w.free.length - 1, Math.max(0, Math.floor((across / w.width + 0.5) * w.free.length)));
    // In the lee of something else there is none.
    if (w.free[ray] < along - 0.8) continue;
    const force = 0.28 * (1 - (along / w.reach) ** 2);
    blown = [blown[0] + w.dir[0] * force, blown[1] + w.dir[1] * force * 0.5];
  }
  return blown;
}

/** A wisp of smoke over something that burns. */
function paintWisp(ctx: Ctx, x: number, y: number, seed: number, clock: number): void {
  if (clock === 0) return;
  for (const k of [0, 0.5]) {
    const t = (clock * 0.55 + seed * 0.37 + k) % 1;
    ctx.beginPath();
    ctx.arc(x + 0.12 * Math.sin(t * 5 + seed), y + t * 0.75, 0.07 + 0.12 * t, 0, TAU);
    ctx.fillStyle = `rgba(${F.smoke}, ${0.3 * (1 - t) * Math.min(1, t * 6)})`;
    ctx.fill();
  }
}

// ----------------------------------------------------------- fires for good

const isFire = (k: Kindling) => k.forever && !k.def.firefly && k.body.isActive();

/** Campfires and coals, behind everything that may come to lie on them. */
export function paintFires(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  if (!game.fires) return;
  for (const k of game.fires.kindling) {
    if (!isFire(k)) continue;
    const p = game.pose(k, pose);
    ctx.save();
    ctx.translate(p.x + SH[0], p.y + SH[1]);
    ctx.rotate(p.a);
    piecePath(ctx, k.def);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
  }
  game.fires.kindling.forEach((k, i) => {
    if (!isFire(k)) return;
    const p = game.pose(k, pose);
    const { shape } = k.def;
    const lit = k.litAt !== null;
    if (lit) paintTongues(ctx, tonguesOver(k.def, p, flameOf(k.def), i, windAt(game, [p.x, p.y])), clock);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    if (shape.kind === 'ball') paintCoal(ctx, shape.r, lit);
    else if (shape.kind === 'box') paintLogs(ctx, shape.w, shape.h, Boolean(k.def.fixed), lit);
    ctx.restore();
  });
}

/** Flames standing on a piece, whichever way up it is: as wide as it is, and highest in the middle. */
function tonguesOver(def: PieceDef, pose: Pose, height: number, seed: number, blown: Vec): Tongue[] {
  const { shape } = def;
  const c = Math.abs(Math.cos(pose.a));
  const s = Math.abs(Math.sin(pose.a));
  const [w, h] = 'r' in shape ? [shape.r * 1.8, shape.r * 2] : 'h' in shape ? [shape.w * c + shape.h * s, shape.w * s + shape.h * c] : [0.8, 0.5];
  const n = 'r' in shape ? 3 : Math.max(1, Math.min(9, Math.round(w / 0.34)));
  const wide = w / n;
  // Rooted well inside, so that they look like they come out of it. Upright things burn from the middle.
  const foot = pose.y + Math.max(-h / 2 + 0.1, h / 2 - 0.3);
  const top = pose.y + h / 2 + height;
  return Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? (2 * i) / (n - 1) - 1 : 0;
    const share = (1 - 0.35 * u * u) * (i % 2 ? 0.82 : 1);
    // Tilted things carry their flames up along the slope.
    const slope = 'w' in shape && c > 0.3 ? Math.tan(pose.a) * ((i + 0.5) * wide - w / 2) : 0;
    const y = s > 0.1 && c > 0.3 ? pose.y + slope : foot;
    const high = s > 0.1 && c > 0.3 ? ('h' in shape ? shape.h / 2 / c : 0) + height : top - foot;
    return { x: pose.x - w / 2 + (i + 0.5) * wide, y, w: wide * 1.5, h: high * share, seed: seed * 5 + i, blown };
  });
}

/** Logs in a ring of stones, or roped together if it can move. Without a flame they are ash. */
function paintLogs(ctx: Ctx, w: number, h: number, fixed: boolean, lit: boolean): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.fillStyle = lit ? F.ember : F.ash;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const thick = h / 2;
  const log = (x0: number, x1: number, y: number, end: 1 | -1) => {
    ctx.beginPath();
    ctx.roundRect(x0, y - thick / 2 + 0.015, x1 - x0, thick - 0.03, thick * 0.3);
    ctx.fillStyle = lit ? F.log : F.ash;
    ctx.fill();
    ctx.strokeStyle = F.charEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    // Charred towards the middle of the fire, with the sawn end to the outside.
    ctx.fillStyle = F.char;
    ctx.fillRect(x0 + (x1 - x0) * 0.3, y + thick * 0.12, (x1 - x0) * 0.45, thick * 0.22);
    ctx.beginPath();
    ctx.ellipse(end > 0 ? x1 - thick * 0.24 : x0 + thick * 0.24, y, thick * 0.2, thick * 0.36, 0, 0, TAU);
    ctx.fillStyle = lit ? F.logEnd : F.ashLight;
    ctx.fill();
    ctx.lineWidth = 0.02;
    ctx.stroke();
  };
  log(-w * 0.4, w * 0.06, thick / 2, -1);
  log(-w * 0.02, w * 0.4, thick / 2, 1);
  log(-w * 0.44, w * 0.44, -thick / 2, 1);
  if (fixed) {
    const n = Math.max(3, Math.round(w / 0.26));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      ctx.beginPath();
      ctx.ellipse(x, -h / 2 + h * 0.12, (w / n) * 0.54, h * (0.24 + 0.05 * (i % 2)), 0, 0, TAU);
      ctx.fillStyle = F.stone;
      ctx.fill();
      ctx.strokeStyle = F.stoneDark;
      ctx.lineWidth = 0.035;
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = P.twine;
    for (const x of [-w * 0.26, w * 0.26]) ctx.fillRect(x - 0.04, -h / 2, 0.08, h);
  }
  ctx.restore();
  ctx.strokeStyle = F.charEdge;
  ctx.lineWidth = 0.03;
  ctx.strokeRect(-w / 2 + 0.015, -h / 2 + 0.015, w - 0.03, h - 0.03);
}

/** A lump of coal, with the glow showing through its cracks. */
function paintCoal(ctx: Ctx, r: number, lit: boolean): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = lit ? F.char : F.ash;
  ctx.fill();
  ctx.clip();
  ctx.beginPath();
  for (const [a, b, c] of [[0.2, 1.5, 2.6], [2.3, 3.4, 4.6], [4.3, 5.4, 6.6]]) {
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(b) * r * 0.42, Math.sin(b) * r * 0.42);
    ctx.lineTo(Math.cos(c) * r * 0.5, Math.sin(c) * r * 0.5);
  }
  ctx.strokeStyle = lit ? F.outer : F.char;
  ctx.lineWidth = r * 0.3;
  ctx.stroke();
  ctx.strokeStyle = lit ? F.mid : F.ashLight;
  ctx.lineWidth = r * 0.14;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.02, 0, TAU);
  ctx.strokeStyle = F.charEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

// ----------------------------------------------------------- burning pieces

/** What is alight, in front of everything it is lighting: char and flames on pieces, then flames along lines, then smoke. */
export function paintFlames(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { fires } = game;
  if (!fires) return;
  fires.kindling.forEach((k, i) => {
    if (k.forever || k.burnt || !k.body.isActive()) return;
    const gone = 1 - k.left / k.def.burns!;
    const p = game.pose(k, pose);
    if (gone > 0 || k.litAt !== null) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      piecePath(ctx, k.def);
      ctx.fillStyle = F.char;
      ctx.globalAlpha = 0.2 + 0.6 * gone;
      ctx.fill();
      ctx.restore();
    }
    if (k.litAt === null) {
      if (k.warm > 0) paintWisp(ctx, p.x, p.y + 0.2, i, clock || 0.4);
      return;
    }
    // They rise when it catches and sink as it burns down.
    const strength = Math.min(1, 0.45 + (fires.time - k.litAt) * 2.5) * Math.min(1, 0.55 + k.left);
    paintTongues(ctx, tonguesOver(k.def, p, flameOf(k.def) * strength, i, windAt(game, [p.x, p.y])), clock);
    paintWisp(ctx, p.x, p.y + 0.7, i, clock);
  });

  for (const f of fires.fuses) {
    const tongues: Tongue[] = [];
    f.bits.forEach((b, i) => {
      if (b.litAt === null) return;
      const [x, y] = placeOf(game, f, b, pose);
      const age = (fires.time - b.litAt) / SPOT_BURN;
      const h = (LINE_FLAME + 0.2) * Math.min(1, 0.4 + age * 4) * Math.min(1, 0.4 + (1 - age) * 2) * (i % 2 ? 0.8 : 1);
      tongues.push({ x, y, w: 0.3, h, seed: i, blown: windAt(game, [x, y]) });
    });
    if (tongues.length === 0) continue;
    // Far ones first, so that the feet of a steep line's flames don't cover the tips below.
    paintTongues(ctx, tongues.sort((a, b) => b.y - a.y), clock);
    paintWisp(ctx, tongues[0].x, tongues[0].y + 0.4, tongues[0].seed, clock);
  }
  paintPuffs(ctx, fires, clock === 0);
}

/** The middle of a bit of line on the board, this frame. */
function placeOf(game: Game, f: Fires['fuses'][number], b: Bit, pose: Pose): Vec {
  const item = f.parts.find((p) => p.bits.includes(b)) ?? f.ropes.flatMap((r) => r.links).find((l) => l.body === b.body) ?? f.shape;
  const p = game.pose(item, pose);
  const [q, r] = [b.points[0], b.points[b.points.length - 1]];
  const [x, y] = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
  const c = Math.cos(p.a);
  const s = Math.sin(p.a);
  return [p.x + x * c - y * s, p.y + x * s + y * c];
}

// ------------------------------------------------------------ burning lines

/** A drawn shape that is or was alight, which its sprite no longer looks like. False if this one never was. */
export function paintFuse(ctx: Ctx, game: Game, shape: DrawnShape, pose: Pose, shadow?: Vec): boolean {
  const f = game.fires?.fuseOf(shape);
  if (!f) return false;
  for (const rope of f.ropes) {
    paintRope(ctx, game, rope, pose, shadow);
    if (shadow) continue;
    for (const l of rope.links) {
      const b = f.bits.find((x) => x.body === l.body);
      if (!b?.charred) continue;
      const p = game.pose(l, pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      paintChar(ctx, [b], game.fires!.time);
      ctx.restore();
    }
  }
  for (const part of f.parts) {
    const p = game.pose(part, pose);
    ctx.save();
    if (shadow) ctx.translate(...shadow);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    const pts = outline(part.bits);
    // As wide as the pen it was drawn with.
    const [wide, dot] = [widthOf(shape), (dotOf(shape) * STROKE_W) / widthOf(shape)];
    if (shadow) strokeLine(ctx, pts, COLORS.shadow, wide, dot);
    else {
      const { edge, fill } = inkLook(shape.ink);
      strokeLine(ctx, pts, edge, wide, dot);
      strokeLine(ctx, pts, fill, wide - INK_INSET, dot);
      paintChar(ctx, part.bits.filter((b) => b.charred), game.fires!.time, wide);
    }
    ctx.restore();
  }
  return true;
}

/** Black where it has been burning, with embers along the middle where it still is. */
function paintChar(ctx: Ctx, bits: Bit[], time: number, wide = STROKE_W): void {
  for (const b of bits) strokeLine(ctx, b.points, F.char, wide, b.length / 2);
  for (const b of bits) {
    if (b.litAt !== null) strokeLine(ctx, b.points, F.ember, wide * 0.5 * (1 - (0.7 * (time - b.litAt)) / SPOT_BURN), b.length / 2);
  }
}

function strokeLine(ctx: Ctx, pts: Vec[], color: string, width: number, dot = DOT_R): void {
  ctx.beginPath();
  if (pts.length === 1) {
    ctx.arc(pts[0][0], pts[0][1], (dot * width) / STROKE_W, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// -------------------------------------------------------------------- smoke

/** Puffs of smoke and steam, and the bird who came too close: a cloud, a smudge of soot and wide eyes, no worse. */
function paintPuffs(ctx: Ctx, fires: Fires, still: boolean): void {
  for (const p of fires.puffs) paintPuff(ctx, p, (fires.time - p.time) / PUFF_TIME, still);
}

function paintPuff(ctx: Ctx, { at: [x, y], kind, size, time }: Puff, age: number, still: boolean): void {
  if (age < 0 || age >= 1) return;
  const t = still ? 0.35 : age;
  if (kind === 'pop') {
    // Scraps of rubber, and lines out from the bang.
    ctx.globalAlpha = 1 - age;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + time;
      const from = size * (0.25 + t * 0.7);
      ctx.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
      ctx.lineTo(x + Math.cos(a) * (from + 0.2), y + Math.sin(a) * (from + 0.2));
    }
    const { edge, fill } = inkLook('balloon');
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.12;
    ctx.stroke();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const rgb = kind === 'steam' ? F.steam : F.smoke;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + time * 3;
    const out = size * (0.2 + 0.35 * t);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * out, y + Math.sin(a) * out * 0.7 + t * 0.9, size * (0.2 + 0.2 * t) * (1 - 0.1 * (i % 3)), 0, TAU);
    ctx.fillStyle = `rgba(${rgb}, ${(kind === 'steam' ? 0.75 : 0.5) * (1 - age)})`;
    ctx.fill();
  }
}

/** Over the bird herself: soot on her front and a curl of smoke from her tail. */
export function paintSinged(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const hot = game.fires?.scorched;
  if (!hot || hot.def.shape.kind !== 'ball') return;
  const { r } = hot.def.shape;
  const p = game.pose(game.pieces.find((q) => q.body === hot.body)!, pose);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a);
  ctx.fillStyle = 'rgba(51, 35, 28, 0.55)';
  for (const [x, y, s] of [[-0.5, -0.35, 0.3], [-0.15, -0.6, 0.24], [0.35, -0.5, 0.16], [-0.62, 0.1, 0.16]]) {
    ctx.beginPath();
    ctx.ellipse(x * r, y * r, s * r, s * r * 0.75, 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  paintPuff(ctx, { at: [p.x, p.y + r * 0.6], kind: 'smoke', size: 0.9, time: hot.at }, Math.min(0.55, (game.fires!.time - hot.at) / PUFF_TIME), clock === 0);
}

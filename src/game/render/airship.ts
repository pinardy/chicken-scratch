import type { Game, Pose } from '../engine';
import { airshipPlan, isAirship, type Airship, type AirshipPlan } from '../hotair';
import type { PieceDef, Vec } from '../types';
import { F, type Ctx } from './flame';
import { drawPiece } from './pieces';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * Hot-air balloons: a wicker basket, an iron tray for the fire, and a cloth of red and cream gores. All that collides is painted right where it
 * is; the ropes are only for show.
 *
 * How hot it is shows in three ways: the cloth hangs in folds when it is cold and stands full when it is hot, it glows from below, and of the row
 * of patches round its belly as many are filled in as there is heat left.
 */
const C = {
  red: '#c8402f',
  redDeep: '#9c2f22',
  edge: '#4a1c14',
  band: '#2f6f8f',
  bandEdge: '#1d4a61',
  iron: '#5d646b',
  ironLight: '#8d959c',
  ironEdge: '#2a2f33',
  fold: 'rgba(43, 26, 18, 0.42)',
  cold: '43, 40, 60',
  glow: '255, 190, 84',
};
const PATCHES = 5;

/** How full the cloth is, 0..1. */
const fullOf = (s: Airship): number => Math.min(1, Math.max(s.heat * 1.6, s.drive, s.held));

export function paintAirships(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  if (!game.airships) return;
  const each = (paint: (s: Airship) => void, by: Vec = [0, 0]) => {
    for (const s of game.airships!.ships) {
      if (!s.body.isActive()) continue;
      const p = game.pose(game.pieces.find((q) => q.body === s.body)!, pose);
      ctx.save();
      ctx.translate(p.x + by[0], p.y + by[1]);
      ctx.rotate(p.a);
      paint(s);
      ctx.restore();
    }
  };
  each((s) => {
    airshipPath(ctx, s.plan, hungCloth(s));
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
  }, SH);
  each((s) => {
    const outline = hungCloth(s);
    paintRopes(ctx, s.plan, outline);
    paintCloth(ctx, s, outline, clock);
    paintTray(ctx, s.plan);
    // The far side of the basket, behind whoever is in it.
    const { w, h, t } = s.plan;
    ctx.fillStyle = 'rgba(104, 62, 24, 0.6)';
    ctx.fillRect(-w / 2 + t / 2, -h / 2 + t / 2, w - t, h * 0.62);
    drawPiece(ctx, { ...s.def, skin: 'basket' }, { x: 0, y: 0, a: 0 }, 'body');
  });
}

/** Everything about it that is solid. */
export function airshipPath(ctx: Ctx, { w, h, t, tray, cloth }: AirshipPlan, outline: Vec[] = cloth): void {
  ctx.beginPath();
  trace(ctx, [[-w / 2, h / 2], [-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [w / 2 - t, h / 2], [w / 2 - t, -h / 2 + t], [-w / 2 + t, -h / 2 + t], [-w / 2 + t, h / 2]]);
  trace(ctx, trayOutline(tray));
  smooth(ctx, outline);
}

/** The cloth as it hangs right now: cold, it falls in at the sides. The top is held up by its hoop. */
function hungCloth(s: Airship): Vec[] {
  const { cloth, mouth, top } = s.plan;
  const slack = 1 - fullOf(s);
  return cloth.map(([x, y]): Vec => [x * (1 - 0.2 * slack * Math.sin(Math.PI * Math.min(1, ((y - mouth.y) / (top - mouth.y)) * 1.25)) ** 2), y]);
}

/** For the dark (night.ts). */
export function airshipOutline(ctx: Ctx, def: PieceDef): boolean {
  if (!isAirship(def)) return false;
  airshipPath(ctx, airshipPlan(def));
  return true;
}

const trayOutline = ({ half, bottom, top, lip }: AirshipPlan['tray']): Vec[] => {
  const t = lip * 0.4;
  return [[-half, top + lip], [-half, bottom], [half, bottom], [half, top + lip], [half - t, top + lip], [half - t, top], [-half + t, top], [-half + t, top + lip]];
};

/** Round off a convex outline, all inside it. */
function smooth(ctx: Ctx, pts: Vec[]): void {
  const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length;
  // The mouth is cut straight.
  const [from, to] = [pts[0], pts[n - 1]];
  ctx.moveTo(...to);
  ctx.lineTo(...from);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(...pts[i], ...(i === n - 2 ? to : mid(pts[i], pts[i + 1])));
  ctx.closePath();
}

function paintRopes(ctx: Ctx, { w, h, t, tray, mouth }: AirshipPlan, outline: Vec[]): void {
  // They are sewn to the first seam above the mouth.
  const [, low] = outline;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * (w / 2 - t / 2), h / 2 - 0.05);
    ctx.lineTo(side * (w / 2 - t / 2), tray.bottom);
    ctx.moveTo(side * (tray.half - 0.05), tray.top);
    ctx.lineTo(side * low[0] * 0.95, low[1]);
    ctx.moveTo(side * (tray.half * 0.62), tray.top);
    ctx.lineTo(side * mouth.half * 0.9, mouth.y + 0.04);
  }
  for (const [color, width] of [[P.eye, 0.075], [P.wickerRim, 0.035]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function paintTray(ctx: Ctx, { tray }: AirshipPlan): void {
  ctx.beginPath();
  trace(ctx, trayOutline(tray));
  ctx.fillStyle = C.iron;
  ctx.fill();
  ctx.strokeStyle = C.ironEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  // Rivets, and a dent of soot in the middle of each stretch.
  for (const x of [-0.75, -0.25, 0.25, 0.75]) disc(ctx, x * tray.half, (tray.bottom + tray.top) / 2, 0.028, C.ironLight);
}

function paintCloth(ctx: Ctx, s: Airship, outline: Vec[], clock: number): void {
  const { plan } = s;
  const { half, mouth, top } = plan;
  const full = fullOf(s);
  const tall = top - mouth.y;
  const slack = 1 - full;
  ctx.save();
  ctx.beginPath();
  smooth(ctx, outline);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Gores: they are as wide as they look on something round.
  const across = (k: number, y: number) => k * widthAt(outline, y);
  const rows = 10;
  const gore = (a: number, b: number, fill: string) => {
    ctx.beginPath();
    for (let i = 0; i <= rows; i++) ctx.lineTo(across(a, mouth.y + (tall * i) / rows), mouth.y + (tall * i) / rows);
    for (let i = rows; i >= 0; i--) ctx.lineTo(across(b, mouth.y + (tall * i) / rows), mouth.y + (tall * i) / rows);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  gore(-1.05, -0.62, C.red);
  gore(-0.22, 0.22, C.red);
  gore(0.62, 1.05, C.red);
  if (slack > 0.02) {
    ctx.fillStyle = `rgba(${C.cold}, ${0.24 * slack})`;
    ctx.fillRect(-half, mouth.y, 2 * half, tall);
    // Folds, that run down from the hoop.
    ctx.beginPath();
    for (const [k, bend] of [[-0.8, 0.1], [-0.42, -0.08], [0.05, 0.09], [0.46, -0.1], [0.82, 0.07]]) {
      const y0 = mouth.y + tall * 0.08;
      const y1 = mouth.y + tall * (0.62 + 0.12 * Math.abs(k));
      ctx.moveTo(across(k, y0), y0);
      ctx.quadraticCurveTo(across(k + bend * 2, (y0 + y1) / 2), (y0 + y1) / 2, across(k * 0.9, y1), y1);
    }
    ctx.strokeStyle = C.fold;
    ctx.globalAlpha = slack;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (full > 0.02) {
    const beat = s.fired ? 1 + 0.12 * Math.sin(clock * 9) : 1;
    const g = ctx.createRadialGradient(0, mouth.y, 0, 0, mouth.y, tall * 0.95);
    g.addColorStop(0, `rgba(${C.glow}, ${Math.min(1, 0.85 * full * beat)})`);
    g.addColorStop(1, `rgba(${C.glow}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-half, mouth.y, 2 * half, tall);
  }
  paintBand(ctx, s, (k, y) => across(k, y), tall);
  ctx.restore();
  ctx.beginPath();
  smooth(ctx, outline);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  // The mouth, where the fire goes in.
  ctx.beginPath();
  ctx.moveTo(-mouth.half, mouth.y);
  ctx.lineTo(mouth.half, mouth.y);
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.restore();
}

/** A band round its belly, with a patch for every fifth of its heat, and under it how many metres of line it can carry. */
function paintBand(ctx: Ctx, { heat, def, plan }: Airship, across: (k: number, y: number) => number, tall: number): void {
  const k = tall / 1.9;
  const y = plan.mouth.y + tall * 0.58;
  const h = 0.21 * k;
  ctx.beginPath();
  // Seen from slightly below, so it bends up in the middle.
  const bend = 0.1 * k;
  const at = (x: number, off: number): Vec => [across(x, y), y + off + bend * (1 - x * x)];
  for (let i = -6; i <= 6; i++) ctx.lineTo(...at((i / 6) * 1.05, h));
  for (let i = 6; i >= -6; i--) ctx.lineTo(...at((i / 6) * 1.05, -h));
  ctx.closePath();
  ctx.fillStyle = C.band;
  ctx.fill();
  ctx.strokeStyle = C.bandEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  const lit = Math.ceil(heat * PATCHES - 0.05);
  for (let i = 0; i < PATCHES; i++) {
    const [x, y1] = at(-0.72 + (1.44 * i) / (PATCHES - 1), 0);
    const r = 0.125 * k;
    ctx.beginPath();
    trace(ctx, [[x, y1 - r * 1.15], [x + r, y1], [x, y1 + r * 1.15], [x - r, y1]]);
    if (i < lit) {
      ctx.fillStyle = P.straw;
      ctx.fill();
    }
    ctx.strokeStyle = i < lit ? P.eye : 'rgba(255, 246, 227, 0.75)';
    ctx.lineWidth = 0.035;
    ctx.stroke();
    if (i < lit) disc(ctx, x, y1, r * 0.34, F.outer);
  }
  const size = 0.34 * k;
  ctx.save();
  ctx.translate(0, plan.mouth.y + tall * 0.26);
  ctx.scale(size, -size);
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 0.22;
  ctx.strokeStyle = C.edge;
  const text = `${def.soars!.lift} m`;
  ctx.strokeText(text, 0, 0.05);
  ctx.fillStyle = P.cream;
  ctx.fillText(text, 0, 0.05);
  ctx.restore();
}

/** Half of how wide a cloth is at this height. */
function widthAt(pts: Vec[], y: number): number {
  const n = pts.length / 2;
  for (let i = 1; i < n; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    if (y <= b[1] || i === n - 1) return a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1] || 1)));
  }
  return pts[0][0];
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

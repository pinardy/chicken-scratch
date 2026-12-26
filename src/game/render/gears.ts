import type { Game, Pose } from '../engine';
import { TOOTH, type Hub, type Plan, type Wheel } from '../gears';
import { HALF } from '../stroke';
import type { PieceDef, Vec } from '../types';
import { sign } from './gates';
import { COLORS, INK_LOOKS, P, SH, TAU, inkLook, strokeMark } from './theme';

/**
 * Hubs and the wheels on them. A motor is a yellow disc with an arrow round it, which says which way it turns before anything
 * moves; a hub that turns freely is a steel bearing without one. Both are on the wall, behind whatever is on them. The line of a wheel
 * is painted with all the other lines (live.ts). Here it gets its teeth, which are solid, and thin spokes, which aren't.
 */
const H = {
  motor: '#e8b84a',
  motorDark: '#b98418',
  bearing: '#dfe5ea',
  bearingDark: '#76848f',
  edge: '#3a2418',
  arrow: '#4a1a12',
  bigArrow: '#fffaf0',
  off: '#cdbf9f',
  spoke: 'rgba(58, 36, 24, 0.62)',
  spokeLight: 'rgba(255, 250, 240, 0.8)',
  plan: 'rgba(240, 194, 79, 0.5)',
};

type Ctx = CanvasRenderingContext2D;

const cogs = new WeakMap<Wheel, Path2D>();

/** Behind the birds and the lines. With `axles`, the wheels of tractors, which have their turn later (tractor.ts). */
export function paintGears(ctx: Ctx, game: Game, pose: Pose, axles = false): void {
  const { gears } = game;
  if (!gears) return;
  for (const h of gears.hubs) if (h.body.isActive() && !h.axle && !axles) paintHub(ctx, h, turnOf(h, game));
  for (const pass of ['shadow', 'body'] as const) {
    for (const { on, r, axle } of gears.hubs) {
      const shape = on?.wheel && game.drawn.find((d) => d.body === on.body);
      if (!shape || shape.gone || Boolean(axle) !== axles) continue;
      const p = game.pose(shape, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (on.grown) ctx.scale(on.grown / on.wheel!.r, on.grown / on.wheel!.r);
      if (pass === 'body') paintSpokes(ctx, on.wheel!, r);
      ctx.fillStyle = pass === 'shadow' ? COLORS.shadow : inkLook(shape.ink).edge;
      ctx.fill(cogOf(on.wheel!), 'evenodd');
      ctx.restore();
    }
  }
}

/** On top of the lines: the nut that holds a shape on its hub, and what its hub winds up. */
export function paintNuts(ctx: Ctx, game: Game): void {
  const { gears } = game;
  if (!gears) return;
  for (const h of gears.hubs) {
    if (!h.body.isActive() || h.axle) continue;
    const [x, y] = h.at;
    const turn = turnOf(h, game);
    if (h.on) {
      const r = Math.min(0.17, h.r * 0.62);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.cos(turn + (i / 6) * TAU), y + r * Math.sin(turn + (i / 6) * TAU));
      ctx.closePath();
      ctx.fillStyle = h.speed ? H.motor : H.bearing;
      ctx.fill();
      ctx.strokeStyle = H.edge;
      ctx.lineWidth = 0.045;
      ctx.stroke();
      if (!h.gate) disc(ctx, h.at, r * 0.36, P.eye);
    }
    if (h.gate) sign(ctx, h.gate.sign, h.at, signSize(h), h.spun > 0 || h.gate.open);
    // Before it starts, and again when something holds it up, an arrow round it shows where it wants to go.
    if (h.speed && (game.status === 'ready' || (game.status === 'running' && gears.isStuck(h)))) paintWay(ctx, h);
  }
}

/** Over the line that is being drawn: the hub it would go on, and the wheel it would become. */
export function paintPlan(ctx: Ctx, game: Game): void {
  const { gears, stroke, strokeInk } = game;
  if (!gears || !stroke || strokeInk === 'rope' || strokeInk === 'elastic') return;
  const plans = [stroke, ...(game.reflection ? [game.reflection.line] : [])].map((line) => gears.plan(line));
  for (const plan of plans) if (plan) paintOne(ctx, plan);
}

function paintOne(ctx: Ctx, { hub, r, meshes }: Plan): void {
  ctx.beginPath();
  ctx.arc(...hub.at, hub.r + 0.12, 0, TAU);
  ctx.strokeStyle = H.plan;
  ctx.lineWidth = 0.2;
  ctx.stroke();
  strokeMark(ctx, 0.05, 'ink');
  if (r === null) return;
  ctx.setLineDash([0.16, 0.14]);
  ctx.beginPath();
  ctx.arc(...hub.at, r, 0, TAU);
  strokeMark(ctx, 0.05, 'ink');
  ctx.setLineDash([]);
  // Where its teeth would take hold of another.
  for (const m of meshes) {
    const d = Math.hypot(m.hub.at[0] - hub.at[0], m.hub.at[1] - hub.at[1]);
    const at: Vec = [hub.at[0] + ((m.hub.at[0] - hub.at[0]) * (r + HALF + TOOTH / 2)) / d, hub.at[1] + ((m.hub.at[1] - hub.at[1]) * (r + HALF + TOOTH / 2)) / d];
    disc(ctx, at, 0.2, COLORS.inkEdge);
    disc(ctx, at, 0.14, COLORS.mark);
  }
}

/** How far it has turned by now. */
const turnOf = (h: Hub, { alpha }: Game): number => h.prev + (h.angle - h.prev) * alpha;

const signSize = (h: Hub): number => Math.max(0.15, h.r * 0.56);

/** One that is not on the board yet, for the editor, looks the same. */
export function paintHub(ctx: Ctx, h: Pick<Hub, 'at' | 'r' | 'speed' | 'gate' | 'def' | 'off'>, turn: number): void {
  const { at, r, speed } = h;
  disc(ctx, [at[0] + SH[0] * 0.6, at[1] + SH[1] * 0.6], r, COLORS.shadow);
  disc(ctx, at, r, H.edge);
  if (h.def.wired) disc(ctx, at, r - 0.02, INK_LOOKS.copper.fill);
  const inner = r - (h.def.wired ? 0.07 : 0.045);
  disc(ctx, at, inner, speed ? (h.off ? H.off : H.motor) : H.bearing);
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(turn);
  if (speed) paintArrow(ctx, inner, Math.sign(speed));
  else {
    // The balls it runs on.
    const n = 8;
    for (let i = 0; i < n; i++) disc(ctx, [inner * 0.74 * Math.cos((i / n) * TAU), inner * 0.74 * Math.sin((i / n) * TAU)], inner * 0.17, H.bearingDark);
  }
  if (!h.gate) {
    disc(ctx, [0, 0], inner * 0.4, H.edge);
    disc(ctx, [0, 0], inner * 0.26, speed ? H.motorDark : H.bearing);
    // A slot, so that it can be seen to turn.
    ctx.beginPath();
    ctx.moveTo(-inner * 0.2, 0);
    ctx.lineTo(inner * 0.2, 0);
    ctx.strokeStyle = H.edge;
    ctx.lineWidth = inner * 0.12;
    ctx.stroke();
  }
  ctx.restore();
}

/** For the dark: how large it is, and which way it turns if it does so by itself. */
export function hubPath(ctx: Ctx, { shape, hub }: PieceDef): void {
  const r = shape.kind === 'box' ? shape.w / 2 : 0;
  const way = Math.sign(hub!.turn);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  if (!way) {
    ctx.moveTo(r * 0.3, 0);
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    return;
  }
  const [at, to] = [r * 0.5, way * 4.3];
  ctx.moveTo(at, 0);
  ctx.arc(0, 0, at, 0, to, way < 0);
  const [x, y] = [at * Math.cos(to), at * Math.sin(to)];
  for (const side of [-1, 1]) {
    const back = to + way * (Math.PI / 2) + Math.PI + side * 0.7;
    ctx.moveTo(x, y);
    ctx.lineTo(x + r * 0.35 * Math.cos(back), y + r * 0.35 * Math.sin(back));
  }
}

/** Nearly all the way round, with a head on it. */
function paintArrow(ctx: Ctx, r: number, way: number): void {
  const at = r * 0.72;
  const to = way * 4.3;
  const head = r * 0.42;
  ctx.beginPath();
  ctx.arc(0, 0, at, 0, to, way < 0);
  ctx.strokeStyle = ctx.fillStyle = H.arrow;
  ctx.lineCap = 'butt';
  ctx.lineWidth = r * 0.22;
  ctx.stroke();
  const [c, s] = [Math.cos(to), Math.sin(to)];
  const tip: Vec = [-s * way * head * 1.25, c * way * head * 1.25];
  ctx.beginPath();
  ctx.moveTo((at - head * 0.72) * c, (at - head * 0.72) * s);
  ctx.lineTo((at + head * 0.68) * c, (at + head * 0.68) * s);
  ctx.lineTo(at * 0.94 * c + tip[0], at * 0.94 * s + tip[1]);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'round';
}

/** Two arrows chasing each other round the hub. The longer they are, the faster it turns. */
export function paintWay(ctx: Ctx, { at: [x, y], r, speed }: Pick<Hub, 'at' | 'r' | 'speed'>): void {
  const way = Math.sign(speed);
  const at = r + 0.26;
  const sweep = Math.min(2.2, Math.max(0.7, Math.abs(speed) * 0.9));
  const head = 0.17;
  for (const [width, color] of [[0.17, H.arrow], [0.08, H.bigArrow]] as const) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const from of [0.4, 0.4 + Math.PI]) {
      const to = from + way * sweep;
      ctx.moveTo(x + at * Math.cos(from), y + at * Math.sin(from));
      ctx.arc(x, y, at, from, to, way < 0);
      const [tx, ty] = [x + at * Math.cos(to), y + at * Math.sin(to)];
      for (const side of [-1, 1]) {
        const back = to + way * (Math.PI / 2) + Math.PI + side * 0.65;
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + head * Math.cos(back), ty + head * Math.sin(back));
      }
    }
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** The rim with its teeth, as a ring. */
function cogOf(wheel: Wheel): Path2D {
  const known = cogs.get(wheel);
  if (known) return known;
  const { r, teeth, phase } = wheel;
  const path = new Path2D();
  const [root, tip] = [r + HALF - 0.01, r + HALF + TOOTH];
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    for (const [at, far] of [[-0.3, root], [-0.17, tip], [0.17, tip], [0.3, root]]) {
      const a = phase + (i + at) * step;
      path.lineTo(far * Math.cos(a), far * Math.sin(a));
    }
  }
  path.closePath();
  path.moveTo(r, 0);
  path.arc(0, 0, r, 0, TAU);
  cogs.set(wheel, path);
  return path;
}

function paintSpokes(ctx: Ctx, { r }: Wheel, hub: number): void {
  const n = r < 0.9 ? 4 : r < 1.6 ? 5 : 6;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const [c, s] = [Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)];
    ctx.moveTo(hub * c, hub * s);
    ctx.lineTo(r * c, r * s);
  }
  ctx.strokeStyle = H.spoke;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  ctx.strokeStyle = H.spokeLight;
  ctx.lineWidth = 0.03;
  ctx.stroke();
}

function disc(ctx: Ctx, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

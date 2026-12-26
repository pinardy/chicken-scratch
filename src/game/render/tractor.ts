import type { Game, Pose } from '../engine';
import type { Hub } from '../gears';
import { PUTT, tractorPlan, type Tractor, type TractorPlan } from '../tractor';
import type { PieceDef, Vec } from '../types';
import { paintGears, paintHub, paintWay } from './gears';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/**
 * The tractor, cut from green paper: a low bed with the engine at the end it drives towards, and a board at the other. The arrows
 * along its side point the way it goes, and there are more of them the faster its engine turns. Its axles are the yellow motors that
 * are on walls elsewhere, and want a wheel as those do: until they have one, arrows go round them. A trailer is of plain wood, with
 * steel bearings. Wheels are in front of it and of whoever rides on it, so they are painted after the birds.
 */
const T = {
  body: '#3f74b3',
  bodyDark: '#2d5687',
  edge: '#1b2f4d',
  trim: P.cream,
  lamp: P.straw,
  pipe: '#3a2418',
  wood: P.wood,
  woodDark: '#b57f45',
  woodEdge: P.woodEdge,
  steel: '#dfe5ea',
  motor: '#e8b84a',
  puff: 'rgba(255, 250, 240, 0.85)',
  smoke: 'rgba(58, 36, 24, 0.5)',
};

type Ctx = CanvasRenderingContext2D;

/** Everything solid, as one path. */
export function tractorPath(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind === 'tractor') trace(ctx, tractorPlan(def.shape, def.drives).outline);
}

/** Do something in the frame of every one of them. */
function each(ctx: Ctx, game: Game, pose: Pose, paint: (t: Tractor) => void, off: Vec = [0, 0]): void {
  for (const t of game.tractors?.tractors ?? []) {
    if (!t.body.isActive()) continue;
    const p = game.pose(game.pieces.find((q) => q.body === t.body)!, pose);
    ctx.save();
    ctx.translate(p.x + off[0], p.y + off[1]);
    ctx.rotate(p.a);
    paint(t);
    ctx.restore();
  }
}

/** How far the axle has turned by now, as seen from the tractor. */
const turnOf = (h: Hub, { alpha }: Game): number => h.prev + (h.angle - h.prev) * alpha;

/** Behind the birds: the tractor itself. */
export function paintTractors(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.tractors) return;
  each(ctx, game, pose, ({ def }) => {
    ctx.beginPath();
    tractorPath(ctx, def);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
  }, SH);
  each(ctx, game, pose, ({ def, plan, axles }) => {
    paintChassis(ctx, plan, def.drives ?? 0);
    axles.forEach((h, i) => paintHub(ctx, { at: plan.axles[i], r: plan.axle, speed: h.speed, gate: null, def }, turnOf(h, game)));
  });
}

/** In front of the birds and behind the lines: the teeth and spokes of its wheels. */
export function paintTractorWheels(ctx: Ctx, game: Game, pose: Pose): void {
  if (game.tractors) paintGears(ctx, game, pose, true);
}

/** On top of the lines: the nuts that hold the wheels on, which way an axle wants to go, and what comes out of the engine. */
export function paintTractorFronts(ctx: Ctx, game: Game, pose: Pose, still: boolean): void {
  const { tractors, gears } = game;
  if (!tractors || !gears) return;
  each(ctx, game, pose, (t) => {
    const { plan, axles } = t;
    axles.forEach((h, i) => {
      const at = plan.axles[i];
      if (h.on) paintNut(ctx, at, Math.min(0.17, plan.axle * 0.8), turnOf(h, game), h.speed !== 0);
      // Held back before things move, a wheel is no larger than a nut. This is what it will be.
      if (h.on?.wheel && h.on.grown !== undefined && game.status === 'ready') {
        ctx.setLineDash([0.16, 0.14]);
        ctx.beginPath();
        ctx.arc(at[0], at[1], h.on.wheel.r, 0, TAU);
        strokeMark(ctx, 0.05, 'ink');
        ctx.setLineDash([]);
      }
      // A bare axle asks for a wheel, and one that is held up says where it wants to go.
      const asks = game.status === 'ready' || game.status === 'running';
      if (h.speed && asks && (!h.on || game.status === 'ready' || gears.isStuck(h))) paintWay(ctx, { at, r: plan.axle, speed: h.speed });
      else if (!h.speed && !h.on && asks) {
        ctx.setLineDash([0.12, 0.16]);
        ctx.beginPath();
        ctx.arc(at[0], at[1], plan.axle + 0.26, 0, TAU);
        strokeMark(ctx, 0.05, 'ink');
        ctx.setLineDash([]);
      }
    });
    if (!still && game.status === 'running' && tractors.isDriving(t)) paintPuff(ctx, t);
    else if (game.status === 'running' && t.cut) paintSmoke(ctx, t);
  });
}

function paintChassis(ctx: Ctx, { parts, outline, front, room, floor, deck, h, pipe }: TractorPlan, drives: number): void {
  const [bed] = parts;
  const wood = front === 0;
  const [x0, x1, y0] = [bed[0][0], bed[1][0], bed[0][1]];
  const w = x1 - x0;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  trace(ctx, outline);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = wood ? T.wood : T.body;
  ctx.fill();
  // The side of the bed is a shade darker than what stands on it, with a pale sill on top.
  ctx.fillStyle = wood ? T.woodDark : T.bodyDark;
  ctx.fillRect(x0, y0, w, floor - y0);
  ctx.fillStyle = T.trim;
  ctx.fillRect(x0, floor - 0.05, w, 0.05);
  if (front) {
    // The engine: a grille on its nose and a lamp over that.
    const nose = front * (w / 2);
    ctx.beginPath();
    for (let i = 1; i <= 3; i++) {
      ctx.moveTo(nose - front * 0.02 * w, floor + ((deck - floor) * i) / 4.6);
      ctx.lineTo(nose - front * 0.1 * w, floor + ((deck - floor) * i) / 4.6);
    }
    ctx.strokeStyle = T.trim;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(nose - front * 0.17 * w, floor + (deck - floor) * 0.56, Math.min(0.085, (deck - floor) * 0.24), 0, TAU);
    ctx.fillStyle = T.lamp;
    ctx.fill();
    ctx.strokeStyle = T.edge;
    ctx.lineWidth = 0.025;
    ctx.stroke();
    if (pipe) {
      ctx.fillStyle = T.pipe;
      ctx.fillRect(pipe[0] - 0.03 * w, deck, 0.06 * w, h / 2 - deck);
    }
    // Arrows along its side: which way, and the more of them the faster.
    const n = Math.abs(drives) < 90 ? 1 : Math.abs(drives) < 180 ? 2 : 3;
    const [mid, high] = [(y0 + floor - 0.05) / 2, Math.min(0.1, (floor - y0) * 0.28)];
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = front * (i - (n - 1) / 2) * high * 1.6;
      ctx.moveTo(x - front * high * 0.5, mid + high);
      ctx.lineTo(x + front * high * 0.5, mid);
      ctx.lineTo(x - front * high * 0.5, mid - high);
    }
    ctx.strokeStyle = T.trim;
    ctx.lineWidth = 0.05;
    ctx.stroke();
  } else {
    // Boards, with a gap between one and the next.
    ctx.beginPath();
    for (const x of room) {
      ctx.moveTo(x - Math.sign(x) * 0.02, (floor + deck) / 2);
      ctx.lineTo(x + Math.sign(x) * w, (floor + deck) / 2);
    }
    ctx.strokeStyle = T.woodDark;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  // Its edge is all inside it, as with everything that is cut from paper.
  ctx.beginPath();
  trace(ctx, outline);
  ctx.strokeStyle = wood ? T.woodEdge : T.edge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.restore();
}

function paintNut(ctx: Ctx, [x, y]: Vec, r: number, turn: number, driven: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.cos(turn + (i / 6) * TAU), y + r * Math.sin(turn + (i / 6) * TAU));
  ctx.closePath();
  ctx.fillStyle = driven ? T.motor : T.steel;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.36, 0, TAU);
  ctx.fillStyle = P.eye;
  ctx.fill();
}

/** A puff of smoke for every putt of the engine: it rises as far as the tractor has got since. Nothing is kept of it. */
/** The engine has cut out: what is left of its last putts hangs over the pipe, dark, and stays there. */
function paintSmoke(ctx: Ctx, { plan }: Tractor): void {
  if (!plan.pipe) return;
  ctx.fillStyle = T.smoke;
  [[0, 0.1, 0.07], [-0.09, 0.24, 0.09], [0.04, 0.4, 0.11]].forEach(([dx, dy, r]) => {
    ctx.beginPath();
    ctx.arc(plan.pipe![0] + plan.front * dx, plan.pipe![1] + dy, r, 0, TAU);
    ctx.fill();
  });
}

function paintPuff(ctx: Ctx, { body, plan, heard }: Tractor): void {
  const { x, y } = body.getPosition();
  const age = Math.min(1, Math.hypot(x - heard[0], y - heard[1]) / PUTT);
  if (!plan.pipe) return;
  ctx.beginPath();
  ctx.arc(plan.pipe[0] - plan.front * 0.14 * age, plan.pipe[1] + 0.08 + 0.34 * age, 0.06 + 0.08 * age, 0, TAU);
  ctx.globalAlpha = 1 - age;
  ctx.fillStyle = T.puff;
  ctx.fill();
  ctx.globalAlpha = 1;
}

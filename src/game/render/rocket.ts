import type { Game, Pose } from '../engine';
import { BURST_TIME, FUSE_TIME, TRAIL_TIME, type Rocket } from '../rockets';
import type { Vec } from '../types';
import { F, type Ctx } from './flame';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * Firework rockets: a striped paper tube with a pointed cap, fins to stand on, a stick, and a fuse that hangs out at the bottom. All of it is
 * inside the box that collides; only what comes out of the tail isn't.
 */
const R = {
  paper: '#fffaf0',
  stripe: '#c8402f',
  cap: '#2f6f8f',
  capLight: '#5fa3bf',
  edge: '#4a1c14',
  fin: P.straw,
  finEdge: P.strawDeep,
  cord: '#5b4a3c',
  burnt: '#a59a8f',
  burntStripe: '#82766c',
  smoke: '236, 228, 214',
};
/** The colours of the stars in a burst. They come apart by more than colour: every other one is smaller. */
const STARS = [P.straw, '#e0432c', '#fffaf0', '#5fa3bf', '#f4719f'];

/** Where its parts are, in its own frame. */
function plan({ w, h }: Rocket) {
  const top = h / 2;
  const foot = -h / 2;
  const cap = top - Math.min(h * 0.34, w * 0.8);
  return { top, foot, cap, low: foot + h * 0.2, half: w * 0.3 };
}

export function paintRockets(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  if (!game.rockets) return;
  const { rockets, time, trail } = game.rockets;
  for (const p of trail) {
    const age = (time - p.time) / TRAIL_TIME;
    if (age >= 1) continue;
    ctx.beginPath();
    ctx.arc(p.at[0], p.at[1], 0.09 + 0.16 * age, 0, TAU);
    ctx.fillStyle = `rgba(${R.smoke}, ${0.75 * (1 - age)})`;
    ctx.fill();
  }
  const each = (paint: (r: Rocket) => void, by: Vec = [0, 0]) => {
    for (const r of rockets) {
      if (!r.body.isActive()) continue;
      const p = game.pose(r, pose);
      ctx.save();
      ctx.translate(p.x + by[0], p.y + by[1]);
      ctx.rotate(p.a);
      paint(r);
      ctx.restore();
    }
  };
  each((r) => {
    outline(ctx, r);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
  }, SH);
  each((r) => {
    if (r.flying) paintJet(ctx, r, clock);
    paintRocket(ctx, r, clock);
  });
}

/** The stars of the bang, over everything else. */
export function paintBangs(ctx: Ctx, game: Game, calm: boolean): void {
  for (const { burst } of game.rockets?.rockets ?? []) {
    if (!burst) continue;
    const age = (game.rockets!.time - burst.time) / BURST_TIME;
    if (age >= 1) continue;
    const [x, y] = burst.at;
    const n = calm ? 6 : 14;
    const t = calm ? 0.4 : age;
    ctx.save();
    ctx.globalAlpha = Math.min(1, 2.5 * (1 - age));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      const far = (i % 2 ? 1 : 1.6) * (1 - (1 - t) ** 3);
      const size = (i % 2 ? 0.1 : 0.16) * (1 - 0.4 * t);
      starPath(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far - 0.9 * t * t, size, a + t * (i % 2 ? 5 : -4));
      ctx.fillStyle = STARS[i % STARS.length];
      ctx.fill();
      ctx.strokeStyle = R.edge;
      ctx.lineWidth = 0.025;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function starPath(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  ctx.beginPath();
  trace(ctx, Array.from({ length: 10 }, (_, i): Vec => {
    const a = turn + (i / 10) * TAU;
    const d = i % 2 ? r * 0.45 : r;
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  }));
}

function finPath(ctx: Ctx, r: Rocket): void {
  const { foot, low, half } = plan(r);
  for (const s of [-1, 1]) trace(ctx, [[s * half, low + r.h * 0.2], [s * (r.w / 2), foot + r.h * 0.07], [s * (r.w / 2), foot], [s * half * 0.75, low]]);
}

function outline(ctx: Ctx, r: Rocket): void {
  const { top, foot, cap, low, half } = plan(r);
  ctx.beginPath();
  trace(ctx, [[-half, low], [half, low], [half, cap], [0, top], [-half, cap]]);
  trace(ctx, [[-0.035, foot], [0.035, foot], [0.035, low], [-0.035, low]]);
  finPath(ctx, r);
}

function paintRocket(ctx: Ctx, r: Rocket, clock: number): void {
  const { w, h, spent } = r;
  const { top, foot, cap, low, half } = plan(r);
  const line = Math.min(0.04, w * 0.09);
  ctx.lineJoin = 'round';
  // The stick, and the fuse next to it, which gets shorter as it burns.
  ctx.fillStyle = spent ? R.burntStripe : P.wood;
  ctx.fillRect(-w * 0.07, foot, w * 0.14, low - foot + 0.05);
  if (!spent && !r.flying) paintFuse(ctx, r, clock);

  ctx.beginPath();
  finPath(ctx, r);
  ctx.fillStyle = spent ? R.burnt : R.fin;
  ctx.fill();
  ctx.strokeStyle = spent ? F.char : R.finEdge;
  ctx.lineWidth = line;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(-half, low, 2 * half, cap - low);
  ctx.fillStyle = spent ? R.burnt : R.paper;
  ctx.fill();
  ctx.clip();
  const band = h * 0.13;
  ctx.fillStyle = spent ? R.burntStripe : R.stripe;
  for (let y = low - band; y < cap + band; y += band * 2) {
    ctx.beginPath();
    trace(ctx, [[-half, y], [half, y + band], [half, y + 2 * band], [-half, y + band]]);
    ctx.fill();
  }
  if (spent) {
    // Scorched from below, and blown open at the top.
    ctx.fillStyle = F.char;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    trace(ctx, [[-half, low], [half, low], [half, low + h * 0.16], [half * 0.4, low + h * 0.1], [-half * 0.1, low + h * 0.2], [-half * 0.6, low + h * 0.09], [-half, low + h * 0.18]]);
    trace(ctx, [[-half, cap], [half, cap], [half, cap - h * 0.1], [half * 0.3, cap - h * 0.05], [-half * 0.3, cap - h * 0.12], [-half, cap - h * 0.06]]);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.rect(-half, low, 2 * half, cap - low);
  ctx.strokeStyle = spent ? F.char : R.edge;
  ctx.lineWidth = line;
  ctx.stroke();

  ctx.beginPath();
  // The cap overhangs a little. What is left of it afterwards are a few curled strips of paper.
  if (spent) trace(ctx, [[-half, cap], [-half * 1.5, cap + (top - cap) * 0.55], [-half * 0.45, cap + (top - cap) * 0.2], [-half * 0.1, top], [half * 0.4, cap + (top - cap) * 0.2], [half * 1.4, cap + (top - cap) * 0.7], [half, cap]]);
  else trace(ctx, [[-half * 1.35, cap], [half * 1.35, cap], [0, top]]);
  ctx.fillStyle = spent ? F.char : R.cap;
  ctx.fill();
  ctx.strokeStyle = spent ? F.charEdge : R.edge;
  ctx.stroke();
  if (spent) return;
  ctx.beginPath();
  trace(ctx, [[-half * 0.8, cap + (top - cap) * 0.14], [-half * 0.35, cap + (top - cap) * 0.14], [-0.01, cap + (top - cap) * 0.78]]);
  ctx.fillStyle = R.capLight;
  ctx.fill();
}

/** The cord hangs from the tube to the ground. Alight, its end is a spark that climbs. */
function paintFuse(ctx: Ctx, r: Rocket, clock: number): void {
  const { foot, low, half } = plan(r);
  const left = r.fuse === null ? 1 : Math.max(0.12, r.fuse / FUSE_TIME);
  const at = (t: number): Vec => [half * 0.55 + half * 0.35 * Math.sin(t * 4), low + (foot + 0.03 - low) * t];
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) ctx.lineTo(...at((i / 8) * left));
  ctx.strokeStyle = R.cord;
  ctx.lineWidth = Math.min(0.05, r.w * 0.1);
  ctx.stroke();
  if (r.fuse === null) return;
  const [x, y] = at(left);
  const big = 0.17 + 0.05 * Math.sin(clock * 40);
  for (const [k, fill] of [[1, F.outer], [0.7, F.mid], [0.4, F.inner]] as const) {
    ctx.beginPath();
    const turn = clock * 13;
    trace(ctx, Array.from({ length: 14 }, (_, i): Vec => {
      const a = turn + (i / 14) * TAU;
      const d = big * k * (i % 2 ? 0.4 : 1 + 0.35 * Math.sin(i * 5 + clock * 31));
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    }));
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

/** The flame reaches exactly as far as it is hot. On the ground it spreads out instead. */
function paintJet(ctx: Ctx, r: Rocket, clock: number): void {
  const { foot, low } = plan(r);
  const long = Math.max(0.06, r.flame);
  const wide = r.w * (0.42 + 0.5 * Math.max(0, 0.4 - long));
  for (const [k, fill] of [[1, F.outer], [0.68, F.mid], [0.36, F.inner]] as const) {
    const beat = 1 - 0.09 * (1 + Math.sin(clock * 37 + k * 5));
    const tip = foot - long * (0.35 + 0.65 * k) * beat;
    const sway = 0.12 * r.w * Math.sin(clock * 23 + k * 3);
    ctx.beginPath();
    ctx.moveTo(-wide * 0.6 * k, low);
    ctx.bezierCurveTo(-wide * 1.25 * k, foot, -wide * 0.8 * k, (foot + tip) / 2, sway, tip);
    ctx.bezierCurveTo(wide * 0.8 * k, (foot + tip) / 2, wide * 1.25 * k, foot, wide * 0.6 * k, low);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (k === 1) {
      ctx.strokeStyle = F.outerEdge;
      ctx.lineWidth = 0.04;
      ctx.stroke();
    }
  }
}

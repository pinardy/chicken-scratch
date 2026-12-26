import { LIFE, POP_TIME, THIN, hoopAt, type Bubbles, type Wand } from '../bubbles';
import type { Game, Pose } from '../engine';
import { lerp } from '../geometry';
import { BOARD_W, type Vec } from '../types';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Bubble wands: a tub of soap on exactly the box that things collide with, with a dial that shows how long it is to the next bubble, which swells on
 * top of it meanwhile. Where bubbles go when nobody and nothing is in their way is a dotted line on the backdrop. Ahead of the first shape, there is
 * also a ring round whom the first one takes in.
 */
const B = {
  tub: '#4fa79a',
  tubDark: '#35796f',
  band: '#fff6e3',
  edge: '#22463f',
  suds: '#d6eefb',
  dial: '#fffaf0',
  left: '#f0c24f',
  soon: '#e0432c',
  /** The skin of a bubble: a dark edge, so that it can be told from the sky, and three colours that run into each other. */
  rim: '#3f5f8c',
  rimNight: '#cfe6ff',
  sheen: ['#f7a8cf', '#a6ecd6', '#9fc8ff'],
  inside: 'rgba(226, 244, 255, 0.26)',
  insideNight: 'rgba(190, 220, 255, 0.12)',
  glint: '#ffffff',
  plan: '#3f5f8c',
  planHalo: 'rgba(255, 255, 255, 0.85)',
};
type Ctx = CanvasRenderingContext2D;

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

// ------------------------------------------------------------------ the plan

/** A dot for every this many steps. */
const STEP = 24;

/** On the backdrop: the way they go past what is nailed down. */
export function paintBubbleWays(ctx: Ctx, all: Bubbles, height: number, night = false): void {
  for (const w of all.wands) {
    if (!w.def.fixed) continue;
    const { way, bursts } = all.foresee(w, STEP, true);
    const dots = way.filter((p, i) => i > 0 && Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) > 0.1);
    for (const [grow, color] of night ? [[0, 'rgba(207, 230, 255, 0.6)'] as const] : ([[0.04, B.planHalo], [0, B.plan]] as const)) {
      dots.forEach(([x, y]) => disc(ctx, x, y, 0.055 + grow, color));
      // How wide they are, where they burst or get no further.
      const end = bursts ?? way[way.length - 1];
      if (!end || (!bursts && end[1] > height - w.r)) continue;
      ctx.beginPath();
      ctx.arc(end[0], end[1], w.r, 0, TAU);
      ctx.setLineDash([0.12, 0.14]);
      ctx.lineCap = 'butt';
      ctx.lineWidth = 0.05 + 2 * grow * 0.7;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
      if (bursts) burstMark(ctx, end, 0.2, 0.06 + grow, color);
    }
  }
}

function burstMark(ctx: Ctx, [x, y]: Vec, r: number, width: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const [c, s] = [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU)];
    ctx.moveTo(x + 0.45 * r * c, y + 0.45 * r * s);
    ctx.lineTo(x + r * c, y + r * s);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Before anything moves: whom the first bubble will take along, and when it comes. */
export function paintFirstBubbles(ctx: Ctx, game: Game): void {
  const all = game.bubbles;
  for (const w of all?.wands ?? []) {
    // Not on the sheet with the pictures of all pieces.
    if (!w.def.fixed) continue;
    const { takes } = all!.outlook(w);
    if (takes) {
      const c = takes.getWorldCenter();
      for (const [width, color] of [[0.13, B.planHalo], [0.06, B.rim]] as const) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, w.r, 0, TAU);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
    tag(ctx, game, w);
  }
}

function tag(ctx: Ctx, game: Game, w: Wand): void {
  const text = `${[0, 1, 2].map((i) => Number(((w.first + i * w.every) / 60).toFixed(1))).join(' · ')} s`;
  const { shape } = w.def;
  const { x, y } = w.body.getPosition();
  ctx.save();
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  const size = 0.34;
  const wide = ctx.measureText(text).width * size + 0.62;
  // Beside the tub, on the side with more room, and out of the way of its bubbles.
  const half = shape.kind === 'box' ? Math.max(shape.w, shape.h) / 2 : 0.4;
  const side = x > BOARD_W / 2 ? -1 : 1;
  const sideways = Math.abs(w.dir[0]) > 0.5;
  const inside = (at: number, room: number, most: number) => Math.min(most - room, Math.max(room, at));
  ctx.translate(
    inside(sideways ? x : x + side * (half + wide / 2 + 0.12), wide / 2 + 0.05, BOARD_W),
    inside(sideways ? y + half + 0.4 : y, 0.3, game.height),
  );
  ctx.beginPath();
  ctx.roundRect(-wide / 2, -0.24, wide, 0.48, 0.24);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  const at = -wide / 2 + 0.24;
  disc(ctx, at, 0, 0.12, B.rim);
  disc(ctx, at, 0, 0.08, B.suds);
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(size, -size);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.eye;
  ctx.fillText(text, (at + 0.19) / size, 0.05);
  ctx.restore();
}

// ------------------------------------------------------------------- the tub

export function paintWands(ctx: Ctx, game: Game, pose: Pose): void {
  const all = game.bubbles;
  for (const w of all?.wands ?? []) {
    const { shape } = w.def;
    if (shape.kind !== 'box') continue;
    const p = game.pose(game.pieces.find((q) => q.body === w.body)!, pose);
    const { w: wide, h: high } = shape;
    const corner = Math.min(0.12, wide / 4, high / 4);
    const tub = () => {
      ctx.beginPath();
      ctx.roundRect(-wide / 2, -high / 2, wide, high, corner);
    };
    ctx.save();
    ctx.translate(p.x + SH[0], p.y + SH[1]);
    ctx.rotate(p.a);
    tub();
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.save();
    tub();
    ctx.fillStyle = B.tub;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = B.tubDark;
    ctx.fillRect(-wide / 2, -high / 2, 0.13 * wide, high);
    // Suds along the brim: that is the side they come out of.
    const brim = Math.min(0.22, 0.3 * high);
    ctx.fillStyle = B.band;
    ctx.fillRect(-wide / 2, high / 2 - brim - 0.05, wide, brim + 0.05);
    const many = Math.max(3, Math.round(wide / 0.24));
    for (let i = 0; i <= many; i++) disc(ctx, (i / many - 0.5) * wide, high / 2 - 0.02 - 0.03 * (i % 2), 0.62 * brim, i % 2 ? B.suds : B.glint);
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = B.edge;
    tub();
    ctx.stroke();
    ctx.restore();
    ctx.translate(0, -0.5 * brim);
    ctx.rotate(-p.a);
    dial(ctx, all!, w, Math.max(0.12, Math.min(0.3, 0.34 * Math.min(wide, high - brim))));
    ctx.restore();
  }
}

/** One round is the time from one bubble to the next, and what is filled is how much of it is left. */
function dial(ctx: Ctx, all: Bubbles, w: Wand, r: number): void {
  const soon = all.swell(w) > 0;
  const share = Math.min(1, all.wait(w) / w.every);
  disc(ctx, 0, 0, r, B.edge);
  disc(ctx, 0, 0, r - 0.03, B.dial);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r - 0.03, Math.PI / 2 + TAU * share, Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = soon ? B.soon : B.left;
  ctx.fill();
  disc(ctx, 0, 0, 0.17 * r, B.edge);
}

// --------------------------------------------------------------- the bubbles

/** `still` is for people who prefer less motion. */
export function paintBubbles(ctx: Ctx, game: Game, still: boolean): void {
  const all = game.bubbles;
  if (!all) return;
  const night = Boolean(game.level.dark);
  for (const w of all.wands) {
    // On the sheet with all the pieces there is always one on it.
    const s = w.def.fixed ? all.swell(w) : 1;
    if (!s) continue;
    const top = w.body.getWorldPoint({ x: 0, y: hoopAt(w.def) });
    skin(ctx, [top.x + w.dir[0] * w.r * s, top.y + w.dir[1] * w.r * s], w.r * s, 1, 0, night);
  }
  for (const b of all.bubbles) {
    const wobble = still ? 0 : 0.035 * Math.sin(b.age * 0.13) + 0.12 * Math.exp(-b.age / 14) * Math.sin(b.age * 0.6);
    // It gets thin before it bursts.
    const left = LIFE - b.age;
    const thin = left > THIN ? 1 : still || left % 20 > 8 ? 0.75 : 0.4;
    skin(ctx, lerp(b.prev, b.at, game.alpha), b.r, thin, wobble, night);
  }
  for (const p of all.pops) {
    const t = (all.time - p.time) / POP_TIME;
    if (t < 0 || t > 1) continue;
    const out = still ? 0.5 : t;
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.3) / 9) * TAU;
      const far = p.r * (0.85 + 0.55 * out);
      const [x, y] = [p.at[0] + far * Math.cos(a), p.at[1] + far * Math.sin(a) - 0.35 * out * out];
      const size = 0.05 + 0.035 * (i % 3);
      disc(ctx, x, y, size + 0.03, night ? B.rimNight : B.rim);
      disc(ctx, x, y, size, i % 2 ? B.suds : B.sheen[i % 3]);
    }
    ctx.globalAlpha = 1;
  }
}

function skin(ctx: Ctx, [x, y]: Vec, r: number, thick: number, wobble: number, night: boolean): void {
  if (r < 0.04) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + wobble, 1 - wobble);
  disc(ctx, 0, 0, r, night ? B.insideNight : B.inside);
  const width = Math.min(0.075, 0.16 * r);
  ctx.globalAlpha = thick;
  ctx.lineCap = 'butt';
  // The dark edge is the true size.
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.02, 0, TAU);
  ctx.strokeStyle = night ? B.rimNight : B.rim;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  B.sheen.forEach((color, i) => {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0, r - 0.04 - width / 2), 0.4 + (i / 3) * TAU, 0.42 + ((i + 1) / 3) * TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  });
  ctx.lineCap = 'round';
  ctx.strokeStyle = B.glint;
  ctx.lineWidth = 0.11 * r;
  ctx.beginPath();
  ctx.arc(0, 0, 0.72 * r, 0.6 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  disc(ctx, 0.5 * r, -0.5 * r, 0.06 * r, B.glint);
  ctx.restore();
}

import { UNFOLDS, type Bud, type Ray } from '../beams';
import type { Game, Pose } from '../engine';
import type { PieceDef, Vec } from '../types';
import { P, TAU } from './theme';

/**
 * Spotlights, their beams and the sunflowers. A beam is light, not movement: it is painted as it is, without a flicker, so a
 * board on which nothing moves needs no new picture for it.
 */
const B = {
  tin: '#55707e',
  tinDark: '#2c3f49',
  tinLight: '#8fa9b5',
  lens: '#fff3c4',
  glow: 'rgba(255, 214, 80, 0.3)',
  edge: 'rgba(236, 164, 28, 0.62)',
  core: '#fffbe2',
  nightGlow: 'rgba(255, 222, 120, 0.34)',
  stem: '#4f9a3a',
  stemDark: '#2c5f24',
  sepal: '#6fb44c',
  petal: '#f7c531',
  petalDeep: '#d9900f',
  seeds: '#6b3f1d',
  seedsDark: '#40230e',
};

/** How wide a beam is painted (m): its glow, its rim and its bright middle. */
const WIDE = [0.42, 0.21, 0.11];
/** A beam that runs out of metres fades over the last of them (m). */
const FADES = 1.1;

// ------------------------------------------------------------------ spotlight

/** A tin spotlight, its glass at the top, where the beam comes out. Called with its outline as the path. Returns the colour of its edge. */
export function paintSpotlight(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = B.tin;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'box') return B.tinDark;
  const { w, h } = def.shape;
  // A bright side, and a band round the middle with two rivets.
  ctx.fillStyle = B.tinLight;
  ctx.fillRect(-w / 2, -h / 2, w * 0.16, h);
  ctx.fillStyle = B.tinDark;
  ctx.fillRect(-w / 2, -h * 0.14, w, h * 0.1);
  ctx.fillStyle = P.nail;
  for (const x of [-w * 0.26, w * 0.26]) {
    ctx.beginPath();
    ctx.arc(x, -h * 0.09, Math.min(w, h) * 0.035, 0, TAU);
    ctx.fill();
  }
  // The glass, with the lamp behind it.
  ctx.fillStyle = B.tinDark;
  ctx.fillRect(-w / 2, h * 0.16, w, h * 0.34);
  ctx.beginPath();
  ctx.ellipse(0, h / 2, w * 0.4, h * 0.3, 0, 0, TAU);
  ctx.fillStyle = B.lens;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, h / 2, w * 0.2, h * 0.14, 0, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // And where it stands on: a bracket at the back.
  ctx.fillStyle = B.tinDark;
  ctx.fillRect(-w * 0.2, -h / 2, w * 0.4, h * 0.12);
  return B.tinDark;
}

// ----------------------------------------------------------------------- beams

function path(ctx: CanvasRenderingContext2D, points: Vec[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** A little four-pointed glint. */
function glint(ctx: CanvasRenderingContext2D, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const [a, k] = [(i * TAU) / 8, i % 2 ? 0.34 : 1];
    ctx.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintRay(ctx: CanvasRenderingContext2D, { points, on }: Ray, night: boolean): void {
  const n = points.length;
  if (n < 2) return;
  const colours = [night ? B.nightGlow : B.glow, B.edge, B.core];
  // One that has run out of metres fades away, so that it can be told from one that something stops.
  const [a, z] = [points[n - 2], points[n - 1]];
  const last = Math.hypot(z[0] - a[0], z[1] - a[1]);
  const fade = on ? 0 : Math.min(FADES, last);
  const from: Vec = fade ? [z[0] + ((a[0] - z[0]) * fade) / last, z[1] + ((a[1] - z[1]) * fade) / last] : z;
  ctx.lineJoin = 'round';
  WIDE.forEach((width, i) => {
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    path(ctx, [...points.slice(0, n - 1), from]);
    ctx.strokeStyle = colours[i];
    ctx.stroke();
    if (!fade) return;
    const tail = ctx.createLinearGradient(from[0], from[1], z[0], z[1]);
    tail.addColorStop(0, colours[i]);
    tail.addColorStop(1, 'rgba(255, 236, 150, 0)');
    path(ctx, [from, z]);
    ctx.strokeStyle = tail;
    ctx.stroke();
  });
  ctx.lineCap = 'round';
  // A glint at every mirror, and a splash of light where it lands.
  for (let i = 1; i < n - 1; i++) glint(ctx, points[i], 0.2, B.core);
  if (on) {
    const g = ctx.createRadialGradient(z[0], z[1], 0, z[0], z[1], 0.42);
    g.addColorStop(0, 'rgba(255, 250, 215, 0.95)');
    g.addColorStop(0.4, 'rgba(255, 226, 120, 0.55)');
    g.addColorStop(1, 'rgba(255, 226, 120, 0)');
    ctx.beginPath();
    ctx.arc(z[0], z[1], 0.42, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
  }
  // The lamp itself.
  const [x, y] = points[0];
  const g = ctx.createRadialGradient(x, y, 0, x, y, 0.5);
  g.addColorStop(0, 'rgba(255, 252, 230, 0.9)');
  g.addColorStop(1, 'rgba(255, 236, 150, 0)');
  ctx.beginPath();
  ctx.arc(x, y, 0.5, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
}

/** Where a beam would go from where it leaves the way it goes now, in dashes. */
function paintPlan(ctx: CanvasRenderingContext2D, now: Ray, then: Ray): void {
  const same = ([ax, ay]: Vec, [bx, by]: Vec) => Math.abs(ax - bx) + Math.abs(ay - by) < 1e-6;
  let i = 0;
  while (i < now.points.length && i < then.points.length && same(now.points[i], then.points[i])) i++;
  if (i >= then.points.length || i === 0) return;
  path(ctx, then.points.slice(i - 1));
  ctx.setLineDash([0.2, 0.2]);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.2;
  ctx.strokeStyle = B.edge;
  ctx.stroke();
  ctx.lineWidth = 0.1;
  ctx.strokeStyle = B.core;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  for (let k = i; k < then.points.length - 1; k++) glint(ctx, then.points[k], 0.16, B.core);
}

/** The beams, and while a line is being drawn where they would go off that. */
export function paintBeams(ctx: CanvasRenderingContext2D, game: Game): void {
  const { beams } = game;
  if (!beams?.lamps.length) return;
  const night = Boolean(game.level.dark);
  ctx.save();
  for (const ray of beams.rays) paintRay(ctx, ray, night);
  const { stroke } = game;
  const plan = stroke && stroke.length > 1 && !beams.pictured ? beams.preview([stroke, ...(game.reflection ? [game.reflection.line] : [])], game.strokeInk) : null;
  plan?.forEach((then, i) => paintPlan(ctx, beams.rays[i], then));
  // The bud that it would reach gets a ring.
  for (const then of plan ?? []) {
    const bud = beams.buds.find((b) => b.body === then.on && !b.open && !b.lit);
    if (!bud || bud.def.shape.kind !== 'box') continue;
    const { x, y } = bud.body.getPosition();
    ctx.beginPath();
    ctx.arc(x, y, Math.hypot(bud.def.shape.w, bud.def.shape.h) / 2 + 0.08, 0, TAU);
    ctx.setLineDash([0.16, 0.14]);
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = B.core;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ sunflowers

const ease = (t: number) => t * t * (3 - 2 * t);

/** One bud, in its own frame: `open` from 0 (shut) to 1 (a sunflower), leaning `lean` to the side that its light comes from. */
function paintBud(ctx: CanvasRenderingContext2D, bud: Bud, open: number, pop: number, lean: Vec, clock: number): void {
  if (bud.def.shape.kind !== 'box') return;
  const { w, h } = bud.def.shape;
  const size = Math.min(w, h);
  const r = size * 0.3;
  const foot: Vec = [0, -h / 2];
  const head: Vec = [lean[0] * size * 0.07, h / 2 - size * 0.47 + lean[1] * size * 0.04];
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  // The stem and two leaves.
  ctx.beginPath();
  ctx.moveTo(foot[0], foot[1]);
  ctx.quadraticCurveTo(0, (foot[1] + head[1]) / 2, head[0], head[1]);
  ctx.lineWidth = size * 0.1;
  ctx.strokeStyle = B.stemDark;
  ctx.stroke();
  ctx.lineWidth = size * 0.055;
  ctx.strokeStyle = B.stem;
  ctx.stroke();
  for (const side of [-1, 1]) {
    const y = foot[1] + (head[1] - foot[1]) * (side < 0 ? 0.22 : 0.34);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(side * size * 0.2, y + size * 0.16, side * size * 0.36, y + size * 0.06);
    ctx.quadraticCurveTo(side * size * 0.18, y - size * 0.05, 0, y);
    ctx.fillStyle = B.stem;
    ctx.fill();
    ctx.lineWidth = 0.025;
    ctx.strokeStyle = B.stemDark;
    ctx.stroke();
  }
  ctx.translate(head[0], head[1]);
  ctx.scale(pop, pop);
  // Petals, as long as it is open.
  const long = ease(open);
  if (long > 0.02) {
    const petals = 13;
    for (const [turn, colour, length] of [[TAU / petals / 2, B.petalDeep, 1.52], [0, B.petal, 1.6]] as const) {
      ctx.beginPath();
      for (let i = 0; i < petals; i++) {
        const a = turn + (i * TAU) / petals;
        const tip = r * (0.62 + (length - 0.62) * long);
        const [cx, cy, wide] = [Math.cos(a), Math.sin(a), r * 0.27];
        ctx.moveTo(cx * r * 0.4 - cy * wide, cy * r * 0.4 + cx * wide);
        ctx.quadraticCurveTo(cx * tip * 0.9 - cy * wide, cy * tip * 0.9 + cx * wide, cx * tip, cy * tip);
        ctx.quadraticCurveTo(cx * tip * 0.9 + cy * wide, cy * tip * 0.9 - cx * wide, cx * r * 0.4 + cy * wide, cy * r * 0.4 - cx * wide);
      }
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.lineWidth = 0.02;
      ctx.strokeStyle = B.petalDeep;
      ctx.stroke();
    }
  }
  // Its middle: seeds once it is open, and green sepals that close over them until then.
  ctx.beginPath();
  ctx.arc(0, 0, r * (0.62 + 0.1 * long), 0, TAU);
  ctx.fillStyle = B.seeds;
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = B.seedsDark;
  ctx.stroke();
  if (long > 0.6) {
    ctx.fillStyle = B.petalDeep;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const d = r * 0.12 * Math.sqrt(i + 0.6);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d + lean[0] * r * 0.08, Math.sin(a) * d + lean[1] * r * 0.08, r * 0.055, 0, TAU);
      ctx.fill();
    }
  }
  if (long < 0.5) {
    // A little yellow at the tip, so that it is a sunflower before it opens.
    for (const turn of [-0.32, 0.32, 0]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.beginPath();
      ctx.moveTo(-r * 0.17, r * 0.7);
      ctx.quadraticCurveTo(-r * 0.15, r * 1.22, 0, r * 1.4);
      ctx.quadraticCurveTo(r * 0.15, r * 1.22, r * 0.17, r * 0.7);
      ctx.closePath();
      ctx.fillStyle = turn ? B.petalDeep : B.petal;
      ctx.fill();
      ctx.lineWidth = 0.02;
      ctx.strokeStyle = B.petalDeep;
      ctx.stroke();
      ctx.restore();
    }
  }
  if (long < 0.98) {
    // Three sepals that part from the tip down.
    const shut = 1 - long;
    for (const side of [-1, 0, 1]) {
      ctx.save();
      ctx.rotate(side * (0.5 + 1.1 * long));
      ctx.beginPath();
      ctx.moveTo(-r * 0.5 * shut, -r * 0.55);
      ctx.quadraticCurveTo(-r * 0.62 * shut, r * 0.3, 0, r * (0.35 + 0.75 * shut));
      ctx.quadraticCurveTo(r * 0.62 * shut, r * 0.3, r * 0.5 * shut, -r * 0.55);
      ctx.closePath();
      ctx.fillStyle = side ? B.stem : B.sepal;
      ctx.fill();
      ctx.lineWidth = 0.03;
      ctx.strokeStyle = B.stemDark;
      ctx.stroke();
      ctx.restore();
    }
  }
  // While it drinks the light, a ring fills round it, and it sparkles.
  if (!bud.open && bud.light > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, TAU / 4, TAU / 4 - TAU * Math.min(1, bud.light / bud.needs), true);
    ctx.lineCap = 'butt';
    ctx.lineWidth = r * 0.2;
    ctx.strokeStyle = P.eye;
    ctx.stroke();
    ctx.lineWidth = r * 0.11;
    ctx.strokeStyle = B.core;
    ctx.stroke();
    ctx.lineCap = 'round';
  }
  if (bud.lit) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.6 + (clock ? Math.floor(clock * 3 + i) * 1.3 : 0);
      glint(ctx, [Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15], r * 0.3, B.core);
    }
  }
  ctx.restore();
}

/** The buds and sunflowers. `clock` is 0 for those who want less movement: then nothing twinkles or pops. */
export function paintBuds(ctx: CanvasRenderingContext2D, game: Game, clock: number, pose: Pose): void {
  const { beams } = game;
  if (!beams) return;
  for (const bud of beams.buds) {
    const piece = game.pieces.find((p) => p.body === bud.body);
    if (!piece || !bud.body.isActive()) continue;
    const p = game.pose(piece, pose);
    const since = bud.openedAt === null ? Infinity : beams.time - bud.openedAt;
    // It unfolds as it gets its light, and jumps open at the end.
    const open = bud.open ? 1 : 0.55 * Math.min(1, bud.light / bud.needs);
    const pop = clock && since < UNFOLDS ? 1 + 0.16 * Math.sin((Math.PI * since) / UNFOLDS) : 1;
    // Towards where the light comes from, in its own frame.
    const [c, s] = [Math.cos(-p.a), Math.sin(-p.a)];
    const towards: Vec = bud.light > 0 ? [-(bud.from[0] * c - bud.from[1] * s), -(bud.from[0] * s + bud.from[1] * c)] : [0, 0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintBud(ctx, bud, open, pop, towards, clock);
    ctx.restore();
  }
}

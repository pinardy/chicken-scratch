import type { Game, Pose } from '../engine';
import { BARS, RATTLE_TIME, SWING_TIME, keyPlan, type Lock } from '../keys';
import type { PieceDef, Vec } from '../types';
import { COLORS, SH, TAU, trace } from './theme';

/**
 * Keys, locked doors and cages. All that fits together has the same sign: a pale shape on a plate of its own colour, and a different shape for
 * each, so that nobody needs the colours. None of the shapes is one that gates, burrows, bells or paint have.
 */
const K = {
  brass: '#e2b64b',
  brassLight: '#f9e19a',
  brassDark: '#b27f22',
  edge: '#4a2f12',
  door: '#a9683a',
  doorDark: '#854c25',
  doorLight: '#c48450',
  iron: '#56616d',
  ironLight: '#8a97a4',
  ironEdge: '#1f262d',
  inside: 'rgba(38, 44, 58, 0.2)',
  sign: '#fff8e4',
};
/** One colour for each sign, dark enough for a pale sign to stand out on it. */
const PLATES = ['#8a3fa0', '#2470b8', '#c23b2e', '#1f7a4d'];

type Ctx = CanvasRenderingContext2D;

/** The outline of a long key, ring and all. The hole and the gap are left out of it. */
export function keyPath(ctx: Ctx, def: PieceDef): void {
  const { ring: [cx, cy], r, hole, arc: [from, to], shaft, plate } = keyPlan(def);
  ctx.beginPath();
  ctx.arc(cx, cy, r, from, to);
  ctx.arc(cx, cy, hole, to, from, true);
  ctx.closePath();
  for (const [x0, x1, y0, y1] of [shaft, plate]) ctx.rect(x0, y0, x1 - x0, y1 - y0);
}

/** Called with the silhouette as the current path. */
export function paintKey(ctx: Ctx, def: PieceDef, { a }: Pose): void {
  const s = def.shape;
  ctx.lineJoin = 'round';
  // The edge first and the brass over its inner half, so that there are no lines where the parts of a long key meet.
  ctx.strokeStyle = K.edge;
  ctx.lineWidth = 0.09;
  ctx.save();
  ctx.clip();
  ctx.stroke();
  ctx.restore();
  ctx.save();
  if (s.kind === 'ball') {
    // A round one: a brass coin with a milled rim.
    ctx.beginPath();
    ctx.arc(0, 0, s.r - 0.045, 0, TAU);
    ctx.fillStyle = K.brass;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const [c, n] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)];
      ctx.moveTo(0.82 * s.r * c, 0.82 * s.r * n);
      ctx.lineTo((s.r - 0.05) * c, (s.r - 0.05) * n);
    }
    ctx.strokeStyle = K.brassDark;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 0.74 * s.r, 0, TAU);
    ctx.fillStyle = PLATES[def.key! - 1];
    ctx.fill();
    ctx.strokeStyle = K.edge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    keySignAt(ctx, def.key!, [0, 0], 0.52 * s.r);
    ctx.restore();
    return;
  }
  const { ring: [cx, cy], r, hole, arc: [from, to], shaft, plate } = keyPlan(def);
  const inset = 0.04;
  const fill = ([x0, x1, y0, y1]: number[], by: number, style: string) => {
    ctx.fillStyle = style;
    ctx.fillRect(x0 + by, y0 + by, x1 - x0 - 2 * by, y1 - y0 - 2 * by);
  };
  const band = (style: string, width: number, d: number, a0: number, a1: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, d, a0, a1);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.stroke();
  };
  const trim = inset / r;
  band(K.brass, Math.max(0.03, r - hole - 2 * inset), (r + hole) / 2, from + trim, to - trim);
  const longer = def.faces === 'left' ? [shaft[0] - 0.06, shaft[1] + 0.05 * r, shaft[2], shaft[3]] : [shaft[0] - 0.05 * r, shaft[1] + 0.06, shaft[2], shaft[3]];
  fill([longer[0], longer[1], shaft[2] + inset, shaft[3] - inset], 0, K.brass);
  // Light from above, whichever way it lies: a glint where the ring faces up.
  const up = Math.PI / 2 - a + 0.6;
  for (const turn of [-TAU, 0, TAU]) {
    const [g0, g1] = [Math.max(from + trim, up + turn - 0.5), Math.min(to - trim, up + turn + 0.5)];
    if (g1 > g0) band(K.brassLight, 0.035, (r + hole) / 2, g0, g1);
  }
  fill(plate, inset, K.brass);
  fill(plate, inset + 0.05 * r + 0.015, PLATES[def.key! - 1]);
  const [w, h] = [plate[1] - plate[0], plate[3] - plate[2]];
  keySignAt(ctx, def.key!, [(plate[0] + plate[1]) / 2, (plate[2] + plate[3]) / 2], Math.min(w, h) / 2 - inset - 0.05 * r - 0.03);
  ctx.restore();
}

// ------------------------------------------------------------------- signs

/** Each fills a circle with a radius of 1 about as much as the others do. */
const SIGNS: Array<(ctx: Ctx) => void> = [crown, drop, cross, bow];

export function keySignAt(ctx: Ctx, n: number, [x, y]: Vec, r: number, style = K.sign): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.beginPath();
  SIGNS[(n - 1) % SIGNS.length](ctx);
  ctx.fillStyle = style;
  ctx.fill();
  ctx.restore();
}

function crown(ctx: Ctx): void {
  trace(ctx, [[-0.85, -0.7], [0.85, -0.7], [1, 0.65], [0.45, 0.05], [0, 0.9], [-0.45, 0.05], [-1, 0.65]]);
}

function drop(ctx: Ctx): void {
  ctx.moveTo(0, 1.05);
  ctx.bezierCurveTo(0.2, 0.55, 0.72, 0.15, 0.72, -0.3);
  ctx.arc(0, -0.3, 0.72, 0, Math.PI, true);
  ctx.bezierCurveTo(-0.72, 0.15, -0.2, 0.55, 0, 1.05);
}

function cross(ctx: Ctx): void {
  const [a, b] = [0.32, 0.92];
  trace(ctx, [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]);
}

/** Two loops and the knot. */
function bow(ctx: Ctx): void {
  trace(ctx, [[-1, 0.75], [-0.2, 0.2], [0.2, 0.2], [1, 0.75], [1, -0.75], [0.2, -0.2], [-0.2, -0.2], [-1, -0.75]]);
}

// ------------------------------------------------------------------- locks

const sizeOf = ({ def }: Lock) => (def.shape.kind === 'box' ? def.shape : { w: 1, h: 1 });

/** How far on it is with going, 0..1. Null once there is nothing left to see. */
function going(l: Lock, time: number): number | null {
  if (l.openedAt === null) return 0;
  const u = (time - l.openedAt) / SWING_TIME;
  return u < 1 ? Math.max(0, u) : null;
}

/** In the frame of the lock, with a shake if it has just met the wrong key. */
function inLock(ctx: Ctx, l: Lock, time: number, still: boolean, paint: () => void): void {
  const { x, y } = l.body.getPosition();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(l.body.getAngle());
  const age = time - l.rattledAt;
  if (!still && age < RATTLE_TIME) ctx.translate(0.045 * Math.sin(age * 55) * (1 - age / RATTLE_TIME), 0);
  paint();
  ctx.restore();
}

/** Doors, and what of a cage is behind whoever is in it. */
export function paintLocks(ctx: Ctx, game: Game): void {
  const { keys } = game;
  if (!keys) return;
  for (const l of keys.locks) {
    const gone = going(l, keys.time);
    if (gone === null) continue;
    const { w, h } = sizeOf(l);
    if (l.def.cage) {
      if (gone) continue;
      inLock(ctx, l, keys.time, true, () => {
        ctx.fillStyle = K.inside;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      });
      continue;
    }
    if (!gone) shade(ctx, l, () => ctx.rect(-w / 2, -h / 2, w, h));
    inLock(ctx, l, keys.time, false, () => {
      ctx.globalAlpha = 1 - gone;
      // It swings open: narrower and narrower, towards its hinge.
      if (w > h) {
        ctx.translate(0, -h / 2);
        ctx.scale(1, 1 - 0.85 * gone);
        ctx.translate(0, h / 2);
      } else {
        ctx.translate(-w / 2, 0);
        ctx.scale(1 - 0.85 * gone, 1);
        ctx.translate(w / 2, 0);
      }
      paintDoor(ctx, l.def, w, h, l.body.getAngle());
    });
  }
}

function shade(ctx: Ctx, l: Lock, path: () => void): void {
  const { x, y } = l.body.getPosition();
  ctx.save();
  ctx.translate(x + SH[0], y + SH[1]);
  ctx.rotate(l.body.getAngle());
  ctx.beginPath();
  path();
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  ctx.restore();
}

/** Planks along its length, two iron bands across, and the lock in the middle. */
function paintDoor(ctx: Ctx, def: PieceDef, w: number, h: number, angle: number): void {
  const [thick, long] = [Math.min(w, h), Math.max(w, h)];
  ctx.save();
  if (w > h) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = K.door;
  ctx.fillRect(-thick / 2, -long / 2, thick, long);
  ctx.fillStyle = K.doorLight;
  ctx.fillRect(-thick / 2, -long / 2, thick * 0.3, long);
  ctx.fillStyle = K.doorDark;
  for (const x of [-0.2, 0.17]) ctx.fillRect(x * thick - 0.015, -long / 2, 0.03, long);
  if (long > 1.6 * thick) {
    for (const s of [-1, 1]) {
      const y = s * (long / 2 - Math.min(0.3, 0.16 * long));
      const tall = Math.min(0.13, 0.12 * long);
      ctx.fillStyle = K.iron;
      ctx.fillRect(-thick / 2, y - tall / 2, thick, tall);
      ctx.fillStyle = K.ironLight;
      ctx.fillRect(-thick / 2, y + tall / 2 - 0.03, thick, 0.03);
    }
  }
  ctx.strokeStyle = K.edge;
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-thick / 2 + 0.025, -long / 2 + 0.025, thick - 0.05, long - 0.05);
  ctx.restore();
  paintPlate(ctx, def.locked!, [0, 0], Math.min(0.42, thick / 2 - 0.04), angle);
}

/** What the key has to match: its colour and its sign, upright, on a round plate with a brass rim. */
function paintPlate(ctx: Ctx, n: number, at: Vec, r: number, angle: number): void {
  ctx.save();
  ctx.translate(...at);
  ctx.rotate(-angle);
  for (const [d, style] of [[r, K.edge], [r - 0.03, K.brass], [r - 0.03 - 0.1 * r, PLATES[(n - 1) % PLATES.length]]] as Array<[number, string]>) {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.02, d), 0, TAU);
    ctx.fillStyle = style;
    ctx.fill();
  }
  keySignAt(ctx, n, [0, 0], 0.62 * r);
  ctx.restore();
}

/** Bars are this far apart, give or take. */
const APART = 0.38;

/** The bars go in front of whoever is in there. When it opens they spring up and are gone. */
export function paintCageBars(ctx: Ctx, game: Game, still: boolean): void {
  const { keys } = game;
  if (!keys) return;
  for (const l of keys.locks) {
    const gone = l.def.cage ? going(l, keys.time) : null;
    if (gone === null) continue;
    const { w, h } = sizeOf(l);
    inLock(ctx, l, keys.time, still, () => {
      ctx.globalAlpha = 1 - gone;
      if (gone && !still) ctx.translate(0, 0.9 * gone * (2 - gone));
      const n = Math.max(2, Math.round((w - BARS) / APART));
      const bars: number[] = [];
      for (let i = 1; i < n; i++) bars.push(-w / 2 + BARS / 2 + (i * (w - BARS)) / n);
      const frame = () => {
        ctx.rect(-w / 2, -h / 2, w, h);
        ctx.rect(-w / 2 + BARS, -h / 2 + BARS, w - 2 * BARS, h - 2 * BARS);
      };
      for (const pass of ['edge', 'iron', 'light'] as const) {
        ctx.fillStyle = pass === 'edge' ? K.ironEdge : pass === 'iron' ? K.iron : K.ironLight;
        const half = pass === 'edge' ? 0.036 : pass === 'iron' ? 0.02 : 0;
        if (half) for (const x of bars) ctx.fillRect(x - half, -h / 2 + BARS / 2, 2 * half, h - BARS);
      }
      ctx.beginPath();
      frame();
      ctx.fillStyle = K.iron;
      ctx.fill('evenodd');
      ctx.fillStyle = K.ironLight;
      ctx.fillRect(-w / 2 + 0.03, h / 2 - 0.055, w - 0.06, 0.03);
      ctx.fillRect(-w / 2 + 0.03, -h / 2 + BARS - 0.055, w - 0.06, 0.03);
      ctx.strokeStyle = K.ironEdge;
      ctx.lineWidth = 0.03;
      ctx.strokeRect(-w / 2 + 0.015, -h / 2 + 0.015, w - 0.03, h - 0.03);
      ctx.strokeRect(-w / 2 + BARS, -h / 2 + BARS, w - 2 * BARS, h - 2 * BARS);
      // The lock hangs from the roof, where it hides the least of who is inside.
      const r = Math.min(0.3, 0.2 * Math.min(w, h));
      paintPlate(ctx, l.def.cage!, [0, h / 2 - r], r, l.body.getAngle());
    });
  }
}

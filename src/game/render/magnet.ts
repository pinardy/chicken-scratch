import { fieldAt, type Magnet } from '../magnets';
import type { Pose } from '../engine';
import type { PieceDef } from '../types';
import { paintBolted } from './magnetInk';
import { P, TAU } from './theme';

/** Magnets and the metal they move: buckets, weights and cannonballs. All painted inside the collision shape. */
const M = {
  board: '#f3e3bf',
  boardEdge: '#5a3421',
  pull: '#c8372a',
  pullDark: '#8c2118',
  push: '#2f6fa8',
  pushDark: '#1d4a75',
  tip: '#dfe6ea',
  steel: '#a9b6bf',
  steelLight: '#e3eaee',
  pail: 'rgba(116, 132, 144, 0.55)',
  steelDark: '#6d7b86',
  steelEdge: '#36424c',
  iron: '#4b5661',
  ironLight: '#8b98a3',
  ironDark: '#343d46',
  ironEdge: '#1d242a',
  field: '#3c4a7a',
  fieldHalo: 'rgba(255, 255, 255, 0.75)',
};


// ---------------------------------------------------------------- the field

/** Arrows round a magnet, and metres between one ring of them and the next. */
const SPOKES = 12;
const RING_GAP = 1.15;

/**
 * What the player needs to know before drawing: which way the magnet moves things (the arrows, longer where it
 * is stronger), how far it reaches (the dotted ring), and how close metal has to be for it to beat gravity
 * (the solid one). None of it ever changes, so it is part of the backdrop. Only that of a magnet that needs power or has a lever is faint there,
 * and painted once more on the live layer while it is on.
 */
export function paintField(ctx: CanvasRenderingContext2D, magnets: Magnet[], live = false): void {
  for (const self of magnets) {
    if (live && (!(self.def.wired || self.levered) || self.off)) continue;
    ctx.globalAlpha = (self.def.wired || self.levered) && !live ? 0.4 : 1;
    const { def, at, reach, pull, lifts } = self;
    const [x, y] = at;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    glow.addColorStop(0.5, 'rgba(255, 255, 255, 0.25)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
    ctx.beginPath();
    ctx.arc(x, y, reach, 0, TAU);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.setLineDash([0.02, 0.24]);
    two(ctx, 0.07);
    ctx.setLineDash([]);
    if (lifts > 0) {
      ctx.beginPath();
      ctx.arc(x, y, lifts, 0, TAU);
      two(ctx, 0.035);
    }

    const near = (def.shape.kind === 'box' ? Math.hypot(def.shape.w, def.shape.h) / 2 : 0.5) + 0.5;
    const dir = pull > 0 ? -1 : 1;
    ctx.beginPath();
    for (let r = near, ring = 0; r < reach - 0.15; r += RING_GAP, ring++) {
      const len = 0.16 + 0.34 * fieldAt(r, reach);
      const head = 0.07 + 0.08 * fieldAt(r, reach);
      for (let i = 0; i < SPOKES; i++) {
        // Every other ring sits in the gaps of the one before.
        const a = ((i + (ring % 2) / 2) / SPOKES) * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        // Where two fields overlap, only the stronger one gets its arrow.
        const strength = (m: Magnet) => Math.abs(m.pull) * fieldAt(Math.hypot(x + c * r - m.at[0], y + s * r - m.at[1]), m.reach);
        if (magnets.some((m) => m !== self && strength(m) > strength(self))) continue;
        const put = (out: number, side: number): [number, number] => [x + c * (r + dir * out) - s * side, y + s * (r + dir * out) + c * side];
        ctx.moveTo(...put(-len / 2, 0));
        ctx.lineTo(...put(len / 2, 0));
        ctx.moveTo(...put(len / 2 - head, head));
        ctx.lineTo(...put(len / 2, 0));
        ctx.lineTo(...put(len / 2 - head, -head));
      }
    }
    two(ctx, 0.045);
  }
  ctx.globalAlpha = 1;
}

function two(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.strokeStyle = M.fieldHalo;
  ctx.lineWidth = width + 0.06;
  ctx.stroke();
  ctx.strokeStyle = M.field;
  ctx.lineWidth = width;
  ctx.stroke();
}

// --------------------------------------------------------------- the pieces

/** Called with the silhouette as the current path, like the painters in pieces.ts. Returns the edge colour. */
export function paintIron(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  if (def.magnet) return paintMagnet(ctx, def);
  if (def.fixed) return paintBolted(ctx, def);
  switch (def.shape.kind) {
    case 'ball':
      return paintCannonball(ctx, def.shape.r);
    case 'cup':
      return paintBucket(ctx, def.shape);
    case 'box':
      return paintWeight(ctx, def.shape);
    default:
      ctx.fillStyle = M.iron;
      ctx.fill();
      return M.ironEdge;
  }
}

/** A horseshoe bolted to a board. Red and mouth down for one that pulls, blue and mouth up for one that pushes. */
function paintMagnet(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = M.board;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'box') return M.boardEdge;
  const { w, h } = def.shape;
  const u = Math.min(w, h);
  ctx.strokeStyle = M.boardEdge;
  ctx.lineWidth = 0.16 * u;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  const pulls = def.magnet!.pull >= 0;
  ctx.scale(u, pulls ? u : -u);
  const r = 0.2;
  const shoe = (from: number) => {
    ctx.beginPath();
    ctx.moveTo(-r, from);
    if (from < 0.06) {
      ctx.lineTo(-r, 0.06);
      ctx.arc(0, 0.06, r, Math.PI, 0, true);
      ctx.lineTo(r, from);
    }
  };
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  shoe(-0.31);
  ctx.strokeStyle = pulls ? M.pullDark : M.pushDark;
  ctx.lineWidth = 0.23;
  ctx.stroke();
  shoe(-0.285);
  ctx.strokeStyle = M.tip;
  ctx.lineWidth = 0.17;
  ctx.stroke();
  shoe(-0.13);
  ctx.strokeStyle = pulls ? M.pull : M.push;
  ctx.stroke();
  // A glint along the bend.
  ctx.beginPath();
  ctx.arc(0, 0.06, r + 0.035, Math.PI * 0.95, Math.PI * 0.55, true);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 0.035;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineJoin = 'round';
  return P.timberEdge;
}

/** Black iron, with a highlight and the seam it was cast with. The seam shows it rolling. */
function paintCannonball(ctx: CanvasRenderingContext2D, r: number): string {
  ctx.fillStyle = M.iron;
  ctx.fill();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0, 0, r, 0.3 * r, 0, Math.PI, TAU);
  ctx.strokeStyle = M.ironDark;
  ctx.lineWidth = 0.12 * r;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-0.36 * r, 0.42 * r, 0.3 * r, 0.17 * r, 0.75, 0, TAU);
  ctx.fillStyle = M.steelLight;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.02 * r, 0.62 * r, 0.08 * r, 0, TAU);
  ctx.fill();
  return M.ironEdge;
}

/** A shopkeeper's iron weight: a raised rim, a hollow to lift it by, and its stamp. */
function paintWeight(ctx: CanvasRenderingContext2D, { w, h }: { w: number; h: number }): string {
  const u = Math.min(w, h);
  ctx.fillStyle = M.iron;
  ctx.fill();
  ctx.clip();
  const b = 0.11 * u;
  ctx.fillStyle = M.ironLight;
  ctx.fillRect(-w / 2, h / 2 - b, w, b);
  ctx.fillRect(-w / 2, -h / 2, b * 0.7, h);
  ctx.fillStyle = M.ironDark;
  ctx.fillRect(-w / 2, -h / 2, w, b);
  ctx.fillRect(w / 2 - b * 0.7, -h / 2, b * 0.7, h);
  if (u < 0.35) return M.ironEdge;
  // The hollow, with the bar across it that a hand goes round.
  ctx.beginPath();
  ctx.roundRect(-0.25 * u, 0.13 * u, 0.5 * u, 0.17 * u, 0.08 * u);
  ctx.fillStyle = M.ironEdge;
  ctx.fill();
  // The board is painted y-up, and letters are not.
  ctx.save();
  ctx.scale(1, -1);
  ctx.font = `800 ${0.42 * u}px "Fredoka Variable", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = M.steelLight;
  ctx.fillText('kg', 0, 0.17 * u);
  ctx.restore();
  return M.ironEdge;
}

/** The far side of a pail and its handle, hanging down inside. Painted with the shadows, so behind whatever it holds. */
export function paintPail(ctx: CanvasRenderingContext2D, { w, h, t }: { w: number; h: number; t: number }, pose: Pose): void {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  ctx.fillStyle = M.pail;
  ctx.fillRect(-w / 2 + t / 2, -h / 2 + t / 2, w - t, h - t / 2 - 0.06);
  ctx.beginPath();
  ctx.ellipse(0, h / 2 - 0.12, w / 2 - t, Math.min(h * 0.5, w * 0.36), 0, Math.PI, TAU);
  ctx.strokeStyle = M.steelDark;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.restore();
}

/** A galvanised pail, cut open to show what is in it: pale steel, a hoop, a rolled rim, and studs for the handle. */
function paintBucket(ctx: CanvasRenderingContext2D, { w, h, t }: { w: number; h: number; t: number }): string {
  ctx.fillStyle = M.steel;
  ctx.fill();
  ctx.clip();
  // Lit from the left.
  ctx.fillStyle = M.steelLight;
  ctx.fillRect(-w / 2, -h / 2, t * 0.45, h);
  ctx.fillRect(w / 2 - t, -h / 2 + t, t * 0.45, h);
  ctx.fillStyle = M.steelDark;
  ctx.fillRect(-w / 2, -h / 2, w, t * 0.4);
  for (const y of [-h * 0.12, h / 2 - 0.13]) ctx.fillRect(-w / 2, y, w, 0.13);
  ctx.fillStyle = M.steelLight;
  for (const y of [-h * 0.12, h / 2 - 0.13]) ctx.fillRect(-w / 2, y + 0.05, w, 0.04);
  return M.steelEdge;
}

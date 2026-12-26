import { SPORE_TIME, type Mushrooms, type Patch, type Spores } from '../mushrooms';
import { SH, TAU } from './theme';

type Ctx = CanvasRenderingContext2D;

/**
 * Patches of mushrooms. Those that make things big are fat red domes with spots and an arrow up, those that make things small are a crowd
 * of thin blue pixie caps with an arrow down. The haze of spores around them is exactly as big as the patch: whatever touches that, changes.
 */
interface Look {
  haze: string;
  rim: string;
  spore: string;
  cap: string;
  capDeep: string;
  capEdge: string;
  spot: string;
  arrow: string;
}

const STEM = { fill: '#fff1d6', edge: '#8d6f4a', shade: '#e6cfa6' };

const GROW: Look = {
  haze: 'rgba(255, 214, 190, 0.5)',
  rim: 'rgba(150, 40, 30, 0.75)',
  spore: 'rgba(181, 57, 44, 0.55)',
  cap: '#d8452f',
  capDeep: '#a92f20',
  capEdge: '#5c160f',
  spot: '#fff6e3',
  arrow: '#8d2015',
};

const SHRINK: Look = {
  haze: 'rgba(206, 220, 255, 0.55)',
  rim: 'rgba(38, 56, 120, 0.75)',
  spore: 'rgba(58, 80, 160, 0.55)',
  cap: '#5b76cf',
  capDeep: '#3d529f',
  capEdge: '#1d2750',
  spot: '#dfe7ff',
  arrow: '#263878',
};

const lookOf = (grows: boolean): Look => (grows ? GROW : SHRINK);

/** The ones that never change, for the backdrop. */
export function paintMushrooms(ctx: Ctx, { patches }: Mushrooms): void {
  for (const p of patches) if (p.def.fixed) paintPatch(ctx, p);
}

/** On the live layer, over everything: the puffs. In the palette of the editor nothing is nailed down, so there the patches are here as well. */
export function paintSpores(ctx: Ctx, all: Mushrooms, still: boolean): void {
  for (const p of all.patches) if (!p.def.fixed) paintPatch(ctx, p);
  for (const s of all.spores) paintPuff(ctx, s, all.time - s.time, still);
}

function paintPatch(ctx: Ctx, { def, body, grows }: Patch): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const look = lookOf(grows);
  const { x, y } = body.getPosition();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(body.getAngle());
  const r = Math.min(0.3, w / 4, h / 4);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
  ctx.fillStyle = look.haze;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Spores in the haze, the same every time.
  ctx.fillStyle = look.spore;
  for (let i = 0; i < Math.min(60, 9 * w * h); i++) {
    const u = Math.abs(Math.sin(i * 12.9 + 3.1) * 43758.5) % 1;
    const v = Math.abs(Math.sin(i * 78.2 + 1.7) * 12543.1) % 1;
    ctx.beginPath();
    ctx.arc((u - 0.5) * w, (v - 0.5) * h, 0.018 + 0.016 * ((i * 7) % 3), 0, TAU);
    ctx.fill();
  }
  const caps = clusterOf(w, h, grows);
  ctx.save();
  ctx.translate(SH[0], SH[1]);
  ctx.globalAlpha = 0.2;
  for (const c of caps) mushroom(ctx, c, look, grows, '#2b1a12');
  ctx.restore();
  for (const c of caps) mushroom(ctx, c, look, grows);
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04, r);
  ctx.setLineDash([0.02, 0.13]);
  ctx.strokeStyle = look.rim;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  ctx.setLineDash([]);
  // On the ground, on a wall or upside down: the arrow always points the way that things go in size, on the screen.
  const size = Math.min(0.34, 0.36 * Math.min(w, h));
  const n = Math.max(1, Math.floor(Math.max(w, h) / 3));
  for (let i = 0; i < n; i++) {
    const at = (((i + 0.5) / n) - 0.5) * Math.max(w, h);
    ctx.save();
    ctx.translate(w >= h ? at : 0, w >= h ? 0 : at);
    ctx.rotate(-body.getAngle());
    badge(ctx, size, look, grows);
    ctx.restore();
  }
  ctx.restore();
}

interface Cap {
  x: number;
  foot: number;
  /** How tall it is, and half as wide as its cap. */
  tall: number;
  half: number;
  lean: number;
}

/** Back to front. A few fat ones, or many thin ones. */
function clusterOf(w: number, h: number, grows: boolean): Cap[] {
  const foot = -h / 2 - 0.04;
  const most = Math.min(h * 0.97, w * (grows ? 0.95 : 0.8), grows ? 2.4 : 1.3);
  const step = most * (grows ? 0.88 : 0.44);
  const n = Math.max(grows ? 1 : 3, Math.round(w / step));
  const each = w / n;
  return Array.from({ length: n }, (_, i): Cap => {
    // The middle one is the tallest, and its neighbours take turns.
    const mid = Math.abs(i - (n - 1) / 2) < 0.6;
    const tall = most * (mid ? 1 : grows ? [0.72, 0.86][i % 2] : [0.6, 0.82, 0.7][i % 3]);
    return { x: (i + 0.5) * each - w / 2, foot, tall, half: Math.min(each * (grows ? 0.54 : 0.6), tall * (grows ? 0.56 : 0.3)), lean: grows ? 0 : ((i % 3) - 1) * 0.07 };
  }).sort((a, b) => a.tall - b.tall);
}

function mushroom(ctx: Ctx, { x, foot, tall, half, lean }: Cap, look: Look, grows: boolean, flat?: string): void {
  ctx.save();
  ctx.translate(x, foot);
  ctx.rotate(lean);
  const brim = tall * (grows ? 0.46 : 0.42);
  const stem = half * (grows ? 0.42 : 0.28);
  ctx.beginPath();
  ctx.moveTo(-stem * 1.25, 0);
  ctx.quadraticCurveTo(-stem * 0.8, brim * 0.6, -stem, brim * 1.1);
  ctx.lineTo(stem, brim * 1.1);
  ctx.quadraticCurveTo(stem * 0.8, brim * 0.6, stem * 1.25, 0);
  ctx.closePath();
  ctx.fillStyle = flat ?? STEM.fill;
  ctx.fill();
  if (!flat) {
    ctx.strokeStyle = STEM.edge;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  const top = tall * 0.98;
  ctx.beginPath();
  if (grows) {
    ctx.moveTo(-half, brim + 0.06 * tall);
    ctx.bezierCurveTo(-half * 1.02, top * 1.02, half * 1.02, top * 1.02, half, brim + 0.06 * tall);
    ctx.quadraticCurveTo(0, brim - 0.1 * tall, -half, brim + 0.06 * tall);
  } else {
    // A pointed hat with a brim that turns down.
    ctx.moveTo(-half, brim - 0.05 * tall);
    ctx.quadraticCurveTo(-half * 0.3, brim + 0.28 * tall, 0, top);
    ctx.quadraticCurveTo(half * 0.3, brim + 0.28 * tall, half, brim - 0.05 * tall);
    ctx.quadraticCurveTo(0, brim + 0.12 * tall, -half, brim - 0.05 * tall);
  }
  ctx.closePath();
  ctx.fillStyle = flat ?? look.cap;
  ctx.fill();
  if (!flat) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = look.capDeep;
    if (grows) {
      ctx.beginPath();
      ctx.ellipse(0, brim - 0.02 * tall, half * 1.05, 0.12 * tall, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = look.spot;
      for (const [u, v, s] of [[-0.58, 0.68, 0.13], [0.6, 0.66, 0.14], [-0.2, 0.86, 0.1], [0.28, 0.87, 0.08]]) {
        ctx.beginPath();
        ctx.ellipse(u * half, v * tall, s * half * 1.1, s * half, 0, 0, TAU);
        ctx.fill();
      }
    } else {
      // Two bands round the hat.
      ctx.strokeStyle = look.spot;
      ctx.lineWidth = 0.035 * tall;
      for (const v of [0.52, 0.68]) {
        ctx.beginPath();
        ctx.moveTo(-half, v * tall);
        ctx.quadraticCurveTo(0, (v + 0.09) * tall, half, v * tall);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = look.capEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
  }
  ctx.restore();
}

/** A round paper badge: a fat arrow up between two that point outwards, or down between two that point in. */
function badge(ctx: Ctx, r: number, look: Look, grows: boolean): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = '#fff6e3';
  ctx.fill();
  ctx.strokeStyle = look.capEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  const up = grows ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(0, up * 0.74 * r);
  ctx.lineTo(0.62 * r, up * 0.02 * r);
  ctx.lineTo(0.23 * r, up * 0.02 * r);
  ctx.lineTo(0.23 * r, up * -0.66 * r);
  ctx.lineTo(-0.23 * r, up * -0.66 * r);
  ctx.lineTo(-0.23 * r, up * 0.02 * r);
  ctx.lineTo(-0.62 * r, up * 0.02 * r);
  ctx.closePath();
  ctx.fillStyle = look.arrow;
  ctx.fill();
}

/** A ring of spores that goes outwards around what gets bigger, and closes in on what gets smaller. `still` keeps it where it is. */
function paintPuff(ctx: Ctx, { at, reach, grows }: Spores, age: number, still: boolean): void {
  if (age >= SPORE_TIME) return;
  const t = still ? 0.5 : age / SPORE_TIME;
  const look = lookOf(grows);
  const near = Math.min(1.6, reach);
  const far = grows ? near * (0.8 + 1.3 * Math.sqrt(t)) + 0.1 : near * (1.6 - 1.1 * Math.sqrt(t)) + 0.1;
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.globalAlpha = 1 - age / SPORE_TIME;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2 * (i % 2);
    const d = far * (i % 2 ? 1 : 0.82);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, (0.05 + 0.03 * (i % 3)) * (grows ? 1 + t : 1.6 - t), 0, TAU);
    ctx.fillStyle = i % 2 ? look.spot : look.cap;
    ctx.fill();
    ctx.strokeStyle = look.capEdge;
    ctx.lineWidth = 0.02;
    ctx.stroke();
  }
  ctx.restore();
}

import type { BreedId, HatId, Outfit } from '../flock';
import { P, TAU } from './theme';

/**
 * The hen, in every breed and hat. This is the only place she is drawn: the board, the barn and the
 * henhouse all call these painters, so her pictures can't drift apart.
 *
 * Everything is drawn in units of her radius, y up, facing right. The body stays inside the unit
 * circle, because that circle is what collides. A hat may stick out by up to OVERHANG, just enough
 * to be recognised at phone size (where she is about 16 px in radius), so shapes are few and bold.
 */
export const OVERHANG = 0.3;

type Ctx = CanvasRenderingContext2D;

interface Plumage {
  body: string;
  belly: string;
  wing: string;
  edge: string;
  comb: string;
  beak: string;
  /** A coloured ring that keeps the eye visible on dark feathers. */
  iris?: string;
  /** Feather pattern, painted over the body and under the face. */
  pattern?: (ctx: Ctx) => void;
}

const PLUMAGE: Record<BreedId, Plumage> = {
  leghorn: { body: P.cream, belly: P.creamDeep, wing: P.creamEdge, edge: P.creamEdge, comb: P.barn, beak: P.straw },
  rhode: {
    body: '#a5432a',
    belly: '#8a3320',
    wing: '#5f2013',
    edge: '#4d1a10',
    comb: '#ee4b3a',
    beak: '#f3cd72',
    iris: '#f6a935',
    pattern: (ctx) => {
      // Near-black tail feathers, scalloped like the comb. They set her off from plain brown.
      disc(ctx, -0.8, 0.5, 0.2, '#3a1a1c');
      disc(ctx, -0.92, 0.2, 0.2, '#3a1a1c');
      disc(ctx, -0.92, -0.12, 0.2, '#3a1a1c');
    },
  },
  barred: {
    body: '#f3f0ea',
    belly: '#dcdbdc',
    wing: '#2e3340',
    edge: '#343947',
    comb: '#d63a2b',
    beak: P.straw,
    pattern: (ctx) => {
      // Bars ring the face and leave it clear, so the eye and beak still read.
      ctx.strokeStyle = '#4a5061';
      ctx.lineWidth = 0.17;
      for (const r of [0.66, 1.0, 1.34, 1.68]) {
        ctx.beginPath();
        ctx.arc(0.42, 0.36, r, Math.PI * 0.55, Math.PI * 1.75);
        ctx.stroke();
      }
    },
  },
  silkie: {
    body: '#d3d2ee',
    belly: '#e9e8fa',
    wing: '#9490c4',
    edge: '#77739f',
    comb: '#8c3a63',
    beak: '#8fa3b8',
    iris: '#f4f3ff',
    pattern: (ctx) => {
      // Down instead of feathers: rows of soft tufts, a dark face and a blue ear.
      ctx.strokeStyle = '#a9a6d4';
      ctx.lineWidth = 0.07;
      for (const [x, y] of [
        [-0.72, 0.36],
        [-0.8, -0.34],
        [-0.42, -0.6],
        [0.0, -0.72],
        [0.42, -0.62],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, 0.19, Math.PI, TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0.34, 0.2, 0.36, 0.33, 0, 0, TAU);
      ctx.fillStyle = '#4c4a6e';
      ctx.fill();
      disc(ctx, -0.02, 0.06, 0.12, '#4fc3cf');
    },
  },
  marans: {
    body: '#2c2a37',
    belly: '#3b3948',
    wing: '#5fa38f',
    edge: '#14121b',
    comb: '#e2402f',
    beak: '#e9c987',
    iris: '#f5a742',
    pattern: (ctx) => {
      // A copper cape over the head and neck, ragged where it meets the black.
      ctx.beginPath();
      ctx.moveTo(-0.62, 1);
      for (const [x, y] of [
        [-0.62, 0.42],
        [-0.42, 0.3],
        [-0.4, 0.04],
        [-0.16, 0.06],
        [-0.06, -0.24],
        [0.14, -0.12],
        [0.34, -0.42],
        [0.5, -0.24],
        [0.76, -0.44],
        [1.1, -0.2],
        [1.1, 1],
      ]) {
        ctx.lineTo(x, y);
      }
      ctx.fillStyle = '#cf7230';
      ctx.fill();
    },
  },
  easter: {
    body: '#e2c08c',
    belly: '#f6e6c4',
    wing: '#8a6a4a',
    edge: '#6b4c30',
    comb: '#c8402f',
    beak: '#8a9a9c',
    pattern: (ctx) => {
      // The bearded one that lays blue eggs: a slate saddle, laced with buff, and tufts at the cheeks.
      ctx.beginPath();
      ctx.ellipse(-0.52, 0.12, 0.42, 0.78, 0.35, 0, TAU);
      ctx.fillStyle = '#5f8f94';
      ctx.fill();
      ctx.strokeStyle = '#d9efe6';
      ctx.lineWidth = 0.08;
      for (const [x, y] of [
        [-0.62, 0.56],
        [-0.34, 0.3],
        [-0.74, 0.14],
        [-0.42, -0.14],
        [-0.76, -0.32],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, 0.16, Math.PI, TAU);
        ctx.stroke();
      }
      disc(ctx, 0.28, -0.06, 0.2, '#6b4c30');
      disc(ctx, 0.52, -0.12, 0.16, '#6b4c30');
    },
  },
  golden: {
    body: '#eda91c',
    belly: '#ffd34d',
    wing: '#9c5f06',
    edge: '#7d4a05',
    comb: '#c22f22',
    beak: '#fff0b8',
    pattern: (ctx) => {
      // Polished metal: two bands of light across her, so she is never mistaken for a yellow chick.
      ctx.save();
      ctx.rotate(0.6);
      ctx.fillStyle = '#ffe58a';
      ctx.fillRect(-0.72, -1.1, 0.3, 2.2);
      ctx.fillRect(-0.32, -1.1, 0.1, 2.2);
      ctx.restore();
    },
  },
};

function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * Paint the body. Called with her outline as the current path, like the other skins in pieces.ts:
 * it fills and clips to that, and returns the edge colour for the caller to stroke.
 */
export function paintPlumage(ctx: Ctx, r: number, { breed, hat }: Outfit): string {
  const c = PLUMAGE[breed];
  ctx.fillStyle = c.body;
  ctx.fill();
  ctx.clip();
  ctx.scale(r, r);
  // Belly.
  ctx.beginPath();
  ctx.ellipse(-0.05, -0.52, 0.62, 0.42, 0, 0, TAU);
  ctx.fillStyle = c.belly;
  ctx.fill();
  c.pattern?.(ctx);
  if (breed === 'silkie') {
    // A powder puff instead of a comb. It is part of her, so it stays under a hat.
    for (const [x, y] of [
      [-0.42, 0.72],
      [0.42, 0.78],
      [0, 0.8],
    ]) {
      disc(ctx, x, y, 0.31, '#b3b0dc');
      disc(ctx, x, y + 0.04, 0.27, '#f7f6ff');
    }
  } else if (hat === 'bare') {
    // Comb: three scallops along the top edge, kept inside the body so the outline stays a true circle.
    disc(ctx, -0.2, 0.84, 0.2, c.comb);
    disc(ctx, 0.1, 0.93, 0.2, c.comb);
    disc(ctx, 0.38, 0.8, 0.2, c.comb);
  }
  // Wing.
  ctx.beginPath();
  ctx.arc(-0.32, -0.08, 0.36, Math.PI * 1.08, Math.PI * 1.88);
  ctx.strokeStyle = c.wing;
  ctx.lineWidth = 0.08;
  ctx.stroke();
  // Beak.
  ctx.beginPath();
  ctx.moveTo(0.5, 0.22);
  ctx.lineTo(0.97, 0.03);
  ctx.lineTo(0.5, -0.14);
  ctx.closePath();
  ctx.fillStyle = c.beak;
  ctx.fill();
  // Wattle.
  ctx.beginPath();
  ctx.ellipse(0.52, -0.3, 0.09, 0.15, 0, 0, TAU);
  ctx.fillStyle = c.comb;
  ctx.fill();
  // Eye with a glint.
  if (c.iris) disc(ctx, 0.22, 0.3, 0.175, c.iris);
  disc(ctx, 0.22, 0.3, 0.12, P.eye);
  disc(ctx, 0.26, 0.34, 0.045, '#fff');
  return c.edge;
}

/** A shut eye, over the open one. In units of her radius, too. `face` is a breed, or for others the colour round the eye. */
export function paintLid(ctx: Ctx, face: BreedId | string): void {
  const dark = face === 'silkie' || face === 'rhode' || face === 'marans';
  const lids: Record<string, string> = { silkie: '#4c4a6e', marans: '#cf7230' };
  disc(ctx, 0.22, 0.3, 0.2, lids[face] ?? PLUMAGE[face as BreedId]?.body ?? face);
  ctx.beginPath();
  ctx.arc(0.22, 0.36, 0.16, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = dark ? '#fff6e3' : P.eye;
  ctx.lineWidth = 0.075;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Outline weight on hats, in radii. It holds each one together against sky, grass and feathers. */
const LINE = 0.075;

/** Fill the current path and outline it. */
function solid(ctx: Ctx, fill: string, edge: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = LINE;
  ctx.stroke();
}

const HAT_PAINTERS: Record<HatId, ((ctx: Ctx) => void) | null> = {
  bare: null,

  straw: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.44, 0.62);
    ctx.bezierCurveTo(-0.42, 1.36, 0.52, 1.36, 0.54, 0.62);
    ctx.closePath();
    solid(ctx, '#f5cf62', '#7d5410');
    ctx.fillStyle = P.barn;
    ctx.fillRect(-0.42, 0.66, 0.94, 0.2);
    ctx.beginPath();
    ctx.ellipse(0.05, 0.6, 0.93, 0.14, 0, 0, TAU);
    solid(ctx, '#f5cf62', '#7d5410');
  },

  daisy: (ctx) => {
    ctx.save();
    ctx.translate(-0.1, 0.84);
    ctx.scale(0.88, 0.88);
    // Two leaves, then the flower.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 0.42, -0.12, 0.26, 0.12, side * -0.3, 0, TAU);
      solid(ctx, '#4f9a3f', '#275420');
    }
    for (const pass of ['edge', 'petal']) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.22;
        disc(ctx, Math.cos(a) * 0.29, Math.sin(a) * 0.29, pass === 'edge' ? 0.215 : 0.15, pass === 'edge' ? '#8c2f5b' : '#ff9cc4');
      }
    }
    disc(ctx, 0, 0, 0.2, '#ffd75e');
    ctx.restore();
  },

  bandana: (ctx) => {
    // The knot's tails at the back of her head, then the cloth drawn tight over the top.
    for (const [x, y] of [
      [-1.1, 0.5],
      [-1.2, 0.12],
    ]) {
      ctx.beginPath();
      ctx.moveTo(-0.76, 0.56);
      ctx.lineTo(x, y + 0.13);
      ctx.lineTo(x + 0.04, y - 0.13);
      ctx.closePath();
      solid(ctx, '#2f74c0', '#173a66');
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.0, Math.PI * 0.2, Math.PI * 0.82);
    ctx.quadraticCurveTo(0, 0.42, 0.81, 0.59);
    ctx.closePath();
    solid(ctx, '#2f74c0', '#173a66');
    for (const [x, y] of [
      [-0.46, 0.68],
      [-0.12, 0.82],
      [0.16, 0.62],
      [0.42, 0.76],
    ]) {
      disc(ctx, x, y, 0.07, '#fff');
    }
  },

  party: (ctx) => {
    const cone = () => {
      ctx.beginPath();
      ctx.moveTo(-0.5, 0.56);
      ctx.quadraticCurveTo(0.05, 0.42, 0.6, 0.56);
      ctx.lineTo(0.05, 1.26);
      ctx.closePath();
    };
    cone();
    ctx.save();
    ctx.fillStyle = '#ff5f9e';
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    for (const y of [0.46, 0.8]) {
      ctx.moveTo(-0.6, y);
      ctx.lineTo(0.7, y + 0.3);
    }
    ctx.strokeStyle = '#ffe98a';
    ctx.lineWidth = 0.15;
    ctx.stroke();
    ctx.restore();
    cone();
    ctx.strokeStyle = '#8a1c50';
    ctx.lineWidth = LINE;
    ctx.stroke();
    disc(ctx, 0.05, 1.13, 0.17, '#0d5e60');
    disc(ctx, 0.05, 1.13, 0.115, '#2fd0c8');
  },

  chef: (ctx) => {
    const puffs = [
      [-0.38, 0.92, 0.28],
      [0.48, 0.92, 0.28],
      [0.05, 0.99, 0.31],
    ];
    for (const [x, y, r] of puffs) disc(ctx, x, y, r, '#5d6470');
    for (const [x, y, r] of puffs) disc(ctx, x, y, r - LINE, '#ffffff');
    ctx.beginPath();
    ctx.rect(-0.42, 0.52, 0.94, 0.28);
    solid(ctx, '#ffffff', '#5d6470');
    // Pleats.
    ctx.beginPath();
    for (const x of [-0.1, 0.2]) {
      ctx.moveTo(x, 0.84);
      ctx.lineTo(x, 1.02);
    }
    ctx.lineWidth = 0.06;
    ctx.strokeStyle = '#a9b0bb';
    ctx.stroke();
  },

  wizard: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.44, 0.62);
    ctx.quadraticCurveTo(-0.2, 1.0, -0.42, 1.2);
    ctx.quadraticCurveTo(0.24, 1.36, 0.54, 0.62);
    ctx.closePath();
    solid(ctx, '#5b3fb0', '#24164f');
    star(ctx, 0.06, 0.92, 0.17, '#ffdc5c');
    ctx.beginPath();
    ctx.ellipse(0.05, 0.58, 0.88, 0.13, 0, 0, TAU);
    solid(ctx, '#5b3fb0', '#24164f');
  },

  crown: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.48, 0.54);
    for (const [x, y] of [
      [-0.58, 1.08],
      [-0.24, 0.86],
      [0.05, 1.24],
      [0.34, 0.86],
      [0.68, 1.06],
      [0.58, 0.54],
    ]) {
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    solid(ctx, '#ffd23f', '#7a4a00');
    disc(ctx, 0.05, 0.74, 0.1, '#d8322a');
    disc(ctx, -0.27, 0.7, 0.07, '#2c8fd6');
    disc(ctx, 0.37, 0.7, 0.07, '#2c8fd6');
  },

  // A felt cap with its brim turned up behind. The feather goes on last, or its foot would be lost in the band.
  feathered: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.62, 0.6);
    ctx.quadraticCurveTo(-0.5, 1.18, 0.04, 1.12);
    ctx.quadraticCurveTo(0.36, 1.06, 0.5, 0.66);
    ctx.lineTo(0.92, 0.5);
    ctx.quadraticCurveTo(0.2, 0.44, -0.62, 0.6);
    ctx.closePath();
    solid(ctx, '#3f8a4a', '#14361d');
    ctx.beginPath();
    ctx.moveTo(-0.56, 0.72);
    ctx.quadraticCurveTo(0, 0.6, 0.48, 0.7);
    ctx.lineWidth = 0.12;
    ctx.strokeStyle = '#14361d';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.08, 0.68);
    ctx.quadraticCurveTo(-0.02, 1.2, -0.72, 1.28);
    ctx.quadraticCurveTo(-0.62, 0.76, 0.08, 0.68);
    ctx.closePath();
    solid(ctx, '#4fa9cf', '#17445c');
  },

  // Straw, and what she found in it.
  nest: (ctx) => {
    ctx.beginPath();
    ctx.ellipse(0.05, 0.98, 0.26, 0.31, 0, 0, TAU);
    solid(ctx, '#ffd23f', '#7a4a00');
    ctx.beginPath();
    ctx.ellipse(-0.04, 1.08, 0.06, 0.1, -0.4, 0, TAU);
    ctx.fillStyle = '#fff3bd';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.62, 0.92);
    ctx.quadraticCurveTo(0.05, 0.7, 0.72, 0.92);
    ctx.quadraticCurveTo(0.66, 0.42, 0.05, 0.42);
    ctx.quadraticCurveTo(-0.56, 0.42, -0.62, 0.92);
    ctx.closePath();
    solid(ctx, '#c8923f', '#5f3d14');
    ctx.beginPath();
    for (const [x, y, u, v] of [
      [-0.44, 0.76, 0.02, 0.56],
      [-0.1, 0.72, 0.42, 0.6],
      [0.16, 0.7, 0.54, 0.78],
    ]) {
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
    }
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = '#f0c46c';
    ctx.stroke();
  },
};

function star(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/** Paint the hat, over the finished body and its outline. */
export function paintHat(ctx: Ctx, r: number, hat: HatId): void {
  const paint = HAT_PAINTERS[hat];
  if (!paint) return;
  ctx.save();
  ctx.scale(r, r);
  ctx.lineJoin = 'round';
  paint(ctx);
  ctx.restore();
}

/** The whole hen at the origin, for pictures of her away from the board. Outlined as on the board. */
export function paintHen(ctx: Ctx, r: number, outfit: Outfit): void {
  const outline = () => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
  };
  ctx.save();
  outline();
  const edge = paintPlumage(ctx, r, outfit);
  ctx.restore();
  outline();
  ctx.strokeStyle = edge;
  ctx.lineWidth = r * 0.1;
  ctx.stroke();
  paintHat(ctx, r, outfit.hat);
}

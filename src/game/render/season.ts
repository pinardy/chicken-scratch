import { BOARD_W, type Season } from '../types';
import { TAU } from './theme';

/**
 * What a season does to the farmyard: its colours, and what grows and lies about on the hills. Like the rest of the
 * backdrop it is pale and has no outlines, as nothing in it is solid, and all of it stays below the horizon.
 */
type Ctx = CanvasRenderingContext2D;
type Hill = (x: number) => number;

/** The colours of the farmyard (see backdrop.ts). */
export type Farm = Record<
  'skyTop' | 'skyMid' | 'skyLow' | 'sun' | 'cloud' | 'hillFar' | 'hillNear' | 'barn' | 'barnRoof' | 'barnTrim' | 'silo' | 'fence' | 'grass' | 'grassLight' | 'soil' | 'soilDark' | 'wire' | 'wireTint',
  string
>;

const COLOURS: Record<Season, Partial<Farm>> = {
  spring: { skyTop: '#83cbe8', skyMid: '#c9eaf0', skyLow: '#f6f3e6', hillFar: '#d3ebb0', hillNear: '#b9e08c', grass: '#64b347', grassLight: '#97d86c' },
  // The heat hangs over the hills.
  summer: { skyTop: '#58b3e6', skyMid: '#b4e0ee', skyLow: '#fdeec4', sun: '#fff0ac', hillFar: '#dcdc9a', hillNear: '#a9cd74', grass: '#6ba23c', grassLight: '#a1c559' },
  autumn: { skyTop: '#84b4cf', skyMid: '#d8dfd6', skyLow: '#fbe3bb', sun: '#ffe9b0', hillFar: '#dfc98c', hillNear: '#ecd596', grass: '#8f9a3e', grassLight: '#c0b75a', barn: '#cf8573' },
  winter: {
    skyTop: '#93b9d3',
    skyMid: '#c6dbe7',
    skyLow: '#edf1f2',
    sun: '#fffbea',
    cloud: 'rgba(255, 255, 255, 0.7)',
    hillFar: '#e3edf4',
    hillNear: '#f3f8fb',
    barn: '#cf8d82',
    barnRoof: '#a9695f',
    silo: '#cfcdc8',
    fence: 'rgba(150, 128, 112, 0.6)',
    // Frosted grass, and no snow: that would look like something to roll a snowball over.
    grass: '#7da08c',
    grassLight: '#d5e6e4',
    soil: '#6f4d38',
    soilDark: '#583a29',
  },
};

export const farmOf = (usual: Farm, season?: Season): Farm => (season ? { ...usual, ...COLOURS[season] } : usual);

const TRUNK = { spring: '#b59a80', summer: '#b59a80', autumn: '#b08e70', winter: '#a99a92' };
const CROWN = { spring: ['#f6c9d6', '#fbe0e6'], autumn: ['#e8a96b', '#f1c684'] };

const disc = (ctx: Ctx, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  ctx.moveTo(x + rx * Math.cos(turn), y + rx * Math.sin(turn));
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
};

/** An orchard tree, k metres to the top of its trunk: in blossom, in orange, or bare with snow in the forks. */
function tree(ctx: Ctx, x: number, y: number, k: number, season: 'spring' | 'autumn' | 'winter', rnd: () => number): void {
  const lean = (rnd() - 0.5) * 0.12;
  ctx.strokeStyle = TRUNK[season];
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.11 * k;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.05);
  ctx.lineTo(x + lean * k, y + 0.62 * k);
  ctx.stroke();
  const top: [number, number] = [x + lean * k, y + 0.55 * k];
  if (season === 'winter') {
    ctx.lineWidth = 0.055 * k;
    ctx.beginPath();
    const snow: Array<[number, number]> = [];
    for (const [turn, long, from] of [[0.95, 0.5, 0], [0.42, 0.58, 0.05], [-0.05, 0.62, 0.05], [-0.5, 0.56, 0.03], [-1, 0.48, -0.08]]) {
      const [fx, fy] = [top[0], top[1] + from * k];
      const [tx, ty] = [fx + Math.sin(turn) * long * k, fy + Math.cos(turn) * long * k];
      ctx.moveTo(fx, fy);
      ctx.lineTo(tx, ty);
      // A twig halfway up each branch.
      const [mx, my] = [(fx + tx) / 2, (fy + ty) / 2];
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.sin(turn + 0.7) * 0.22 * k, my + Math.cos(turn + 0.7) * 0.22 * k);
      snow.push([mx, my + 0.035 * k]);
    }
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const [sx, sy] of snow) disc(ctx, sx, sy, 0.075 * k, 0.035 * k);
    ctx.fill();
    return;
  }
  const [deep, light] = CROWN[season];
  const blobs = [[0, 0.42, 0.36], [-0.3, 0.22, 0.27], [0.3, 0.24, 0.28], [0.02, 0.12, 0.26]];
  for (const [color, shift, size] of [[deep, 0, 1], [light, 0.07, 0.62]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [ox, oy, r] of blobs) disc(ctx, top[0] + (ox - shift) * k, top[1] + (oy + shift) * k, r * size * k);
    ctx.fill();
  }
}

/** Snow on the barn and along the fence. The barn is drawn from the middle of its floor (see backdrop.ts). */
function snowOver(ctx: Ctx, far: Hill, [bx, by]: [number, number], fence: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(bx - 0.63, by + 0.55);
  ctx.lineTo(bx - 0.43, by + 0.87);
  ctx.lineTo(bx, by + 1.06);
  ctx.lineTo(bx + 0.43, by + 0.87);
  ctx.lineTo(bx + 0.63, by + 0.55);
  // Its lower edge hangs down in lobes.
  ctx.quadraticCurveTo(bx + 0.5, by + 0.6, bx + 0.42, by + 0.72);
  ctx.quadraticCurveTo(bx + 0.24, by + 0.72, bx + 0.16, by + 0.87);
  ctx.quadraticCurveTo(bx, by + 0.8, bx - 0.14, by + 0.88);
  ctx.quadraticCurveTo(bx - 0.24, by + 0.7, bx - 0.42, by + 0.72);
  ctx.quadraticCurveTo(bx - 0.5, by + 0.6, bx - 0.63, by + 0.55);
  ctx.closePath();
  ctx.moveTo(bx + 0.94, by + 0.86);
  ctx.arc(bx + 0.77, by + 0.86, 0.18, 0, Math.PI);
  ctx.closePath();
  for (let x = fence; x <= fence + 4.4; x += 0.44) disc(ctx, x, far(x) + 0.27, 0.055, 0.035);
  ctx.fill();
}

const RIM = 0.7;

/** Things on the far hill, once the barn and the fence stand there. */
export function dressFar(ctx: Ctx, season: Season, rnd: () => number, far: Hill, at: { barn: [number, number]; fence: number }): void {
  if (season === 'winter') snowOver(ctx, far, at.barn, at.fence);
  if (season === 'summer') {
    // Rows of wheat, bending with the hill.
    ctx.strokeStyle = 'rgba(200, 178, 84, 0.45)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (const deep of [0.22, 0.42, 0.64, 0.9]) for (let x = 0; x <= BOARD_W; x += 0.25) (x ? ctx.lineTo(x, far(x) - deep) : ctx.moveTo(x, far(x) - deep));
    ctx.stroke();
    // Haze.
    const haze = ctx.createLinearGradient(0, 3.4, 0, 0.8);
    haze.addColorStop(0, 'rgba(255, 240, 190, 0)');
    haze.addColorStop(0.55, 'rgba(255, 240, 190, 0.5)');
    haze.addColorStop(1, 'rgba(255, 240, 190, 0.15)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0.8, BOARD_W, 2.6);
    return;
  }
  // A few trees, clear of the barn and its silo.
  for (let i = 0; i < 6; i++) {
    const x = RIM + ((i + 0.2 + rnd() * 0.6) / 6) * (BOARD_W - 2 * RIM);
    const k = 0.72 + rnd() * 0.4;
    if (x > at.barn[0] - 1.15 && x < at.barn[0] + 1.6) continue;
    tree(ctx, x, far(x), k, season, rnd);
  }
}

/** Things on the near hill. */
export function dressNear(ctx: Ctx, season: Season, rnd: () => number, near: Hill): void {
  /** That many spots across the board, each somewhere on the slope below the ridge. */
  const spots = (n: number, low = 0.12, high = 0.5) =>
    Array.from({ length: n }, (_, i): [number, number] => {
      const x = 0.25 + ((i + 0.15 + rnd() * 0.7) / n) * (BOARD_W - 0.5);
      return [x, near(x) - low - rnd() * (high - low)];
    });
  if (season === 'spring') {
    // Lambs, and flowers in the grass.
    for (const color of ['#fbd3df', '#fff6c9', '#ffffff']) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y] of spots(11, 0.1, 0.8)) if (y > 0.06) disc(ctx, x, y, 0.045);
      ctx.fill();
    }
    for (const [x, y] of spots(3, 0.02, 0.2)) {
      const way = rnd() < 0.5 ? -1 : 1;
      ctx.fillStyle = '#cdbfae';
      ctx.fillRect(x - 0.13, y - 0.1, 0.045, 0.16);
      ctx.fillRect(x + 0.085, y - 0.1, 0.045, 0.16);
      ctx.fillStyle = '#fdfaf2';
      ctx.beginPath();
      disc(ctx, x, y + 0.13, 0.2, 0.13);
      disc(ctx, x - 0.1, y + 0.2, 0.09);
      disc(ctx, x + 0.09, y + 0.2, 0.09);
      ctx.fill();
      ctx.fillStyle = '#d8c8b8';
      ctx.beginPath();
      disc(ctx, x + way * 0.22, y + 0.21, 0.075, 0.06, -way * 0.5);
      ctx.fill();
    }
  } else if (season === 'summer') {
    // Sunflowers along the ridge, all looking the same way.
    for (const [x, y] of spots(9, 0.05, 0.25)) {
      const h = 0.42 + rnd() * 0.22;
      ctx.strokeStyle = '#8fb863';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.moveTo(x, y - 0.1);
      ctx.lineTo(x, y + h);
      ctx.moveTo(x, y + h * 0.4);
      ctx.lineTo(x + 0.13, y + h * 0.55);
      ctx.moveTo(x, y + h * 0.3);
      ctx.lineTo(x - 0.13, y + h * 0.45);
      ctx.stroke();
      ctx.fillStyle = '#f7d870';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        disc(ctx, x + Math.cos(a) * 0.115, y + h + Math.sin(a) * 0.115, 0.075, 0.045, a);
      }
      ctx.fill();
      ctx.fillStyle = '#b98f58';
      ctx.beginPath();
      disc(ctx, x, y + h, 0.08);
      ctx.fill();
    }
  } else if (season === 'autumn') {
    // Stubble in rows, then pumpkins and a sheaf or two.
    ctx.strokeStyle = 'rgba(178, 142, 66, 0.5)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (let row = 0; row < 5; row++) {
      for (let x = 0.1 + (row % 2) * 0.12; x < BOARD_W; x += 0.24) {
        const y = near(x) - 0.12 - row * 0.2;
        if (y < 0.05) continue;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.02, y + 0.09);
      }
    }
    ctx.stroke();
    for (const [x, y] of spots(2, 0.05, 0.15)) sheaf(ctx, x, y);
    for (const [x, y] of spots(4, 0.2, 0.55)) if (y > 0.05) pumpkin(ctx, x, y, 0.17 + rnd() * 0.07);
  } else {
    // Drifts: a soft blue shade below each swell, and grass that sticks out.
    ctx.fillStyle = 'rgba(178, 202, 220, 0.4)';
    ctx.beginPath();
    for (const [x, y] of spots(5, 0.15, 0.6)) disc(ctx, x, y, 0.5 + rnd() * 0.4, 0.045);
    ctx.fill();
    ctx.strokeStyle = 'rgba(164, 158, 134, 0.65)';
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    for (const [x, y] of spots(6, 0.1, 0.5)) {
      for (const lean of [-0.07, 0, 0.06]) {
        ctx.moveTo(x + lean * 0.4, y);
        ctx.lineTo(x + lean, y + 0.15);
      }
    }
    ctx.stroke();
  }
}

/** Stalks bound in the middle, standing on end. */
function sheaf(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = '#e8c777';
  ctx.beginPath();
  ctx.moveTo(x - 0.15, y - 0.05);
  ctx.quadraticCurveTo(x, y + 0.22, x - 0.22, y + 0.52);
  ctx.quadraticCurveTo(x, y + 0.62, x + 0.22, y + 0.52);
  ctx.quadraticCurveTo(x, y + 0.22, x + 0.15, y - 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c79c56';
  ctx.fillRect(x - 0.085, y + 0.19, 0.17, 0.045);
}

function pumpkin(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = '#a5a060';
  ctx.fillRect(x - 0.02, y + r * 1.2, 0.045, 0.1);
  ctx.fillStyle = '#e8a76b';
  ctx.beginPath();
  disc(ctx, x - r * 0.5, y + r * 0.7, r * 0.62, r * 0.68);
  disc(ctx, x + r * 0.5, y + r * 0.7, r * 0.62, r * 0.68);
  ctx.fill();
  ctx.fillStyle = '#f1bb85';
  ctx.beginPath();
  disc(ctx, x, y + r * 0.7, r * 0.42, r * 0.74);
  ctx.fill();
}

/** Bits in the band of grass under the board. They stay below its edge, where things come to rest. */
export function dressFloor(ctx: Ctx, season: Season, rnd: () => number): void {
  const colors = { spring: ['#ffffff', '#fbd3df', '#fff3b0'], summer: ['#f7d870'], autumn: ['#d9843f', '#e8b04f', '#b5582f'], winter: ['#ffffff'] }[season];
  for (const color of colors) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) disc(ctx, rnd() * BOARD_W, -0.09 - rnd() * 0.08, season === 'winter' ? 0.07 : 0.045, 0.026, rnd() * 0.8 - 0.4);
    ctx.fill();
  }
}

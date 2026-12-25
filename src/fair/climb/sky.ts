import { FLOOR_BAND, TAU, toWorldSpace, type View } from '../../game/render/theme';
import { BOARD_H, BOARD_W, type Vec } from '../../game/types';

/**
 * What is behind the climb: the farmyard, treetops, clouds, the evening and then the stars. It has no end, so it can't be
 * painted whole like a level's backdrop. It hangs behind the live layer in a few strips that move along with the view, and
 * one that has gone out at the bottom is painted again and hung on top. So most frames paint nothing at all.
 *
 * As in the levels it is pale and without outlines, because nothing in it is solid.
 */

/** Height of a strip in metres, near enough. The next one is ready before it is seen. */
const STRIP = 5;
/** Every ten metres are marked on the wall. */
const MARK = 10;

const SKY: Array<[height: number, color: Vec3]> = [
  [-1, [230, 245, 238]],
  [6, [197, 232, 244]],
  [16, [150, 209, 237]],
  [45, [109, 189, 230]],
  [78, [124, 182, 224]],
  [87, [214, 206, 220]],
  [97, [245, 203, 160]],
  [110, [236, 152, 134]],
  [126, [176, 112, 156]],
  [146, [92, 84, 153]],
  [172, [46, 50, 114]],
  [215, [26, 28, 75]],
  [320, [16, 18, 47]],
];
type Vec3 = [number, number, number];

function skyAt(y: number): string {
  const i = SKY.findIndex(([h]) => h >= y);
  if (i === 0) return `rgb(${SKY[0][1].join()})`;
  if (i < 0) return `rgb(${SKY[SKY.length - 1][1].join()})`;
  const [[h0, a], [h1, b]] = [SKY[i - 1], SKY[i]];
  return `rgb(${a.map((v, k) => Math.round(v + ((b[k] - v) * (y - h0)) / (h1 - h0))).join()})`;
}

/** The same every time for the same numbers. */
const chance = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

type Ctx = CanvasRenderingContext2D;

/** The part of the sky from one height to another. The context is in metres. */
export function paintSky(ctx: Ctx, from: number, to: number): void {
  const sky = ctx.createLinearGradient(0, from, 0, to);
  const at = (y: number) => sky.addColorStop((y - from) / (to - from), skyAt(y));
  at(from);
  for (const [h] of SKY) if (h > from && h < to) at(h);
  at(to);
  ctx.fillStyle = sky;
  ctx.fillRect(0, from, BOARD_W, to - from);

  if (to > 118) paintStars(ctx, from, to);
  for (const { y, tall, paint } of SIGHTS) {
    if (y + tall < from || y - tall > to) continue;
    ctx.save();
    paint(ctx, y);
    ctx.restore();
  }
  paintClouds(ctx, from, to);
  if (from < 16) paintYardBelow(ctx);
  paintMarks(ctx, from, to);
}

const disc = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
};

function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string): void {
  const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  halo.addColorStop(0, `rgba(${rgb}, 0.7)`);
  halo.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function paintStars(ctx: Ctx, from: number, to: number): void {
  for (let row = Math.floor(from); row <= to; row++) {
    // The first few come out in the evening.
    const many = 1 + Math.round(5 * Math.min(1, Math.max(0, (row - 125) / 70)));
    for (let i = 0; i < many; i++) {
      const size = chance(row * 9 + i, 3);
      ctx.globalAlpha = (0.35 + 0.6 * chance(row * 9 + i, 4)) * Math.min(1, Math.max(0, (row - 112) / 40));
      disc(ctx, chance(row * 9 + i, 1) * BOARD_W, row + chance(row * 9 + i, 2), 0.02 + 0.045 * size * size, '#fff6dc');
    }
  }
  ctx.globalAlpha = 1;
}

/** One cloud every few metres, fewer near the ground and none among the stars. */
function paintClouds(ctx: Ctx, from: number, to: number): void {
  const EVERY = 3.4;
  for (let i = Math.floor(from / EVERY) - 1; i <= Math.ceil(to / EVERY) + 1; i++) {
    const y = (i + 0.5 + 0.6 * chance(i, 11)) * EVERY;
    if (y < 14 || y > 150 || chance(i, 12) < 0.25) continue;
    const thick = y > 36 && y < 70;
    const k = (thick ? 1.4 : 0.8) + 0.8 * chance(i, 13);
    const x = chance(i, 14) * BOARD_W;
    const low = y > 88;
    ctx.fillStyle = low ? `rgba(255, 226, 214, ${0.55 * Math.min(1, (152 - y) / 40)})` : `rgba(255, 255, 255, ${thick ? 0.7 : 0.8})`;
    ctx.beginPath();
    for (const [ox, oy, rx, ry] of [
      [0, 0, 1.05, 0.3],
      [-0.42, 0.2, 0.46, 0.34],
      [0.16, 0.34, 0.56, 0.42],
      [0.62, 0.14, 0.4, 0.27],
    ]) {
      ctx.moveTo(x + (ox + rx) * k, y + oy * k);
      ctx.ellipse(x + ox * k, y + oy * k, rx * k, ry * k, 0, 0, TAU);
    }
    ctx.fill();
  }
}

/** Things to see on the way up. Each is at least twice as far from the next as it is tall. */
const SIGHTS: Array<{ y: number; tall: number; paint: (ctx: Ctx, y: number) => void }> = [
  { y: 27, tall: 3, paint: paintKite },
  { y: 37, tall: 2, paint: (ctx, y) => paintGeese(ctx, 6, y) },
  { y: 62, tall: 3, paint: paintBalloon },
  {
    y: 101,
    tall: 6,
    paint: (ctx, y) => {
      glow(ctx, 6.8, y, 5, '255, 236, 190');
      disc(ctx, 6.8, y, 1.7, '#fff0c4');
    },
  },
  { y: 119, tall: 2, paint: (ctx, y) => paintGeese(ctx, 3.4, y) },
  { y: 158, tall: 4, paint: paintMoon },
  { y: 196, tall: 4, paint: paintHenStars },
  ...Array.from({ length: 90 }, (_, i) => ({ y: 224 + i * 27, tall: 4, paint: [paintPlanet, paintComet, paintHenStars, paintRings][i % 4] })),
];

function paintKite(ctx: Ctx, y: number): void {
  ctx.translate(7.6, y);
  ctx.rotate(-0.35);
  for (const [pts, color] of [
    [[[0, 1.1], [-0.75, 0.15], [0, 0.15]], '#e79a8c'],
    [[[0, 1.1], [0.75, 0.15], [0, 0.15]], '#f3d38a'],
    [[[0, -1.2], [-0.75, 0.15], [0, 0.15]], '#f3d38a'],
    [[[0, -1.2], [0.75, 0.15], [0, 0.15]], '#e79a8c'],
  ] as Array<[Vec[], string]>) {
    ctx.beginPath();
    pts.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0, -1.2);
  ctx.bezierCurveTo(0.5, -1.7, -0.6, -2.1, 0, -2.7);
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.9)';
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

function paintGeese(ctx: Ctx, x: number, y: number): void {
  ctx.strokeStyle = 'rgba(58, 70, 84, 0.4)';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    const gx = x + i * 0.62;
    const gy = y - Math.abs(i) * 0.34;
    ctx.moveTo(gx - 0.24, gy + 0.12);
    ctx.quadraticCurveTo(gx - 0.08, gy + 0.14, gx, gy);
    ctx.quadraticCurveTo(gx + 0.08, gy + 0.14, gx + 0.24, gy + 0.12);
  }
  ctx.stroke();
}

function paintBalloon(ctx: Ctx, y: number): void {
  ctx.translate(2.3, y);
  ctx.beginPath();
  ctx.moveTo(-0.32, -1.5);
  ctx.lineTo(-0.5, -0.75);
  ctx.moveTo(0.32, -1.5);
  ctx.lineTo(0.5, -0.75);
  ctx.strokeStyle = 'rgba(120, 84, 60, 0.55)';
  ctx.lineWidth = 0.04;
  ctx.stroke();
  ctx.fillStyle = '#c99a6a';
  ctx.fillRect(-0.36, -2, 0.72, 0.5);
  const bag = () => {
    ctx.beginPath();
    ctx.moveTo(-0.5, -0.8);
    ctx.bezierCurveTo(-2, 0.4, -1.4, 2.1, 0, 2.1);
    ctx.bezierCurveTo(1.4, 2.1, 2, 0.4, 0.5, -0.8);
    ctx.closePath();
  };
  bag();
  ctx.fillStyle = '#f2b0a2';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#fbe9c8';
  ctx.beginPath();
  ctx.ellipse(0, 0.6, 0.38, 1.8, 0, 0, TAU);
  ctx.rect(-1.25, -1, 0.42, 3.4);
  ctx.rect(0.83, -1, 0.42, 3.4);
  ctx.fill();
}

/** The cow has done it. */
function paintMoon(ctx: Ctx, y: number): void {
  const x = 3.2;
  glow(ctx, x, y, 3.6, '255, 246, 214');
  disc(ctx, x, y, 1.35, '#fdf3d2');
  disc(ctx, x - 0.45, y + 0.35, 0.28, '#efe0b4');
  disc(ctx, x + 0.4, y - 0.4, 0.2, '#efe0b4');
  disc(ctx, x + 0.25, y + 0.65, 0.13, '#efe0b4');
  ctx.translate(x + 0.5, y + 2.3);
  ctx.rotate(-0.28);
  ctx.fillStyle = 'rgba(255, 246, 227, 0.85)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.72, 0.34, 0, 0, TAU);
  ctx.ellipse(0.82, 0.2, 0.27, 0.17, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 246, 227, 0.85)';
  ctx.lineWidth = 0.11;
  ctx.beginPath();
  for (const [a, b, c, d] of [[-0.55, -0.2, -0.95, -0.5], [-0.4, -0.25, -0.75, -0.65], [0.4, -0.25, 0.8, -0.45], [0.5, -0.15, 0.95, -0.25]]) {
    ctx.moveTo(a, b);
    ctx.lineTo(c, d);
  }
  ctx.stroke();
  disc(ctx, -0.25, 0.08, 0.17, '#5a4f86');
  disc(ctx, 0.25, -0.05, 0.13, '#5a4f86');
}

/** A constellation that only hens know. */
function paintHenStars(ctx: Ctx, y: number): void {
  ctx.translate(6.4, y);
  const pts: Vec[] = [[1.9, 0.5], [1.2, 0.8], [1.1, 1.5], [0.6, 1.7], [0.2, 1.1], [-0.6, 0.5], [-1.7, 1.2], [-1.9, 0.2], [-1, -0.9], [0.2, -1.1], [1, -0.4], [1.2, 0.8]];
  ctx.beginPath();
  pts.forEach(([px, py]) => ctx.lineTo(px, py));
  ctx.strokeStyle = 'rgba(214, 220, 255, 0.28)';
  ctx.lineWidth = 0.045;
  ctx.stroke();
  for (const [px, py] of pts) disc(ctx, px, py, 0.075, 'rgba(255, 246, 220, 0.9)');
  disc(ctx, 0.85, 1.25, 0.05, 'rgba(255, 246, 220, 0.9)');
}

function paintPlanet(ctx: Ctx, y: number): void {
  ctx.translate(2.8, y);
  ctx.beginPath();
  ctx.arc(0, 0, 1.3, 0, TAU);
  ctx.fillStyle = '#5a86a8';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#7db0a4';
  for (const [px, py, rx, ry] of [[-0.6, 0.5, 0.7, 0.4], [0.7, -0.3, 0.6, 0.35], [-0.5, -0.8, 0.5, 0.25]]) {
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0.4, 0, TAU);
    ctx.fill();
  }
}

function paintComet(ctx: Ctx, y: number): void {
  ctx.translate(7, y);
  ctx.rotate(0.5);
  const tail = ctx.createLinearGradient(0, 0, -4, 0);
  tail.addColorStop(0, 'rgba(200, 226, 255, 0.55)');
  tail.addColorStop(1, 'rgba(200, 226, 255, 0)');
  ctx.beginPath();
  ctx.moveTo(0, 0.28);
  ctx.lineTo(-4, 0.7);
  ctx.lineTo(-4, -0.3);
  ctx.lineTo(0, -0.28);
  ctx.fillStyle = tail;
  ctx.fill();
  disc(ctx, 0, 0, 0.3, '#eaf4ff');
}

function paintRings(ctx: Ctx, y: number): void {
  ctx.translate(7.2, y);
  ctx.rotate(-0.35);
  disc(ctx, 0, 0, 1.05, '#c99572');
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.9, 0.42, 0, Math.PI, TAU);
  ctx.strokeStyle = 'rgba(244, 214, 170, 0.75)';
  ctx.lineWidth = 0.2;
  ctx.stroke();
}

/** Two ranges of hills, the barn close by with its roof high up, trees as tall as it, and the grass. */
function paintYardBelow(ctx: Ctx): void {
  const hill = (height: (x: number) => number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, -FLOOR_BAND);
    for (let x = 0; x <= BOARD_W + 0.01; x += 0.2) ctx.lineTo(x, height(x));
    ctx.lineTo(BOARD_W, -FLOOR_BAND);
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill((x) => 2.6 + 0.6 * Math.sin(x * 0.6 + 1) + 0.2 * Math.sin(x * 1.3), '#c2e2b4');

  // Trees behind the barn and beside it.
  for (const [x, y, k] of [[0.4, 9.6, 1.5], [2.4, 6.6, 1.15]]) {
    ctx.fillStyle = '#c3a78c';
    ctx.fillRect(x - 0.16 * k, 0, 0.32 * k, y);
    ctx.beginPath();
    for (const [ox, oy, r] of [[0, 0.8, 1.15], [-0.75, -0.1, 0.9], [0.75, -0.1, 0.95], [0, -0.7, 1]]) {
      ctx.moveTo(x + (ox + r) * k, y + oy * k);
      ctx.arc(x + ox * k, y + oy * k, r * k, 0, TAU);
    }
    ctx.fillStyle = k > 1.3 ? '#a9d596' : '#b6dca4';
    ctx.fill();
  }

  // The barn. Its ridge is at 11 m, and the weathercock on it looks out for her.
  const [left, right] = [4.4, 9.8];
  const mid = (left + right) / 2;
  ctx.fillStyle = '#e8b3a6';
  ctx.beginPath();
  ctx.moveTo(left, 0);
  for (const [x, y] of [[left, 6.6], [left + 0.9, 9], [mid, 10.6], [right - 0.9, 9], [right, 6.6], [right, 0]]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 128, 114, 0.35)';
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  for (let x = left + 0.45; x < right; x += 0.45) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 6.6);
  }
  ctx.stroke();
  ctx.strokeStyle = '#c98679';
  ctx.lineWidth = 0.42;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left - 0.35, 6.1);
  for (const [x, y] of [[left + 0.75, 9.1], [mid, 10.85], [right - 0.75, 9.1], [right + 0.35, 6.1]]) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.strokeStyle = '#f8eedd';
  ctx.lineWidth = 0.13;
  // Loft hatch and doors, both with a cross on them.
  for (const [x, y, w, h] of [[mid - 0.7, 7, 1.4, 1.3], [mid - 1.5, 0, 1.5, 3.4], [mid, 0, 1.5, 3.4]]) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  }
  ctx.strokeStyle = '#a98f86';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.moveTo(mid, 11);
  ctx.lineTo(mid, 12.6);
  ctx.moveTo(mid - 0.75, 12);
  ctx.lineTo(mid + 0.75, 12);
  ctx.lineTo(mid + 0.5, 12.2);
  ctx.moveTo(mid + 0.75, 12);
  ctx.lineTo(mid + 0.5, 11.8);
  ctx.stroke();
  ctx.fillStyle = '#a98f86';
  ctx.beginPath();
  ctx.ellipse(mid, 12.75, 0.42, 0.26, 0, 0, TAU);
  ctx.ellipse(mid + 0.36, 13.05, 0.18, 0.18, 0, 0, TAU);
  ctx.moveTo(mid - 0.3, 12.7);
  ctx.lineTo(mid - 0.85, 13.25);
  ctx.lineTo(mid - 0.5, 12.6);
  ctx.fill();

  hill((x) => 0.8 + 0.3 * Math.sin(x * 0.8 + 2) + 0.12 * Math.sin(x * 1.9), '#a3d389');

  ctx.fillStyle = '#7a4a2b';
  ctx.fillRect(0, -FLOOR_BAND - 0.1, BOARD_W, FLOOR_BAND + 0.1);
  ctx.fillStyle = '#58a546';
  ctx.fillRect(0, -0.13, BOARD_W, 0.13);
  ctx.beginPath();
  for (let x = 0; x < BOARD_W + 0.2; x += 0.17) {
    ctx.moveTo(x + 0.1, -0.13);
    ctx.arc(x, -0.13, 0.1, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = '#80ca62';
  ctx.fillRect(0, -0.04, BOARD_W, 0.04);
}

/** Words on the board, `size` metres tall, by the left or right end of their base line. */
export function write(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left'): void {
  ctx.save();
  ctx.translate(x, y);
  // Letters are made for y pointing down, and for sizes that aren't fractions.
  ctx.scale(size / 32, -size / 32);
  ctx.font = `600 32px 'Fredoka Variable', system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function paintMarks(ctx: Ctx, from: number, to: number): void {
  for (let y = Math.max(MARK, Math.ceil((from - 1) / MARK) * MARK); y <= to; y += MARK) {
    const color = y > 120 ? 'rgba(255, 246, 227, 0.75)' : 'rgba(43, 40, 60, 0.55)';
    ctx.fillStyle = color;
    ctx.fillRect(0, y - 0.03, 0.7, 0.06);
    write(ctx, `${y} m`, 0.12, y + 0.13, 0.42, color);
  }
}

/** The strips the sky is made of. */
export class Sky {
  private readonly strips: Array<{ canvas: HTMLCanvasElement; n: number }>;
  /** Height of a strip in metres. */
  private readonly tall: number;

  constructor(
    host: HTMLElement,
    private readonly view: View,
    /** Pixels of the device in one of the page. */
    private readonly dpr: number,
  ) {
    // Whole pixels, or there would be seams between them.
    const height = Math.round(STRIP * view.scale);
    this.tall = height / view.scale;
    const n = Math.ceil((BOARD_H + FLOOR_BAND) / this.tall) + 2;
    this.strips = Array.from({ length: n }, () => {
      const canvas = document.createElement('canvas');
      canvas.width = view.width;
      canvas.height = height;
      canvas.className = 'climb-strip';
      canvas.style.height = `${height / dpr}px`;
      return { canvas, n: -1 };
    });
    host.replaceChildren(...this.strips.map((s) => s.canvas));
  }

  /** Show the sky as it is with the bottom of the view this far up. Paints one new strip at the most, but for the first time. */
  show(low: number): void {
    const { strips, tall, view } = this;
    const first = Math.floor(low / tall);
    for (let n = first; n < first + strips.length; n++) {
      const strip = strips[n % strips.length];
      const bottom = n * tall - FLOOR_BAND;
      if (strip.n !== n) {
        strip.n = n;
        const ctx = strip.canvas.getContext('2d', { alpha: false })!;
        toWorldSpace(ctx, { ...view, top: bottom + tall });
        paintSky(ctx, bottom, bottom + tall);
      }
      strip.canvas.style.transform = `translateY(${Math.round((low + BOARD_H - bottom - tall) * view.scale) / this.dpr}px)`;
    }
  }
}

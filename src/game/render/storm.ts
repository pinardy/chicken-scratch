import type { Game } from '../engine';
import { BADGE, badgeAt, type Storm } from '../storm';
import { birdOf } from '../fire';
import { BOARD_H, BOARD_W, type PieceDef, type Vec } from '../types';
import { FLOOR_BAND, P, TAU, trace, type Overlay } from './theme';

/**
 * A thunderstorm: a bank of paper clouds and rain on the backdrop, and in front of everything what the player has to go by. That is
 * a mark on whatever will be struck next, a dotted path down to it from the clouds, and a badge with the seconds to go. The spark on the
 * mark grows as the strike comes near, and the number in the badge says the same without any colour or movement.
 *
 * Each bolt comes with one soft flash, which fades and never flickers. There is none for people who prefer less motion.
 */
const S = {
  veil: 'rgba(104, 112, 132, 0.48)',
  dim: 'rgb(214, 220, 232)',
  clouds: ['#8391a6', '#6d7c93', '#5a6880'],
  cloudShade: 'rgba(38, 44, 62, 0.28)',
  rain: 'rgba(236, 243, 250, 0.4)',
  dark: '#3b2f63',
  halo: 'rgba(255, 250, 240, 0.85)',
  sheet: '#fff8dc',
  rim: '#6a4fb0',
  bolt: '#ffd84a',
  boltLight: '#fffbe6',
  boltEdge: '#4a3a7a',
  warn: '#c8321f',
  iron: '#4b5661',
  ironLight: '#9aa6b0',
  ironEdge: '#1d242a',
  copper: '#d88a4e',
  copperEdge: '#7a3d1c',
};

/** How far the lower edge of the clouds is from the top of the board (m). Bolts come out of there. */
const BANK = 0.9;
/** The most that a flash brightens the board. */
const FLASH = 0.2;

type Ctx = CanvasRenderingContext2D;

/** A number from 0 to 1 that always goes with i. */
const some = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** On the backdrop, over whatever sky there is: it all goes grey, with clouds along the top and rain on the hills. */
export function paintStormSky(ctx: Ctx, height: number): void {
  ctx.save();
  ctx.fillStyle = S.veil;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = S.dim;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);
  ctx.restore();

  ctx.beginPath();
  for (let i = 0; i < height * 5; i++) {
    const [x, y, l] = [some(i, 1) * BOARD_W, some(i, 2) * (height - 1.6), 0.2 + 0.25 * some(i, 3)];
    ctx.moveTo(x, y);
    ctx.lineTo(x + l * 0.28, y + l);
  }
  ctx.strokeStyle = S.rain;
  ctx.lineWidth = 0.028;
  ctx.stroke();

  // Three sheets, the nearest and darkest one last. Each throws a shadow on the one behind.
  S.clouds.forEach((color, layer) => {
    const edge = height - (2 - layer) * 0.42 - BANK + 0.2;
    const sheet = (shift: number) => {
      ctx.beginPath();
      ctx.rect(0, edge - shift, BOARD_W, 4);
      for (let i = 0, x = -0.4 + 0.3 * layer; x < BOARD_W + 0.8; i++) {
        const r = 0.42 + 0.34 * some(i, 7 + layer);
        ctx.moveTo(x + r, edge - shift);
        ctx.ellipse(x, edge - shift, r, r * 0.62, 0, 0, TAU);
        x += r * 1.25;
      }
      ctx.fill();
    };
    ctx.fillStyle = S.cloudShade;
    sheet(0.08);
    ctx.fillStyle = color;
    sheet(0);
  });
}

/** Over everything: the flash, what will be struck, when, and the bolt. */
export function paintStorm(ctx: Ctx, game: Game, { clock, low = 0 }: Overlay): void {
  const { storm } = game;
  if (!storm) return;
  const still = clock === 0;
  const top = low + BOARD_H;
  const t = storm.flash;
  if (t !== null && !still) {
    // Up within a few frames, and then slowly down again.
    ctx.fillStyle = `rgba(255, 252, 236, ${FLASH * Math.min(1, t * 8) * (1 - t) ** 2})`;
    ctx.fillRect(0, low - FLOOR_BAND, BOARD_W, BOARD_H + FLOOR_BAND);
  }
  if (t !== null) paintBolt(ctx, storm.bolt!.at, storm.bolt!.step, Math.max(top - BANK, Math.min(game.height - BANK, top)), Math.min(1, (1 - t) * 1.8));
  if (game.status === 'ready' || game.status === 'running') paintNext(ctx, game, storm, still, low);
}

function paintNext(ctx: Ctx, game: Game, storm: Storm, still: boolean, low: number): void {
  const { peak } = storm;
  if (!peak) return;
  const [x, y] = peak.at;
  const { left, of } = storm.wait;
  const near = 1 - left / of;
  const top = low + BOARD_H;
  const [bx, by] = badgeAt(peak.at, low);

  // How high anything has to be to take its place.
  dots(ctx, [[0.1, y], [BOARD_W, y]], 0.34, 0.032);
  // The way down from the clouds. If the badge had to make room at the top, there is none to speak of.
  if (storm.flash === null && bx === x && by > y && by + BADGE < top - BANK) dots(ctx, [[x, by + BADGE + 0.1], [x, top - BANK]], 0.24, 0.05);

  if (y > low && y < top) {
    const shake = still || game.status !== 'running' || left > 60 ? 0 : 0.25 * Math.sin(storm.steps * 0.9);
    spark(ctx, x, y, 0.2 + 0.2 * near, shake);
  }

  ctx.save();
  ctx.translate(bx, by);
  disc(ctx, 0.05, -0.05, BADGE, 'rgba(43, 26, 18, 0.25)');
  disc(ctx, 0, 0, BADGE, S.sheet);
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  // The rim runs out as the seconds do.
  ctx.beginPath();
  ctx.arc(0, 0, BADGE - 0.075, Math.PI / 2, Math.PI / 2 + TAU * (left / of));
  ctx.strokeStyle = S.rim;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.save();
  ctx.translate(-0.17, 0);
  ctx.scale(0.8, 0.8);
  glyph(ctx);
  ctx.restore();
  const secs = String(Math.ceil(left / 60 - 1e-6));
  write(ctx, secs, secs.length > 1 ? 0.3 : 0.4, 0.13);
  if (y > top || y < low) {
    ctx.beginPath();
    const way = y > top ? 1 : -1;
    trace(ctx, [[-0.13, way * 0.27], [0.13, way * 0.27], [0, way * 0.4]]);
    ctx.fillStyle = S.dark;
    ctx.fill();
  }
  if (peak.def && birdOf(peak.def)) {
    // A bird is next.
    disc(ctx, 0.33, 0.33, 0.2, S.warn);
    ctx.strokeStyle = S.sheet;
    ctx.lineWidth = 0.045;
    ctx.stroke();
    ctx.translate(0.2, 0.33);
    write(ctx, '!', 0.34, 0.13, '#ffffff');
  }
  ctx.restore();
}

/** Round dots with a pale halo, so that they can be seen on the sky and the hills alike. */
function dots(ctx: Ctx, [[x0, y0], [x1, y1]]: [Vec, Vec], gap: number, r: number): void {
  const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / gap);
  if (n < 1) return;
  for (const [size, color] of [[r + 0.022, S.halo], [r, S.rim]] as const) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
      ctx.moveTo(x + size, y);
      ctx.arc(x, y, size, 0, TAU);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** A jagged paper star on the very spot. */
function spark(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const points = Array.from({ length: 12 }, (_, i): Vec => {
    const far = r * (i % 2 ? 0.45 : i % 4 ? 0.8 : 1.15);
    return [Math.sin((i * TAU) / 12) * far, Math.cos((i * TAU) / 12) * far];
  });
  ctx.beginPath();
  trace(ctx, points);
  ctx.strokeStyle = S.boltEdge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = S.bolt;
  ctx.fill();
  disc(ctx, 0, 0, r * 0.32, S.boltLight);
  ctx.restore();
}

/** The flash of lightning on the badge. */
function glyph(ctx: Ctx): void {
  ctx.beginPath();
  trace(ctx, [[0.06, 0.24], [-0.13, -0.03], [-0.02, -0.03], [-0.07, -0.24], [0.13, 0.05], [0.02, 0.05]]);
  ctx.strokeStyle = S.boltEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.fillStyle = S.bolt;
  ctx.fill();
}

/** From the clouds down to the spot. Its zigzag goes with the step it struck at, so it is the same in a replay. */
function paintBolt(ctx: Ctx, [x, y]: Vec, step: number, from: number, alpha: number): void {
  const start: Vec = [Math.min(BOARD_W - 0.6, Math.max(0.6, x + (some(step, 1) - 0.5) * 2.4)), Math.max(from, y + 0.6)];
  const long = start[1] - y;
  const n = Math.max(2, Math.round(long / 0.75));
  const path = Array.from({ length: n + 1 }, (_, i): Vec => {
    const s = i / n;
    const off = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * (0.14 + 0.3 * some(step, i + 2));
    return [start[0] + (x - start[0]) * s + off, start[1] - long * s];
  });
  const lines: Vec[][] = [path];
  // A fork or two that come to nothing.
  for (const i of [Math.floor(n * 0.3), Math.floor(n * 0.6)]) {
    if (i < 1 || long < 2.5) continue;
    const [px, py] = path[i];
    const side = path[i][0] > path[i + 1][0] ? 1 : -1;
    lines.push([path[i], [px + side * 0.4, py - 0.35], [px + side * 0.5, py - 0.7], [px + side * 0.85, py - 1]]);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'miter';
  for (const [width, color] of [[0.27, S.boltEdge], [0.19, S.bolt], [0.08, S.boltLight]] as const) {
    lines.forEach((line, k) => {
      ctx.beginPath();
      line.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.strokeStyle = color;
      ctx.lineWidth = width * (k ? 0.6 : 1);
      ctx.stroke();
    });
  }
  ctx.lineJoin = 'round';
  spark(ctx, x, y, 0.5, some(step, 40));
  ctx.restore();
}

/** An iron rod with a copper ball on top and rings round it, all inside its box. The silhouette is the current path. */
export function paintRod(ctx: Ctx, { shape }: PieceDef): string {
  if (shape.kind !== 'box') return S.ironEdge;
  const { w, h } = shape;
  ctx.fillStyle = S.iron;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = S.ironLight;
  ctx.fillRect(-w * 0.28, -h / 2, w * 0.2, h);
  // The top is copper, and so is a band every metre: nothing else on the farm looks like that.
  const cap = Math.min(0.5, h * 0.3);
  ctx.fillStyle = S.copper;
  ctx.fillRect(-w / 2, h / 2 - cap, w, cap);
  for (let y = h / 2 - cap - 0.55; y > -h / 2 + 0.2; y -= 0.55) ctx.fillRect(-w / 2, y, w, 0.12);
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2 - cap);
  ctx.lineTo(w / 2, h / 2 - cap);
  ctx.strokeStyle = S.copperEdge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  return S.ironEdge;
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function write(ctx: Ctx, text: string, size: number, x: number, fill: string = P.eye): void {
  ctx.save();
  ctx.translate(x, 0);
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(size, -size);
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0.05);
  ctx.restore();
}

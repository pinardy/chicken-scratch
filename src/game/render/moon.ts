import type { Game, Pose } from '../engine';
import { currentOutfit } from '../flock';
import { BOARD_H, BOARD_W, type PieceDef, type Vec } from '../types';
import { disc } from './dusk';
import { FLOOR_BAND, P, TAU } from './theme';

/**
 * The farm on the moon: dusty hills with craters, the barn under a dome of glass, and the earth in the sky. Like the farmyard it
 * has no outlines, as nothing in it is solid. The sky is dark enough for stars, and light enough for wood and iron to stand out.
 */
type Ctx = CanvasRenderingContext2D;

const M = {
  skyTop: '#343c80',
  skyMid: '#625cab',
  skyLow: '#b79fd2',
  star: '#fff6d6',
  hillFar: '#c9c1da',
  hillNear: '#ded8e8',
  pit: '#b4aac9',
  pitNear: '#c8c0d8',
  rim: '#efebf5',
  barn: '#d98b86',
  barnRoof: '#a8646b',
  trim: '#f6ecd9',
  silo: '#e9e5ee',
  glass: 'rgba(214, 238, 255, 0.28)',
  glassEdge: 'rgba(244, 251, 255, 0.85)',
  fence: 'rgba(255, 253, 248, 0.9)',
  dust: '#a79dbd',
  dustLight: '#d5cee2',
  rock: '#7d7497',
  rockDark: '#6a6284',
  sea: '#5aa9dc',
  land: '#8ccf86',
  cloud: 'rgba(255, 255, 255, 0.85)',
};

/** Chicken wire has to be pale here to be seen. */
export const MOON_WIRE = { wire: 'rgba(236, 238, 255, 0.5)', tint: 'rgba(28, 28, 66, 0.22)', edge: 'rgba(240, 242, 255, 0.9)' };

const EARTH_R = 0.95;

/** `at` is where the farm has its sun. */
export function paintEarth(ctx: Ctx, [x, y]: Vec): void {
  const halo = ctx.createRadialGradient(x, y, EARTH_R * 0.8, x, y, EARTH_R * 2.3);
  halo.addColorStop(0, 'rgba(176, 216, 255, 0.4)');
  halo.addColorStop(1, 'rgba(176, 216, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 2.4, y - 2.4, 4.8, 4.8);
  ctx.save();
  disc(ctx, x, y, EARTH_R, M.sea);
  ctx.clip();
  const blob = (fill: string, parts: number[][]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [dx, dy, rx, ry, turn] of parts) {
      ctx.moveTo(x + dx + rx * Math.cos(turn), y + dy + rx * Math.sin(turn));
      ctx.ellipse(x + dx, y + dy, rx, ry, turn, 0, TAU);
    }
    ctx.fill();
  };
  blob(M.land, [[-0.42, 0.34, 0.4, 0.26, 0.5], [-0.2, 0.08, 0.17, 0.2, 0], [-0.12, -0.42, 0.22, 0.36, 0.25], [0.6, 0.34, 0.34, 0.3, 0.2], [0.68, -0.16, 0.24, 0.36, -0.2]]);
  blob(M.cloud, [[-0.1, 0.62, 0.42, 0.07, 0.1], [0.34, 0.04, 0.38, 0.065, -0.12], [-0.55, -0.16, 0.34, 0.06, 0.12], [0.24, -0.62, 0.36, 0.07, 0.1]]);
  // Its night side.
  ctx.beginPath();
  ctx.arc(x, y, EARTH_R * 1.02, 0, TAU);
  ctx.arc(x - 0.3, y + 0.22, EARTH_R * 1.04, 0, TAU, true);
  ctx.fillStyle = 'rgba(30, 30, 84, 0.42)';
  ctx.fill();
  ctx.restore();
}

/** Everything behind the board. `rnd` is this level's own, and `sun` where the farm has its sun. */
export function paintMoonFarm(ctx: Ctx, rnd: () => number, height: number, sun: Vec): void {
  const sky = ctx.createLinearGradient(0, height, 0, 0);
  sky.addColorStop(0, M.skyTop);
  sky.addColorStop(0.62, M.skyMid);
  sky.addColorStop(1, M.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);

  for (let i = 0; i < Math.round(height * 5); i++) {
    const [x, y] = [rnd() * BOARD_W, 2.6 + rnd() * (height - 2.7)];
    const r = 0.018 + 0.022 * rnd() ** 3;
    ctx.globalAlpha = Math.min(1, 0.35 + (y / height) * 0.65);
    disc(ctx, x, y, r, M.star);
  }
  ctx.globalAlpha = 1;
  // A few with rays.
  ctx.fillStyle = M.star;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const [x, y, k] = [((i + 0.2 + rnd() * 0.6) / 5) * BOARD_W, 6 + rnd() * (height - 6.5), 0.09 + rnd() * 0.06];
    ctx.moveTo(x, y + k);
    for (const [dx, dy] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) ctx.quadraticCurveTo(x, y, x + dx * k, y + dy * k);
  }
  ctx.fill();
  paintEarth(ctx, sun);

  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  const far = (x: number) => 1.85 + 0.5 * Math.sin(x * 0.5 + ph[0]) + 0.16 * Math.sin(x * 1.3 + ph[1]);
  const near = (x: number) => 0.9 + 0.32 * Math.sin(x * 0.7 + ph[2]) + 0.12 * Math.sin(x * 1.9 + ph[0]);
  const hill = (f: (x: number) => number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, -FLOOR_BAND);
    for (let x = 0; x <= BOARD_W + 0.01; x += 0.1) ctx.lineTo(x, f(x));
    ctx.lineTo(BOARD_W, -FLOOR_BAND);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  /** Seen from the side: a dark bowl with a bright lip in front. */
  const crater = (x: number, y: number, k: number, pit: string) => {
    for (const [dy, rx, ry, fill] of [[-0.035, 0.46, 0.13, M.rim], [0, 0.42, 0.105, pit]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy * k, rx * k, ry * k, 0, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
    }
  };

  hill(far, M.hillFar);
  const left = rnd() < 0.5;
  const bx = left ? 1.6 + rnd() * 1.2 : 7.2 + rnd() * 1.2;
  for (let i = 0; i < 5; i++) {
    const x = 0.4 + ((i + rnd() * 0.7) / 5) * (BOARD_W - 0.8);
    if (Math.abs(x - bx) > 1.4) crater(x, far(x) - 0.32 - rnd() * 0.25, 0.7 + rnd() * 0.5, M.pit);
  }
  paintBarn(ctx, bx, far(bx) - 0.1);

  // The fence, away from the barn.
  const from = left ? 4.7 : 0.5;
  ctx.strokeStyle = M.fence;
  ctx.lineWidth = 0.045;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let x = from; x <= from + 4.4; x += 0.44) {
    ctx.moveTo(x, far(x) - 0.03);
    ctx.lineTo(x, far(x) + 0.26);
  }
  for (const lift of [0.09, 0.19]) {
    ctx.moveTo(from - 0.1, far(from - 0.1) + lift);
    for (let x = from; x <= from + 4.5; x += 0.2) ctx.lineTo(x, far(x) + lift);
  }
  ctx.stroke();
  ctx.lineCap = 'round';

  hill(near, M.hillNear);
  for (let i = 0; i < 6; i++) {
    const x = 0.3 + ((i + rnd() * 0.8) / 6) * (BOARD_W - 0.6);
    crater(x, near(x) - 0.25 - rnd() * 0.35, 0.8 + rnd() * 0.7, M.pitNear);
  }

  // The floor: dust over rock. Its top edge is exactly y = 0, where things come to rest.
  ctx.fillStyle = M.rock;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, FLOOR_BAND);
  ctx.fillStyle = M.rockDark;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * BOARD_W, -0.26 - rnd() * 0.15, 0.05 + rnd() * 0.06, 0.024, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = M.dust;
  ctx.fillRect(0, -0.13, BOARD_W, 0.13);
  ctx.beginPath();
  for (let x = 0; x < BOARD_W + 0.4; x += 0.38) {
    ctx.moveTo(x + 0.24, -0.12);
    ctx.ellipse(x, -0.12, 0.24, 0.075, 0, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = M.dustLight;
  ctx.fillRect(0, -0.045, BOARD_W, 0.045);
}

/** The barn and its silo under one big dome, x and y the middle of its floor. */
function paintBarn(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = M.silo;
  ctx.fillRect(x + 0.56, y, 0.26, 0.7);
  disc(ctx, x + 0.69, y + 0.7, 0.13, M.silo);
  ctx.fillStyle = M.barn;
  ctx.fillRect(x - 0.5, y, 1, 0.52);
  ctx.beginPath();
  ctx.moveTo(x - 0.57, y + 0.5);
  ctx.lineTo(x - 0.4, y + 0.76);
  ctx.lineTo(x, y + 0.92);
  ctx.lineTo(x + 0.4, y + 0.76);
  ctx.lineTo(x + 0.57, y + 0.5);
  ctx.closePath();
  ctx.fillStyle = M.barnRoof;
  ctx.fill();
  ctx.fillStyle = M.trim;
  ctx.fillRect(x - 0.13, y, 0.26, 0.3);
  ctx.fillRect(x - 0.08, y + 0.58, 0.16, 0.13);
  // The dome, with a shine on it, standing in a ring.
  ctx.beginPath();
  ctx.ellipse(x + 0.08, y, 1.12, 1.24, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = M.glass;
  ctx.fill();
  ctx.strokeStyle = M.glassEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + 0.08, y, 0.95, 1.06, 0, Math.PI * 0.62, Math.PI * 0.83);
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.fillStyle = M.silo;
  ctx.fillRect(x - 1.1, y - 0.07, 2.36, 0.1);
}

const isBird = (def: PieceDef): boolean => def.shape.kind === 'ball' && !def.metal && !def.fire && !def.planet && !def.key && !def.firefly && !def.inkDrop && (!def.skin || def.skin === 'hen' || def.skin === 'chick');

/**
 * Glass bowls over the hens and chicks. They stick out no further than a hat does, and what counts in play is still the bird. A hat
 * is worn on the outside, so there the rim of the glass goes behind it.
 */
export function paintHelmets(ctx: Ctx, game: Game, pose: Pose): void {
  for (const piece of game.pieces) {
    const { def, body } = piece;
    if (def.shape.kind !== 'ball' || !isBird(def) || !body.isActive() || game.eggs?.isBroken(body)) continue;
    const p = game.pose(piece, pose);
    const hat = def.skin !== 'chick' && currentOutfit().hat !== 'bare';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.scale(def.shape.r, def.shape.r);
    helmet(ctx, hat);
    ctx.restore();
  }
}

/** In units of her radius, y up. */
function helmet(ctx: Ctx, hat: boolean): void {
  const r = 1.12;
  const [from, to] = hat ? [Math.PI * 0.82, Math.PI * 2.18] : [0, TAU];
  for (const [color, width] of [['rgba(38, 42, 92, 0.75)', 0.17], ['#eef8ff', 0.09]] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, r, from, to);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  disc(ctx, 0, 0, r, 'rgba(206, 234, 255, 0.16)');
  // Light on the glass: a long streak at the back and a short one low in front, clear of her face.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.arc(0, 0, 0.88, Math.PI * 0.74, Math.PI * 1.02);
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 0.9, Math.PI * 1.72, Math.PI * 1.82);
  ctx.lineWidth = 0.09;
  ctx.stroke();
}

/** Birds go a long way up here. While one is above the board, an arrow at the top edge says where, and how far (each notch is 2 m). */
export function paintAloft(ctx: Ctx, game: Game, pose: Pose): void {
  for (const piece of game.pieces) {
    const { def, body } = piece;
    if (def.shape.kind !== 'ball' || !isBird(def) || !body.isActive()) continue;
    const { x, y } = game.pose(piece, pose);
    const over = y - def.shape.r - BOARD_H;
    if (over <= 0) continue;
    ctx.save();
    ctx.translate(Math.min(BOARD_W - 0.5, Math.max(0.5, x)), BOARD_H - 0.75);
    ctx.beginPath();
    ctx.moveTo(0, 0.62);
    ctx.lineTo(0.34, 0.16);
    ctx.arc(0, 0, 0.375, 0.44, Math.PI - 0.44, true);
    ctx.closePath();
    ctx.fillStyle = P.cream;
    ctx.fill();
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    // Her, small, as she is up there.
    disc(ctx, 0, 0, 0.23, def.skin === 'chick' ? P.chick : P.barn);
    ctx.beginPath();
    const n = Math.min(5, 1 + Math.floor(over / 2));
    for (let i = 0; i < n; i++) {
      ctx.moveTo(-0.16, -0.52 - i * 0.16);
      ctx.lineTo(0, -0.42 - i * 0.16);
      ctx.lineTo(0.16, -0.52 - i * 0.16);
    }
    for (const [color, width] of [[P.eye, 0.1], [P.cream, 0.055]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
}

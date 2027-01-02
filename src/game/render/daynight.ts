import type { Bloom, DayNight } from '../daynight';
import type { Game, Pose } from '../engine';
import { currentOutfit } from '../flock';
import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from '../types';
import { paintStatic, sunOf } from './backdrop';
import { MOON_R, disc } from './dusk';
import { paintLid } from './hen';
import { paintZs } from './hush';
import { COLORS, FLOOR_BAND, P, SH, TAU, type Overlay, type View } from './theme';

/**
 * Day and night taking turns. By night there is a second backdrop over the first, with a moonlit farm behind the same pieces, so that
 * everything on the board looks as it does by day. In front of that is the sun or the moon, which is a clock as well: the ring round it runs
 * out, the number says how many seconds there are to go, and the little one beside it is what comes next.
 */

type Ctx = CanvasRenderingContext2D;

const C = {
  ring: 'rgba(43, 26, 18, 0.32)',
  sun: '#fff0a8',
  sunEdge: '#e79a1e',
  sunRing: '#ffb52e',
  moon: '#fdf6dc',
  moonEdge: '#5b6cab',
  moonRing: '#a9c3ff',
  night: '#2f3a72',
  glow: '255, 166, 92',
  // Flowers.
  leaf: '#4f9a3f',
  leafEdge: '#275420',
  day: ['#ffd23f', '#f5b21c'],
  dayEdge: '#8a5606',
  nightPetal: ['#d9ccff', '#b6a4f0'],
  nightEdge: '#453a86',
  heart: '#7a4218',
  rim: 'rgba(255, 250, 240, 0.85)',
  // Fireflies.
  bug: '#3d3340',
  bugLight: '#6d5f73',
  bugWing: 'rgba(233, 240, 246, 0.85)',
  ember: '#ffcf4a',
  emberEdge: '#c2560c',
  spark: '255, 208, 92',
};

/** How far from the middle of the sun the ring is, and how much room it all takes (m). */
const RING = 0.8;
export const DIAL = 1;
/** For so many steps before the end the ring gives a throb now and then. */
const LAST = 120;
/** How long petals take to unfold (steps). */
const UNFOLD = 16;

/**
 * Where the sun and the moon are when day and night take turns: where they would be anyway, or as close to that as there is room between
 * the pieces, as this one has to be seen.
 */
export function clearSky({ daynight, pieces }: LevelDef, own: Vec): Vec {
  if (!daynight) return own;
  const covered = ([x, y]: Vec) => pieces.reduce((sum, p) => {
    const [hw, hh] = halfSize(p);
    const across = Math.min(x + DIAL, p.x + hw) - Math.max(x - DIAL, p.x - hw);
    const down = Math.min(y + DIAL, p.y + hh) - Math.max(y - DIAL, p.y - hh);
    return sum + Math.max(0, across) * Math.max(0, down);
  }, 0);
  let [best, least] = [own, covered(own)];
  if (!least) return own;
  let near = Infinity;
  for (let y = BOARD_H - 1.1; y > 9.5; y -= 0.3) {
    for (let x = 1.1; x < BOARD_W - 1; x += 0.3) {
      const c = covered([x, y]);
      const far = Math.hypot(x - own[0], y - own[1]);
      if (c > least + 1e-9 || (c > least - 1e-9 && far >= near)) continue;
      [best, least, near] = [[x, y], c, far];
    }
  }
  return best;
}

function halfSize({ shape: s, angle = 0 }: PieceDef): Vec {
  if ('r' in s) return [s.r, s.r];
  if (s.kind === 'poly') return [Math.max(...s.points.map(([x]) => Math.abs(x))), Math.max(...s.points.map(([, y]) => Math.abs(y)))];
  const [w, h] = [s.w, 'h' in s ? s.h : s.w * 0.7];
  const [c, k] = [Math.abs(Math.cos((angle * Math.PI) / 180)), Math.abs(Math.sin((angle * Math.PI) / 180))];
  return [(w * c + h * k) / 2, (w * k + h * c) / 2];
}

export class SkyPainter {
  private readonly mat = document.createElement('canvas');
  private matOf: LevelDef | null = null;

  constructor(private readonly view: View) {}

  /** Behind everything that moves. */
  paint(ctx: Ctx, game: Game, { clock, low = 0 }: Overlay): void {
    const { daynight: sun, level } = game;
    if (!sun?.turns) return;
    const still = clock === 0;
    const mix = still ? 0 : sun.twilight;
    const night = sun.now === 'night' ? 1 - mix : mix;
    if (night > 0) {
      const { mat, view } = this;
      const whole: View = { ...view, top: game.height, height: Math.round(view.scale * (game.height + FLOOR_BAND)) };
      if (this.matOf !== level) paintStatic(mat, game, whole, true);
      this.matOf = level;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = night;
      ctx.drawImage(mat, 0, -Math.round((game.height - view.top) * view.scale));
      ctx.restore();
    }
    if (mix > 0) {
      const g = ctx.createLinearGradient(0, low, 0, low + BOARD_H * 0.75);
      g.addColorStop(0, `rgba(${C.glow}, ${0.62 * mix})`);
      g.addColorStop(1, `rgba(${C.glow}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, low - FLOOR_BAND, BOARD_W, BOARD_H + FLOOR_BAND);
    }
    const [x, y] = sunOf(level);
    paintDial(ctx, sun, [x, y + low], still || game.status !== 'running');
  }
}

function paintDial(ctx: Ctx, sun: DayNight, [x, y]: Vec, still: boolean): void {
  const { left, of } = sun.wait;
  const day = sun.now === 'day';
  const throb = still || left > LAST ? 0 : 0.07 * Math.max(0, Math.sin((left / 60) * TAU));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + throb, 1 + throb);
  // It goes out like a clock, from the top.
  ctx.beginPath();
  ctx.arc(0, 0, RING, 0, TAU);
  ctx.strokeStyle = C.ring;
  ctx.lineWidth = 0.2;
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, 0, RING, Math.PI / 2, Math.PI / 2 + TAU * (left / of));
  ctx.strokeStyle = day ? C.sunRing : C.moonRing;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  disc(ctx, 0, 0, MOON_R, day ? C.sunEdge : C.moonEdge);
  disc(ctx, 0, 0, MOON_R - 0.05, day ? C.sun : C.moon);
  if (!day) crescent(ctx, 0, 0, MOON_R - 0.05, 'rgba(203, 193, 158, 0.55)');
  write(ctx, String(Math.ceil(left / 60 - 1e-6)), 0.7, day ? C.heart : C.night);
  // What comes next.
  ctx.translate(0.66, 0.62);
  disc(ctx, 0, 0, 0.29, day ? C.night : C.sunEdge);
  if (day) {
    disc(ctx, -0.02, 0, 0.2, C.moon);
    disc(ctx, 0.08, 0.05, 0.17, C.night);
  } else {
    rays(ctx, 0.24, C.sun);
    disc(ctx, 0, 0, 0.13, C.sun);
  }
  ctx.restore();
}

/** The shaded side of a round thing. */
function crescent(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.quadraticCurveTo(x + r * 0.75, y, x + r * Math.cos(-Math.PI * 0.42), y + r * Math.sin(-Math.PI * 0.42));
  ctx.fillStyle = fill;
  ctx.fill();
}

function rays(ctx: Ctx, r: number, fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const [a, far] = [(i * TAU) / 16, i % 2 ? r * 0.62 : r];
    ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function write(ctx: Ctx, text: string, size: number, fill: string): void {
  ctx.save();
  ctx.scale(size, -size);
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0.05);
  ctx.restore();
}

// ----------------------------------------------------------------- flowers

/** Open, a flower is a full row of petals, as solid as it looks. Shut, it is a bud in a dashed outline of where the petals will be. */
export function paintBlooms(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const sun = game.daynight;
  if (!sun) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const b of sun.blooms) {
      if (b.def.shape.kind !== 'box' || (pass === 'shadow' && !b.open)) continue;
      const { w, h } = b.def.shape;
      const p = game.pose(game.pieces.find((q) => q.body === b.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (pass === 'shadow') {
        box(ctx, w, h, Math.min(w, h) * 0.3);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else {
        const since = sun.steps - b.since;
        const folded = still || since >= UNFOLD ? 0 : 1 - since / UNFOLD;
        paintFlower(ctx, b, sun, w, h, b.open ? 1 - folded : folded, still);
        paintFace(ctx, b.def.blooms!, Math.min(0.3, h / 2, w / 2) - 0.015, b.open, -p.a);
      }
      ctx.restore();
    }
  }
}

function paintFlower(ctx: Ctx, { def, open }: Bloom, sun: DayNight, w: number, h: number, spread: number, still: boolean): void {
  const day = def.blooms === 'day';
  const [petals, edge] = day ? [C.day, C.dayEdge] : [C.nightPetal, C.nightEdge];
  if (!open) {
    // It fills up as its time comes near, and if something is in the way it trembles.
    const late = sun.turns && sun.now === def.blooms;
    const { left } = sun.wait;
    const near = late ? 1 : Math.max(0, 1 - left / LAST);
    if (late && !still) ctx.translate(0.02 * Math.sin(sun.steps * 0.8), 0);
    box(ctx, w, h, Math.min(w, h) * 0.3);
    ctx.fillStyle = day ? `rgba(255, 210, 63, ${0.1 + 0.28 * near})` : `rgba(182, 164, 240, ${0.16 + 0.28 * near})`;
    ctx.fill();
    for (const [color, wide] of [[C.rim, 0.075], [edge, 0.04]] as const) {
      box(ctx, w - 0.04, h - 0.04, Math.min(w, h) * 0.3);
      ctx.setLineDash([0.15, 0.13]);
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // The petals are wrapped round the heart of it.
    const r = Math.min(0.34, w / 2);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.42);
      ctx.quadraticCurveTo(side * r * 1.5, -h * 0.4, side * r * 1.25, 0);
      ctx.quadraticCurveTo(side * r * 1.2, h * 0.36, 0, h * 0.44);
      ctx.closePath();
      ctx.fillStyle = C.leaf;
      ctx.fill();
      ctx.strokeStyle = C.leafEdge;
      ctx.lineWidth = 0.035;
      ctx.stroke();
    }
    if (spread <= 0) return;
  }
  const wide = Math.max(0.3, w * Math.max(0.2, spread));
  ctx.save();
  box(ctx, wide, h, Math.min(w, h) * 0.3);
  ctx.fillStyle = petals[1];
  ctx.fill();
  ctx.clip();
  // Pointed petals by day and round ones by night, from the ends inwards.
  const n = Math.max(1, Math.round(wide / 2 / 0.27));
  for (const side of [-1, 1]) {
    for (let i = n - 1; i >= 0; i--) {
      const tip = ((i + 1) * wide) / 2 / n + 0.02;
      ctx.beginPath();
      ctx.moveTo(side * (tip - 0.5), h * 0.6);
      if (day) {
        ctx.lineTo(side * (tip - 0.16), h * 0.6);
        ctx.quadraticCurveTo(side * (tip - 0.02), h * 0.25, side * tip, 0);
        ctx.quadraticCurveTo(side * (tip - 0.02), -h * 0.25, side * (tip - 0.16), -h * 0.6);
      } else {
        ctx.lineTo(side * (tip - 0.05), h * 0.6);
        ctx.bezierCurveTo(side * (tip + 0.03), h * 0.3, side * (tip + 0.03), -h * 0.3, side * (tip - 0.05), -h * 0.6);
      }
      ctx.lineTo(side * (tip - 0.5), -h * 0.6);
      ctx.closePath();
      ctx.fillStyle = petals[i % 2];
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.03;
      ctx.stroke();
    }
  }
  // Green underneath, so that it has a top and a bottom.
  ctx.beginPath();
  ctx.moveTo(-wide / 2, -h);
  ctx.lineTo(-wide / 2, -h * 0.3);
  ctx.quadraticCurveTo(0, -h * 0.42, wide / 2, -h * 0.3);
  ctx.lineTo(wide / 2, -h);
  ctx.closePath();
  ctx.fillStyle = C.leaf;
  ctx.fill();
  ctx.restore();
  box(ctx, wide - 0.03, h - 0.03, Math.min(w, h) * 0.3);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

/** Which kind it is: a sun or a moon in the heart of it, the right way up however it is turned. */
function paintFace(ctx: Ctx, when: 'day' | 'night', r: number, open: boolean, turn: number): void {
  ctx.save();
  ctx.rotate(turn);
  if (when === 'day') {
    disc(ctx, 0, 0, r, C.dayEdge);
    disc(ctx, 0, 0, r - 0.03, open ? C.heart : '#a8783f');
    rays(ctx, r * 0.86, C.sun);
    disc(ctx, 0, 0, r * 0.42, C.sunRing);
  } else {
    disc(ctx, 0, 0, r, C.nightEdge);
    disc(ctx, 0, 0, r - 0.03, C.night);
    disc(ctx, -0.08 * r, 0, r * 0.68, C.moon);
    disc(ctx, 0.24 * r, 0.14 * r, r * 0.58, C.night);
  }
  ctx.restore();
}

function box(ctx: Ctx, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, Math.max(0, r));
}

// --------------------------------------------------------------- fireflies

/** In front of what is drawn, as a line can go right across one. */
export function paintFireflies(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const sun = game.daynight;
  if (!sun) return;
  game.pieces.forEach((piece, i) => {
    if (!piece.def.firefly || piece.def.shape.kind !== 'ball') return;
    const { r } = piece.def.shape;
    const p = game.pose(piece, pose);
    const lit = sun.isGlowing(piece.body);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (lit) {
      const beat = clock ? 1 + 0.12 * Math.sin(clock * 3.1 + i * 2) : 1;
      const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.4 * beat);
      g.addColorStop(0, `rgba(${C.spark}, 0.85)`);
      g.addColorStop(0.35, `rgba(${C.spark}, 0.4)`);
      g.addColorStop(1, `rgba(${C.spark}, 0)`);
      disc(ctx, 0, 0, r * 3.4 * beat, g);
    }
    // Where it can be touched.
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = lit ? 'rgba(255, 226, 120, 0.55)' : 'rgba(255, 250, 240, 0.35)';
    ctx.fill();
    ctx.setLineDash([0.1, 0.09]);
    ctx.strokeStyle = lit ? C.emberEdge : C.bug;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.scale(r, r);
    if (clock) ctx.translate(0, 0.07 * Math.sin(clock * 2.3 + i * 1.7));
    ctx.rotate(0.35);
    paintBug(ctx, lit);
    ctx.restore();
  });
}

/** One unit in radius, with its head up to the right. By day its wings are folded and its lamp is out. */
function paintBug(ctx: Ctx, lit: boolean): void {
  if (lit) {
    ctx.fillStyle = C.ember;
    rays(ctx, 0.62, C.emberEdge);
  }
  oval(ctx, -0.36, -0.12, 0.4, 0.3, lit ? C.ember : '#a39c7c', lit ? C.emberEdge : C.bug);
  oval(ctx, 0.16, 0, 0.36, 0.26, C.bug, C.bug);
  oval(ctx, 0.56, 0.02, 0.2, 0.19, C.bugLight, C.bug);
  ctx.beginPath();
  ctx.moveTo(0.62, 0.18);
  ctx.lineTo(0.74, 0.46);
  ctx.moveTo(0.7, 0.12);
  ctx.lineTo(0.92, 0.3);
  ctx.strokeStyle = C.bug;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  for (const [x, y, turn] of lit ? [[0, 0.42, 2.0], [0.26, 0.44, 1.35]] : [[-0.06, 0.18, 3.2]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    oval(ctx, 0, 0, 0.42, 0.17, C.bugWing, C.bug);
    ctx.restore();
  }
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, edge: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.08;
  ctx.stroke();
}

// ------------------------------------------------------------- who is asleep

/** Hens and chicks shut their eyes at night, and foxes sleep by day. */
export function paintAsleep(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const sun = game.daynight;
  if (!sun?.turns) return;
  const { breed } = currentOutfit();
  if (sun.now === 'night') {
    for (const piece of game.pieces) {
      const { shape, skin = 'hen', metal, fire, planet, key, firefly } = piece.def;
      if (shape.kind !== 'ball' || metal || fire || planet || key || firefly || (skin !== 'hen' && skin !== 'chick') || piece.def.walks || piece.def.rival || !piece.body.isActive()) continue;
      const p = game.pose(piece, pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.scale(shape.r, shape.r);
      paintLid(ctx, skin === 'chick' ? P.chick : breed);
      ctx.restore();
    }
    return;
  }
  for (const fox of game.yard?.foxes ?? []) {
    if (!fox.asleep || fox.scare?.fled || fox.def.shape.kind !== 'fox') continue;
    const p = game.pose(game.pieces.find((q) => q.body === fox.body)!, pose);
    const u = fox.def.shape.w;
    paintZs(ctx, [p.x + 0.34 * u * fox.dir, p.y + 0.18 * u], fox.dir, 3, clock, 0.8);
  }
}

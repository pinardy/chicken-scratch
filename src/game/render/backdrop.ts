import type { Game, Pose } from '../engine';
import { BOARD_H, BOARD_W, type LevelDef, type Season, type Vec } from '../types';
import { paintDrops } from './animals';
import { clearSky } from './daynight';
import { paintBurrows } from './burrow';
import { paintMushrooms } from './mushrooms';
import { paintDusk } from './dusk';
import { paintFlag, paintTurf } from './golf';
import { paintFloodMark } from './flood';
import { paintBubbleWays } from './bubbles';
import { paintBellowsWays } from './bellows';
import { paintPlumes } from './geyser';
import { paintFestival } from './harvest';
import { paintField } from './magnet';
import { paintMillPosts } from './mill';
import { paintMirror } from './mirror';
import { MOON_WIRE, paintEarth, paintMoonFarm } from './moon';
import { paintMudBack } from './mud';
import { drawPiece, layerOf } from './pieces';
import { paintEvening, paintRings } from './planets';
import { paintPondBack } from './pond';
import { dressFar, dressFloor, dressNear, farmOf, type Farm } from './season';
import { paintCutLines } from './snips';
import { paintStormSky } from './storm';
import { paintHeights, paintPoles } from './tall';
import { paintTurnstileWalls } from './turnstile';
import { FLOOR_BAND, TAU, strokeMark, toWorldSpace, type View } from './theme';
import { paintUpside } from './upside';
import { paintWhirlWays } from './whirl';
import { paintHopsStatic } from './hop';
import { paintSwapsStatic } from './swap';
import { paintFrostStatic } from './frost';
import { paintScarecrowsStatic } from './scarecrow';
import { paintMagnetInkStatic } from './magnetInk';
import { paintSproutsStatic } from './sprout';
import { paintPensStatic } from './pens';
import { paintPanelsStatic } from './panels';
import { paintRivalsStatic } from './rival';
import { paintChutesStatic } from './chute';
import { paintPortalsStatic } from './portals';
import { paintClayStatic } from './clay';
import { paintMotorsStatic } from './motorInk';
import { paintRewindsStatic } from './rewind';
import { paintGustsStatic } from './gusts';
import { paintLeversStatic } from './levers';
import { paintClonesStatic } from './clones';
import { paintYokesStatic } from './yokes';
import { paintTalentsStatic } from './talents';

/** The backdrop is deliberately pale and outline-free: it is scenery, and nothing in it is solid. */
const FARM = {
  skyTop: '#6dbde6',
  skyMid: '#b9e3f3',
  skyLow: '#e6f5ee',
  sun: '#fff4c9',
  cloud: 'rgba(255, 255, 255, 0.85)',
  hillFar: '#c2e2b4',
  hillNear: '#a3d389',
  barn: '#dc9485',
  barnRoof: '#b8695d',
  barnTrim: '#f6ecd9',
  silo: '#e6e0d3',
  fence: 'rgba(255, 252, 240, 0.8)',
  grass: '#58a546',
  grassLight: '#80ca62',
  soil: '#7a4a2b',
  soilDark: '#63391f',
  wire: 'rgba(58, 70, 84, 0.5)',
  wireTint: 'rgba(58, 70, 84, 0.1)',
};

/** Paint everything that never moves during an attempt. Call on level change and on resize. `night` is for levels where that comes and goes. */
export function paintStatic(canvas: HTMLCanvasElement, game: Game, view: View, night = false): void {
  canvas.width = view.width;
  canvas.height = view.height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  toWorldSpace(ctx, view);
  const level = game.level;
  // On a board that scrolls, a sun that is a clock stays in sight (daynight.ts), and there is only one.
  const sun: Vec = level.daynight && level.tall ? [-9, 9] : sunOf(level);
  if (level.moon) paintMoonFarm(ctx, seeded(hash(level.id) + 1), game.height, sunOf(level));
  else if (game.planets && !level.season) paintEvening(ctx, seeded(hash(level.id) + 1), game.height, sunOf(level));
  else paintFarm(ctx, hash(level.id), game.height, farmOf(FARM, level.season), level.season, sun);
  if (level.chapter === 'harvest') paintFestival(ctx, game.height);
  if (level.storm) paintStormSky(ctx, game.height);
  if (level.dark || night) paintDusk(ctx, game.height, sun);
  if ((level.dark || night) && level.moon) paintEarth(ctx, sunOf(level));
  if (level.water) paintPondBack(ctx, level.water);
  if (level.mud) paintMudBack(ctx, level.mud);
  if (level.upside) paintUpside(ctx, level.upside);

  if (game.mirror) paintMirror(ctx, game.height);
  if (game.planets) paintRings(ctx, game.planets.planets);
  if (game.magnets) paintField(ctx, game.magnets.magnets);
  if (game.mills) paintMillPosts(ctx, game.mills);
  if (game.turnstiles) paintTurnstileWalls(ctx, game.turnstiles);
  if (game.snips) paintCutLines(ctx, game.snips);
  if (game.geysers) paintPlumes(ctx, game);
  if (game.bubbles) paintBubbleWays(ctx, game.bubbles, game.height);
  if (game.whirls) paintWhirlWays(ctx, game);
  if (game.bellows) paintBellowsWays(ctx, game);
  // What doesn't move: one line a part, each its own.
  if (game.hops) paintHopsStatic(ctx, game);
  if (game.swaps) paintSwapsStatic(ctx, game);
  if (game.frosts) paintFrostStatic(ctx, game);
  if (game.scarecrows) paintScarecrowsStatic(ctx, game);
  if (game.magnetInk) paintMagnetInkStatic(ctx, game);
  if (game.sprouts) paintSproutsStatic(ctx, game);
  if (game.pens) paintPensStatic(ctx, game);
  if (game.panels) paintPanelsStatic(ctx, game);
  if (game.rivals) paintRivalsStatic(ctx, game);
  if (game.chutes) paintChutesStatic(ctx, game);
  if (game.portals) paintPortalsStatic(ctx, game);
  if (game.clay) paintClayStatic(ctx, game);
  if (game.motors) paintMotorsStatic(ctx, game);
  if (game.rewinds) paintRewindsStatic(ctx, game);
  if (game.gusts) paintGustsStatic(ctx, game);
  if (game.levers) paintLeversStatic(ctx, game);
  if (game.clones) paintClonesStatic(ctx, game);
  if (game.yokes) paintYokesStatic(ctx, game);
  if (game.talents) paintTalentsStatic(ctx, game);

  // No-draw areas are fenced off with chicken wire.
  for (const r of level.noDraw ?? []) paintWire(ctx, r.x, r.y, r.w, r.h, level.moon || (game.planets && !level.season) ? MOON_WIRE : undefined);

  // Goal markings: target zones and height lines.
  for (const z of game.zones.values()) {
    if (z.hidden || z.on) continue;
    ctx.fillStyle = 'rgba(255, 250, 240, 0.3)';
    ctx.fillRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
    ctx.setLineDash([0.28, 0.2]);
    ctx.beginPath();
    ctx.rect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
    strokeMark(ctx);
    ctx.setLineDash([]);
  }
  for (const c of level.win) {
    if (c.type !== 'above' && c.type !== 'below') continue;
    ctx.setLineDash([0.28, 0.2]);
    ctx.beginPath();
    ctx.moveTo(0, c.y);
    ctx.lineTo(BOARD_W, c.y);
    strokeMark(ctx);
    ctx.setLineDash([]);
    // Chevrons show which side of the line counts.
    const dir = c.type === 'above' ? 1 : -1;
    ctx.beginPath();
    for (let x = 1; x < BOARD_W; x += 2) {
      ctx.moveTo(x - 0.16, c.y + dir * 0.14);
      ctx.lineTo(x, c.y + dir * 0.32);
      ctx.lineTo(x + 0.16, c.y + dir * 0.14);
    }
    strokeMark(ctx);
  }

  if (game.crows) paintDrops(ctx, game.crows);
  if (game.mushrooms) paintMushrooms(ctx, game.mushrooms);
  if (game.burrows) paintBurrows(ctx, game.burrows);
  if (game.flags) paintPoles(ctx, game.flags);

  if (level.hole) paintFlag(ctx, game);

  // Fixed pieces.
  const pose: Pose = { x: 0, y: 0, a: 0 };
  for (const pass of ['shadow', 'body'] as const) {
    for (const piece of game.pieces) {
      if (layerOf(piece.def) === 'static') drawPiece(ctx, piece.def, game.pose(piece, pose), pass);
    }
  }
  if (level.flood) paintFloodMark(ctx, level.flood);
  if (level.hole) paintTurf(ctx, game);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Small seeded generator, so each level gets its own sky and hills, the same every time. */
function seeded(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sunSpot = (rnd: () => number): Vec => [1.4 + rnd() * 7.2, 11.3 + rnd() * 1.5];

/** Where the sun is, and at night the moon. */
export const sunOf = (level: LevelDef): Vec => clearSky(level, sunSpot(seeded(hash(level.id))));

/** The farmyard, in the colours of `season`: sky, sun, clouds, two ranges of hills with a barn and a fence, and a grass floor. */
function paintFarm(ctx: CanvasRenderingContext2D, seed: number, height: number, FARM: Farm, season: Season | undefined, sun: Vec): void {
  const rnd = seeded(seed);

  const sky = ctx.createLinearGradient(0, height, 0, 0);
  sky.addColorStop(0, FARM.skyTop);
  sky.addColorStop(0.72, FARM.skyMid);
  sky.addColorStop(1, FARM.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);

  // Sun with a soft halo.
  sunSpot(rnd);
  const [sx, sy] = sun;
  const halo = ctx.createRadialGradient(sx, sy, 0.3, sx, sy, 2.4);
  halo.addColorStop(0, 'rgba(255, 246, 205, 0.7)');
  halo.addColorStop(1, 'rgba(255, 246, 205, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 2.4, sy - 2.4, 4.8, 4.8);
  ctx.beginPath();
  ctx.arc(sx, sy, 0.6, 0, TAU);
  ctx.fillStyle = FARM.sun;
  ctx.fill();

  // Clouds.
  ctx.fillStyle = FARM.cloud;
  const clouds = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < clouds; i++) {
    const cx = ((i + rnd()) / clouds) * BOARD_W;
    const cy = 7.6 + rnd() * 5.2;
    const k = 0.75 + rnd() * 0.6;
    ctx.beginPath();
    for (const [ox, oy, rx, ry] of [
      [0, 0, 1.05, 0.3],
      [-0.42, 0.2, 0.46, 0.34],
      [0.16, 0.34, 0.56, 0.42],
      [0.62, 0.14, 0.4, 0.27],
    ]) {
      ctx.moveTo(cx + (ox + rx) * k, cy + oy * k);
      ctx.ellipse(cx + ox * k, cy + oy * k, rx * k, ry * k, 0, 0, TAU);
    }
    ctx.fill();
  }

  if (height > BOARD_H) paintHeights(ctx, seeded(seed + 1), height, FARM);

  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU];
  const far = (x: number) => 1.95 + 0.55 * Math.sin(x * 0.55 + ph[0]) + 0.2 * Math.sin(x * 1.25 + ph[1]);
  const near = (x: number) => 0.95 + 0.36 * Math.sin(x * 0.75 + ph[2]) + 0.15 * Math.sin(x * 1.7 + ph[3]);
  const hill = (f: (x: number) => number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, -FLOOR_BAND);
    for (let x = 0; x <= BOARD_W + 0.01; x += 0.1) ctx.lineTo(x, f(x));
    ctx.lineTo(BOARD_W, -FLOOR_BAND);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  hill(far, FARM.hillFar);

  // A barn and silo on the far hill, small and hazy.
  const bx = rnd() < 0.5 ? 1.3 + rnd() * 1.6 : 7.1 + rnd() * 1.6;
  const by = far(bx) - 0.06;
  ctx.fillStyle = FARM.silo;
  ctx.fillRect(bx + 0.62, by, 0.3, 0.86);
  ctx.beginPath();
  ctx.arc(bx + 0.77, by + 0.86, 0.15, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = FARM.barn;
  ctx.fillRect(bx - 0.5, by, 1, 0.56);
  ctx.beginPath();
  ctx.moveTo(bx - 0.57, by + 0.54);
  ctx.lineTo(bx - 0.4, by + 0.82);
  ctx.lineTo(bx, by + 0.99);
  ctx.lineTo(bx + 0.4, by + 0.82);
  ctx.lineTo(bx + 0.57, by + 0.54);
  ctx.closePath();
  ctx.fillStyle = FARM.barnRoof;
  ctx.fill();
  ctx.fillStyle = FARM.barnTrim;
  ctx.fillRect(bx - 0.13, by, 0.26, 0.32);
  ctx.fillRect(bx - 0.08, by + 0.62, 0.16, 0.14);

  // A fence running along the far ridge, away from the barn.
  const from = bx < BOARD_W / 2 ? 4.6 : 0.5;
  ctx.strokeStyle = FARM.fence;
  ctx.lineWidth = 0.04;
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
  if (season) dressFar(ctx, season, rnd, far, { barn: [bx, by], fence: from });

  hill(near, FARM.hillNear);
  if (season) dressNear(ctx, season, rnd, near);

  // The floor: a band of grass over soil. Its top edge is exactly y = 0, where things come to rest.
  ctx.fillStyle = FARM.soil;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, FLOOR_BAND);
  ctx.fillStyle = FARM.soilDark;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * BOARD_W, -0.24 - rnd() * 0.17, 0.05 + rnd() * 0.05, 0.022, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = FARM.grass;
  ctx.fillRect(0, -0.13, BOARD_W, 0.13);
  ctx.beginPath();
  for (let x = 0; x < BOARD_W + 0.2; x += 0.17) {
    ctx.moveTo(x + 0.1, -0.13);
    ctx.arc(x, -0.13, 0.1, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = FARM.grassLight;
  ctx.fillRect(0, -0.04, BOARD_W, 0.04);
  if (season) dressFloor(ctx, season, rnd);
}

/** Chicken wire over an area where drawing is not allowed. */
function paintWire(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, { wire, tint, edge } = { wire: FARM.wire, tint: FARM.wireTint, edge: 'rgba(58, 70, 84, 0.85)' }): void {
  const a = 0.24;
  const dx = Math.sqrt(3) * a;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = tint;
  ctx.fillRect(x, y, w, h);
  // Each hexagon contributes three of its sides; its neighbours supply the rest.
  ctx.beginPath();
  for (let row = 0; row * 1.5 * a < h + a * 2; row++) {
    const cy = y + row * 1.5 * a;
    for (let col = -1; col * dx < w + dx; col++) {
      const cx = x + col * dx + (row % 2) * (dx / 2);
      ctx.moveTo(cx - dx / 2, cy + a / 2);
      ctx.lineTo(cx, cy + a);
      ctx.lineTo(cx + dx / 2, cy + a / 2);
      ctx.lineTo(cx + dx / 2, cy - a / 2);
    }
  }
  ctx.strokeStyle = wire;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.06;
  ctx.strokeRect(x, y, w, h);
}

import { RECOIL, SMOKE, boreOf, cannonOutline, metresOf, type Cannon } from '../cannon';
import type { Game } from '../engine';
import type { Vec } from '../types';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * Cannons, in two layers of paper: the hollow of the barrel behind everything that moves, and the iron in front of it, so that what is
 * loaded sits in between and looks out of the muzzle. The iron is painted on exactly what things collide with (cannon.ts). While the
 * fuse burns the hub of the wheel is a clock, and a tag says how much is in there.
 */
const C = {
  iron: '#565563',
  light: '#75748a',
  dark: '#3f3e4a',
  edge: '#1f1c26',
  hollow: '#221c22',
  brass: '#e3ad43',
  brassEdge: '#7a5312',
  wood: '#c98a4b',
  woodEdge: '#4a2a14',
  cord: '#e8d6ac',
  cordEdge: '#6b4a22',
  soon: '#e0432c',
  smoke: '#f3ece0',
  smokeEdge: 'rgba(90, 78, 74, 0.35)',
};
/** Dots of the way a metre of line takes: one every so many steps. */
const DOT_EVERY = 6;
type Ctx = CanvasRenderingContext2D;

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, edge?: string, width = 0.03): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (!edge) return;
  ctx.strokeStyle = edge;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A steady 0..1 for puff i, without any state. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 41.7 + k * 173.3) * 15731.743;
  return v - Math.floor(v);
};

/** Paint in the frame of the cannon, rolled back a little after a bang. */
function inFrame(ctx: Ctx, game: Game, c: Cannon, still: boolean, paint: () => void): void {
  const t = (game.cannons!.time - c.firedAt) / RECOIL;
  const back = still || !(t < 1) ? 0 : 0.16 * Math.sin(Math.PI * Math.sqrt(Math.max(0, t)));
  const p = c.body.getPosition();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(c.body.getAngle());
  ctx.translate(-back, 0);
  paint();
  ctx.restore();
}

/** Behind everything that moves. */
export function paintCannonBacks(ctx: Ctx, game: Game, still: boolean): void {
  for (const c of game.cannons?.cannons ?? []) {
    const p = c.body.getPosition();
    ctx.save();
    ctx.translate(p.x + SH[0], p.y + SH[1]);
    ctx.rotate(c.body.getAngle());
    ctx.beginPath();
    trace(ctx, cannonOutline(c.def));
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    inFrame(ctx, game, c, still, () => {
      const { rim, mouth, floor, bore, h } = boreOf(c.def);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      trace(ctx, cannonOutline(c.def));
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 0.09;
      ctx.stroke();
      ctx.beginPath();
      trace(ctx, [[floor - 0.05, -bore], [rim, -mouth], [rim, mouth], [floor - 0.05, bore]]);
      ctx.fillStyle = C.hollow;
      ctx.fill();
      // The far edge of the muzzle.
      ctx.beginPath();
      ctx.ellipse(rim, 0, lipOf(h), h / 2 - 0.02, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fillStyle = C.brassEdge;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(rim, 0, Math.max(0.01, lipOf(h) - 0.05), mouth - 0.02, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fillStyle = C.hollow;
      ctx.fill();
    });
  }
}

const lipOf = (h: number) => 0.13 * h;

/** In front of what is in the barrel. */
export function paintCannonFronts(ctx: Ctx, game: Game, still: boolean): void {
  for (const c of game.cannons?.cannons ?? []) {
    inFrame(ctx, game, c, still, () => paintIron(ctx, game, c));
    paintSmoke(ctx, game, c, still);
  }
}

function paintIron(ctx: Ctx, game: Game, c: Cannon): void {
  const { w, h, rim, floor, back } = boreOf(c.def);
  const lip = lipOf(h);
  const round = 0.3 * back;
  paintCord(ctx, game, c);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(rim, h / 2);
  for (const [x, y] of [[floor, back], [-w / 2 + round, back], [-w / 2, back - round], [-w / 2, round - back], [-w / 2 + round, -back], [floor, -back], [rim, -h / 2]]) ctx.lineTo(x, y);
  // The near edge of the muzzle curves inwards.
  ctx.ellipse(rim, 0, lip, h / 2, 0, -Math.PI / 2, Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = C.iron;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = C.light;
  ctx.fillRect(-w / 2, 0.62 * back, w, 0.12 * h);
  ctx.fillStyle = C.dark;
  ctx.fillRect(-w / 2, -h, w, h - 0.62 * back);
  // Hoops of brass, each a bit rounder towards the mouth.
  for (const [x, wide, bend] of [[-w / 2 + 0.12 * w, 0.07, 0.02], [floor + 0.06 * w, 0.07, 0.06], [rim, 0.11, lip]]) {
    for (const [color, more] of [[C.brassEdge, 0.05], [C.brass, 0]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, 0, Math.max(0.01, bend), h / 2 + 0.05, 0, Math.PI / 2, 1.5 * Math.PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * (x === rim ? wide / 1.2 : wide / 2) + more;
      ctx.stroke();
    }
  }
  ctx.restore();
  paintWheel(ctx, game, c, -0.23 * w, Math.min(0.92 * back, 0.24 * w));
}

/** The wheel it stands on. While the fuse burns its hub counts the seconds. */
function paintWheel(ctx: Ctx, game: Game, c: Cannon, x: number, r: number): void {
  disc(ctx, x, 0, r, C.woodEdge);
  disc(ctx, x, 0, r - 0.035, C.wood);
  disc(ctx, x, 0, 0.68 * r, C.dark);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    ctx.moveTo(x - 0.75 * r * Math.cos(a), -0.75 * r * Math.sin(a));
    ctx.lineTo(x + 0.75 * r * Math.cos(a), 0.75 * r * Math.sin(a));
  }
  ctx.strokeStyle = C.wood;
  ctx.lineWidth = 0.16 * r;
  ctx.stroke();
  if (c.fuse === null) {
    disc(ctx, x, 0, 0.26 * r, P.barn, C.woodEdge, 0.03);
    return;
  }
  const big = Math.max(r, 0.3);
  const left = Math.max(0, c.fuse) / c.of;
  disc(ctx, x, 0, big, C.edge);
  disc(ctx, x, 0, big - 0.03, '#fffaf0');
  ctx.save();
  ctx.translate(x, 0);
  ctx.rotate(-c.body.getAngle());
  ctx.beginPath();
  ctx.arc(0, 0, big - 0.075, Math.PI / 2, Math.PI / 2 + TAU * Math.min(0.9999, left));
  ctx.strokeStyle = C.soon;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  if (game.status !== 'ready') write(ctx, String(Math.max(1, Math.ceil(c.fuse / 60))), 1.15 * big, C.edge);
  ctx.restore();
}

/** Words the right way up, with their middle here. The board is painted upside down. */
function write(ctx: Ctx, text: string, size: number, color: string): void {
  ctx.save();
  ctx.scale(0.01, -0.01);
  ctx.font = `700 ${Math.round(100 * size)}px 'Fredoka Variable', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 4 * size);
  ctx.restore();
}

/** The fuse: a bit of cord out of the breech, always curling upwards, that gets shorter from the tip. */
function paintCord(ctx: Ctx, game: Game, c: Cannon): void {
  const { w, back } = boreOf(c.def);
  const left = c.fuse === null ? (c.volley.length || game.cannons!.time - c.firedAt < RECOIL ? 0 : 1) : Math.max(0, c.fuse) / c.of;
  const a = c.body.getAngle();
  ctx.save();
  // Out of whichever corner of the breech is the upper one.
  ctx.translate(-w / 2 + 0.08, (Math.cos(a) >= -0.01 ? 1 : -1) * 0.7 * back);
  ctx.rotate(-a);
  const side = Math.cos(a) > 0.01 ? -1 : 1;
  const at = (t: number): Vec => [side * (0.34 * t + 0.07 * Math.sin(5 * t)), 0.42 * t - 0.16 * t * t];
  const n = Math.max(1, Math.round(10 * left));
  for (const [color, width] of [[C.cordEdge, 0.1], [C.cord, 0.05]] as const) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i <= n; i++) ctx.lineTo(...at((i / n) * left));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (c.fuse !== null) {
    const [x, y] = at(left);
    const flip = Math.floor(Math.max(0, c.fuse) / 4) % 2;
    star(ctx, x, y, 0.2 + 0.03 * flip, 0.09, 7, flip * 0.4, '#f7b733');
    star(ctx, x, y, 0.12, 0.06, 7, 0.2 - flip * 0.4, '#fff6d6');
  }
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, far: number, near: number, points: number, turn: number, fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < 2 * points; i++) {
    const a = turn + (i / points) * Math.PI;
    const r = i % 2 ? near : far;
    ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A flash, and puffs of smoke that drift off along the barrel. Where less movement is wanted they stay put and only fade. */
function paintSmoke(ctx: Ctx, game: Game, c: Cannon, still: boolean): void {
  const t = (game.cannons!.time - c.firedAt) / SMOKE;
  if (!(t < 1)) return;
  const [wx, wy] = c.way;
  const { h } = boreOf(c.def);
  if (t < 0.12 && !still) star(ctx, c.mouth[0] + 0.3 * wx, c.mouth[1] + 0.3 * wy, 0.75 * h, 0.36 * h, 9, c.firedAt, '#f9cf5b');
  const go = still ? 0.35 : 1 - (1 - t) ** 2;
  ctx.save();
  ctx.globalAlpha = 0.9 * Math.min(1, 1.6 * (1 - t));
  for (const pass of [0, 1]) {
    for (let i = 0; i < 8; i++) {
      const along = (0.1 + 0.95 * chance(i, 1)) * go * h;
      const aside = (chance(i, 2) - 0.5) * (0.5 + 1.1 * go) * h;
      const r = (0.1 + 0.12 * chance(i, 3) + 0.1 * go) * h * (pass ? 1 : 1.12);
      disc(ctx, c.mouth[0] + along * wx - aside * wy, c.mouth[1] + along * wy + aside * wx + 0.25 * t, r, pass ? C.smoke : C.smokeEdge);
    }
  }
  ctx.restore();
}

/** On top of everything: how much is in there while the fuse burns, and the way that one metre of line would go, to judge others by. */
export function paintCannonSigns(ctx: Ctx, game: Game): void {
  const all = game.cannons;
  if (!all) return;
  for (const c of all.cannons) {
    // Not on the sheet with the pictures of all pieces.
    if (!c.def.fixed) continue;
    if (c.loads.length && game.status !== 'ready') {
      // Beside the mouth, on the lower side.
      const off = (boreOf(c.def).h / 2 + 0.45) * (c.way[0] < 0 ? -1 : 1);
      tag(ctx, Math.min(9.5, Math.max(0.5, c.mouth[0] + off * c.way[1])), Math.max(0.25, c.mouth[1] - off * c.way[0]), `${metresOf(c.loads.reduce((sum, l) => sum + l.mass, 0)).toFixed(1)} m`);
      continue;
    }
    const arc = all.arcOf(c);
    ctx.save();
    ctx.globalAlpha = game.status === 'ready' ? 0.9 : 0.45;
    for (let i = 0; i < arc.length; i += DOT_EVERY) disc(ctx, arc[i][0], arc[i][1], 0.045, COLORS.ink, COLORS.inkEdge, 0.03);
    // Halfway, where it is in the way of nothing that matters.
    const [x, y] = arc[arc.length >> 1];
    tag(ctx, Math.min(9.55, Math.max(0.45, x)), Math.max(0.22, y), '1 m');
    ctx.restore();
  }
}

function tag(ctx: Ctx, x: number, y: number, text: string): void {
  const wide = 0.17 * text.length + 0.2;
  ctx.beginPath();
  ctx.roundRect(x - wide / 2, y - 0.19, wide, 0.38, 0.19);
  ctx.fillStyle = COLORS.ink;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  write(ctx, text, 0.3, COLORS.inkEdge);
  ctx.restore();
}

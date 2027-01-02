import type { Game, Pose } from '../engine';
import { FLOES, LASTS, LAST_CALL, type Sheet } from '../frost';
import type { Rect, Vec } from '../types';
import { COLORS, TAU, strokeMark, type Overlay } from './theme';

/*
 * How a frozen pond looks: pale all the way down, with cracks in it and a rim of frost where the surface was, and a clock on it that
 * runs down. The pale block goes behind the pieces, so that what is frozen in can be seen as well as ever, and the rest in front.
 */

const ICE = {
  top: '#eefaff',
  low: '#b5dcee',
  veil: 'rgba(238, 250, 255, 0.3)',
  crack: 'rgba(255, 255, 255, 0.85)',
  crackEdge: 'rgba(29, 90, 128, 0.3)',
  rim: '#ffffff',
  edge: '#1d5a80',
};

/** How big the dial on the ice is (m), where the pond has room for it. */
const DIAL = 0.3;

/** On the backdrop, which is painted once: what never moves. Frost has nothing of that. */
export function paintFrostStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** Behind the pieces: the ice itself. */
export function paintFrostBack(ctx: CanvasRenderingContext2D, game: Game, _overlay: Overlay, _pose: Pose): void {
  const { frosts } = game;
  if (!frosts) return;
  for (const { rects } of frosts.sheets) {
    for (const { x, y, w, h } of rects) {
      const ice = ctx.createLinearGradient(0, y + h, 0, y);
      ice.addColorStop(0, ICE.top);
      ice.addColorStop(1, ICE.low);
      ctx.fillStyle = ice;
      ctx.fillRect(x, y, w, h);
    }
  }
}

/** In front of the pieces and of what has been drawn: cracks, frost and the clock, and with the frost in hand what it would work on. */
export function paintFrost(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, _pose: Pose): void {
  const { frosts } = game;
  if (!frosts) return;
  const still = overlay.clock === 0;
  ctx.save();
  if (game.level.dark) ctx.globalAlpha = 0.8;
  for (const sheet of frosts.sheets) {
    for (const r of sheet.rects) paintIce(ctx, r);
    paintDial(ctx, sheet, frosts.leftOf(sheet), still);
  }
  if (!still) for (const { rects, at } of frosts.floes) for (const r of rects) paintFloes(ctx, r, (frosts.time - at) / 60 / FLOES);
  if (frosts.aiming) {
    for (const pond of frosts.ponds) for (const r of pond) outline(ctx, r, [0.2, 0.16]);
    for (const { rects } of frosts.sheets) for (const r of rects) outline(ctx, r, []);
  }
  ctx.restore();
}

/** A number that is always the same for the same place, 0..1: nothing here may come from chance. */
const grain = (n: number): number => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

function paintIce(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect): void {
  const top = y + h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h + 0.1);
  ctx.clip();
  // A veil over whatever is in there, so that it looks frozen in and not afloat.
  ctx.fillStyle = ICE.veil;
  ctx.fillRect(x, y, w, h);
  // Cracks that run down from the surface, a few to the metre, and fork once.
  ctx.beginPath();
  for (let i = 0; i * 1.15 + 0.5 < w; i++) {
    const k = Math.round(x * 7) + i;
    const cx = x + 0.5 + i * 1.15 + 0.5 * (grain(k) - 0.5);
    const deep = Math.min(h - 0.1, 0.45 + 0.9 * grain(k + 0.3));
    if (deep < 0.2) continue;
    const lean = 0.5 * (grain(k + 0.6) - 0.5);
    ctx.moveTo(cx, top);
    ctx.lineTo(cx + lean * 0.5, top - deep * 0.45);
    ctx.lineTo(cx + lean * 0.2, top - deep * 0.7);
    ctx.lineTo(cx + lean, top - deep);
    ctx.moveTo(cx + lean * 0.5, top - deep * 0.45);
    ctx.lineTo(cx + lean * 0.5 - 0.22 * Math.sign(lean || 1), top - deep * 0.78);
  }
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  ctx.strokeStyle = ICE.crackEdge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.strokeStyle = ICE.crack;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  ctx.restore();

  // The rim of frost, over the line the water had: flat on top, as that is what things stand on, and ragged underneath.
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + w, top);
  const n = Math.max(2, Math.round(w / 0.28));
  for (let i = n; i >= 0; i--) ctx.lineTo(x + (i * w) / n, top - (i % 2 ? 0.2 : 0.09) - 0.05 * grain(x + i));
  ctx.closePath();
  ctx.fillStyle = ICE.rim;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

/** The six arms of a snowflake. Only the path. */
function flake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const [c, s] = [Math.cos((i * TAU) / 6 + TAU / 4), Math.sin((i * TAU) / 6 + TAU / 4)];
    ctx.moveTo(x, y);
    ctx.lineTo(x + r * c, y + r * s);
    // Two barbs on each, so that it is no asterisk.
    for (const side of [-1, 1]) {
      ctx.moveTo(x + 0.55 * r * c, y + 0.55 * r * s);
      ctx.lineTo(x + 0.55 * r * c + 0.32 * r * Math.cos((i * TAU) / 6 + TAU / 4 + side * 0.9), y + 0.55 * r * s + 0.32 * r * Math.sin((i * TAU) / 6 + TAU / 4 + side * 0.9));
    }
  }
}

/** Where the dial of a sheet goes: at one end of its widest water, just under the rim. The right one, where rising water has no mark of its own, unless there is more frozen in nearby. */
function dialOf({ rects, held }: Sheet): { at: Vec; r: number } {
  const { x, y, w, h } = rects.reduce((a, b) => (b.w > a.w ? b : a));
  const r = Math.min(DIAL, Math.max(0.16, h * 0.3), w / 4);
  const cy = y + h - Math.min(r + 0.4, Math.max(h / 2, r));
  const ends = [x + Math.min(r + 0.3, w / 2), x + w - Math.min(r + 0.3, w / 2)];
  const clear = ends.map((cx) => {
    let least = Infinity;
    for (const body of held.keys()) least = Math.min(least, Math.hypot(body.getPosition().x - cx, body.getPosition().y - cy));
    return least;
  });
  return { at: [clear[0] > clear[1] + 0.3 ? ends[0] : ends[1], cy], r };
}

/** How long it has left: a dial that runs down, and blinks when it is nearly time. */
function paintDial(ctx: CanvasRenderingContext2D, sheet: Sheet, left: number, still: boolean): void {
  const { at: [x, y], r } = dialOf(sheet);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = COLORS.ink;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.2 * (r / DIAL);
  ctx.stroke();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.13 * (r / DIAL);
  ctx.stroke();
  if (still || left > LAST_CALL || Math.floor(left * 8) % 2) {
    ctx.beginPath();
    // From the top, clockwise. Up is up here, so that is backwards.
    ctx.arc(x, y, r, TAU / 4, TAU / 4 - (left / LASTS) * TAU, true);
    ctx.strokeStyle = COLORS.goal;
    ctx.lineCap = 'butt';
    ctx.stroke();
  }
  ctx.beginPath();
  flake(ctx, x, y, r * 0.62);
  ctx.lineCap = 'round';
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.045 * (r / DIAL);
  ctx.stroke();
  ctx.restore();
}

/** Right after the thaw: what is left of the rim, in bits that tip over and sink. `t` runs from 0 to 1. */
function paintFloes(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect, t: number): void {
  if (t < 0 || t >= 1) return;
  const top = y + h;
  ctx.save();
  ctx.globalAlpha *= 1 - t;
  ctx.beginPath();
  for (let i = 0; i * 0.8 + 0.3 < w; i++) {
    const fx = x + 0.4 + i * 0.8 + 0.3 * (grain(x + i) - 0.5);
    const half = Math.min(0.26 + 0.1 * grain(i + 0.4), w / 2);
    const tip = (i % 2 ? 1 : -1) * t * 0.7;
    const fy = top - 0.06 - t * 0.28;
    const [c, s] = [Math.cos(tip) * half, Math.sin(tip) * half];
    ctx.moveTo(fx - c, fy - s);
    ctx.lineTo(fx + c, fy + s);
  }
  ctx.lineCap = 'butt';
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.19;
  ctx.stroke();
  ctx.strokeStyle = ICE.rim;
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.restore();
}

/** With the frost in hand: around the water that a tap would freeze, or the ice it would thaw. */
function outline(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect, dash: number[]): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 0.06, y + 0.06, w - 0.12, h - 0.12);
  ctx.setLineDash(dash);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.17;
  ctx.stroke();
  ctx.strokeStyle = ICE.rim;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.restore();
}

/** A hint: freeze the pond in here. A ring in the water, with a snowflake by it. */
export function paintFrostHint(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  const r = 0.75;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.setLineDash([0.22, 0.171]);
  strokeMark(ctx, 0.08);
  ctx.setLineDash([]);
  // On the side where there is room for it.
  const bx = x + (x > 8.6 ? -1 : 1) * r * 0.75;
  const by = y + r * 0.75;
  ctx.beginPath();
  ctx.arc(bx, by, 0.31, 0, TAU);
  ctx.fillStyle = COLORS.ink;
  ctx.fill();
  ctx.strokeStyle = COLORS.goal;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.beginPath();
  flake(ctx, bx, by, 0.21);
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
}

/** In the picture to share: where the player froze a pond, a ring with a snowflake in it. Only the path. */
export function frostTrace(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.moveTo(x + 0.4, y);
  ctx.arc(x, y, 0.4, 0, TAU);
  for (let i = 0; i < 3; i++) {
    const [c, s] = [0.26 * Math.cos((i * TAU) / 6 + TAU / 4), 0.26 * Math.sin((i * TAU) / 6 + TAU / 4)];
    ctx.moveTo(x - c, y - s);
    ctx.lineTo(x + c, y + s);
  }
}

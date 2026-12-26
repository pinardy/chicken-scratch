import { CRACK_AT, SPILL_TIME, safeDrop, type Egg, type Eggs } from '../eggs';
import { planetAt, pullOn, upOn } from '../planets';
import { turnOf } from '../turns';
import type { PieceDef } from '../types';
import { COLORS, P, SH, TAU, strokeMark } from './theme';

/** Eggs: whole, cracked and spilt. Drawn in units of the egg's radius, y up. */
const E = {
  /** A warm brown shell with speckles, so that an egg is never taken for a dot of cream ink or a cloud. */
  shell: '#eab083',
  shade: '#d08e5f',
  speck: '#8f4f2c',
  edge: '#6b3519',
  inside: '#fdf0dc',
  white: '#fffdf6',
  whiteEdge: '#b9b29c',
  yolk: '#f7a81b',
  yolkEdge: '#a85f08',
};

/** One that hatches is blue (hatching.ts). */
export const BLUE = { shell: '#8fd0cc', shade: '#5ba6a6', speck: '#2f6f73', edge: '#1d4a50' };

/** Outline weight, in radii. */
const LINE = 0.1;
type Ctx = CanvasRenderingContext2D;

export function eggRadius(def: PieceDef): number {
  return def.shape.kind === 'ball' ? def.shape.r : 0.35;
}

/**
 * The outline, blunt end down. It touches the circle that collides at both ends, and stays just inside it
 * at the sides: a full circle would only ever look like a ball.
 */
export function eggPath(ctx: Ctx, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.bezierCurveTo(0.52 * r, r, 0.87 * r, 0.3 * r, 0.87 * r, -0.17 * r);
  ctx.bezierCurveTo(0.87 * r, -0.68 * r, 0.5 * r, -r, 0, -r);
  ctx.bezierCurveTo(-0.5 * r, -r, -0.87 * r, -0.68 * r, -0.87 * r, -0.17 * r);
  ctx.bezierCurveTo(-0.87 * r, 0.3 * r, -0.52 * r, r, 0, r);
  ctx.closePath();
}

/** Called with the outline as the current path, like the skins in pieces.ts. Returns the edge colour. */
export function paintEgg(ctx: Ctx, r: number): string {
  ctx.fillStyle = E.shell;
  ctx.fill();
  ctx.clip();
  ctx.scale(r, r);
  // Shade along the blunt end and one side.
  ctx.beginPath();
  ctx.rect(-1, -1, 2, 2);
  ctx.ellipse(-0.16, 0.16, 0.86, 1.02, 0.1, 0, TAU, true);
  ctx.fillStyle = E.shade;
  ctx.fill('evenodd');
  ctx.fillStyle = E.speck;
  for (const [x, y, size] of [
    [0.12, 0.62, 0.07],
    [-0.3, 0.3, 0.09],
    [0.36, 0.2, 0.1],
    [0.0, -0.08, 0.07],
    [-0.52, -0.24, 0.08],
    [0.3, -0.42, 0.09],
    [-0.16, -0.58, 0.1],
    [0.6, -0.2, 0.06],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fill();
  }
  // The light on the shell.
  ctx.beginPath();
  ctx.ellipse(-0.28, 0.56, 0.1, 0.2, -0.45, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();
  return E.edge;
}

/** Hairline cracks from where the egg was knocked, longer the closer it came. The egg's frame is current. */
export function paintCracks(ctx: Ctx, egg: Egg): void {
  if (egg.worst < CRACK_AT) return;
  const bad = egg.worst > (1 + CRACK_AT) / 2;
  const r = eggRadius(egg.def);
  ctx.save();
  eggPath(ctx, r);
  ctx.clip();
  ctx.rotate(egg.scar);
  ctx.scale(r, r);
  ctx.beginPath();
  // In from the edge at +x.
  const run = (pts: number[][]) => pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  run([[1.05, 0.02], [0.74, 0.14], [0.6, -0.12], [0.36, 0.1]]);
  run([[0.74, 0.14], [0.66, 0.42]]);
  if (bad) {
    run([[0.36, 0.1], [0.2, -0.14], [-0.06, 0.12], [-0.26, -0.06]]);
    run([[0.6, -0.12], [0.5, -0.46], [0.24, -0.5]]);
    run([[0.2, -0.14], [0.02, -0.4]]);
    run([[0.66, 0.42], [0.36, 0.5], [0.22, 0.76]]);
  }
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.09;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

/**
 * How far an egg can fall and live, shown while the player is still thinking: a faint egg that far
 * below the real one.
 */
export function paintSafeDrop(ctx: Ctx, { body, def, limit }: Egg, gravity: number): void {
  const r = eggRadius(def);
  const { x, y } = body.getPosition();
  const up = upOn(body);
  const planet = up && planetAt(body.getWorld(), x, y);
  if (planet) {
    // The same as below, seen from the planet, which stops it if it is nearer than that.
    const pull = pullOn(body)!;
    const drop = safeDrop(limit, Math.hypot(pull.x, pull.y));
    const ground = Math.hypot(x - planet.at[0], y - planet.at[1]) - planet.r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(up[1], up[0]) - Math.PI / 2);
    ctx.setLineDash([0.1, 0.12]);
    ctx.lineCap = 'butt';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(0, -Math.max(r, Math.min(ground, drop - r)));
    strokeMark(ctx, 0.05, 'ink');
    if (drop <= ground - r) {
      ctx.translate(0, -drop);
      eggPath(ctx, r);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.45)';
      ctx.fill();
      strokeMark(ctx, 0.05, 'ink');
    }
    ctx.restore();
    return;
  }
  // Where things fall up it hangs above.
  const way = turnOf(body) < 0 ? -1 : 1;
  const low = y - way * safeDrop(limit, gravity);
  ctx.save();
  ctx.setLineDash([0.1, 0.12]);
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(x, y - way * r);
  ctx.lineTo(x, Math.max(0, low + way * r));
  strokeMark(ctx, 0.05, 'ink');
  if (low >= r) {
    ctx.translate(x, low);
    eggPath(ctx, r);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.45)';
    ctx.fill();
    strokeMark(ctx, 0.05, 'ink');
  }
  ctx.restore();
}

/** Half a shell with a ragged rim, open end up. */
export function halfShell(ctx: Ctx, { shell, speck, edge }: typeof BLUE = E): void {
  const rim = () => {
    ctx.moveTo(-0.84, 0.05);
    for (const [x, y] of [[-0.56, 0.26], [-0.3, 0.0], [0.0, 0.24], [0.28, -0.02], [0.56, 0.22], [0.84, 0.05]]) ctx.lineTo(x, y);
  };
  ctx.beginPath();
  rim();
  ctx.bezierCurveTo(0.84, -0.62, 0.5, -0.86, 0, -0.86);
  ctx.bezierCurveTo(-0.5, -0.86, -0.84, -0.62, -0.84, 0.05);
  ctx.closePath();
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = LINE * 1.2;
  ctx.stroke();
  ctx.fillStyle = speck;
  for (const [x, y] of [[-0.4, -0.3], [0.12, -0.5], [0.42, -0.2]]) {
    ctx.beginPath();
    ctx.arc(x, y, 0.09, 0, TAU);
    ctx.fill();
  }
}

/** The mess. It drops, then spreads; with `still` it is simply there, for people who prefer reduced motion. */
export function paintSpill(ctx: Ctx, { spill, time }: Pick<Eggs, 'spill' | 'time'>, still: boolean): void {
  if (!spill) return;
  const r = eggRadius(spill.egg.def);
  const t = still ? 1 : Math.min(1, (time - spill.at) / SPILL_TIME);
  const drop = Math.min(1, t / 0.55) ** 2;
  const spread = Math.max(0, (t - 0.45) / 0.55);
  const to = spill.on.getWorldPoint({ x: spill.spot[0], y: spill.spot[1] });
  const up = spill.on.getWorldVector({ x: spill.up[0], y: spill.up[1] });
  const lean = Math.atan2(up.y, up.x) - Math.PI / 2;
  // Everything is drawn standing on the surface, so start as far above it as the egg was.
  const from = { x: spill.from[0] - up.x * r * 0.5, y: spill.from[1] - up.y * r * 0.5 };
  ctx.save();
  ctx.translate(from.x + (to.x - from.x) * drop, from.y + (to.y - from.y) * drop);
  ctx.rotate(lean);
  ctx.scale(r, r);
  ctx.lineJoin = 'round';
  const wide = 0.75 + 1.15 * spread;
  const high = 0.75 - 0.4 * spread;
  // A puddle with a flat bottom, wider than it is tall.
  const puddle = () => {
    ctx.beginPath();
    ctx.moveTo(-wide, 0);
    ctx.bezierCurveTo(-wide, high * 0.9, -wide * 0.5, high, 0, high);
    ctx.bezierCurveTo(wide * 0.5, high, wide, high * 0.9, wide, 0);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(SH[0] / r, SH[1] / r);
  puddle();
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  ctx.restore();
  puddle();
  ctx.fillStyle = E.white;
  ctx.fill();
  ctx.strokeStyle = E.whiteEdge;
  ctx.lineWidth = LINE;
  ctx.stroke();
  // The two halves of the shell, tipped away from each other.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * (0.5 + 0.8 * spread), 0.5 + 0.08 * spread);
    ctx.rotate(-side * (0.5 + 0.55 * spread));
    ctx.scale(0.66, 0.66);
    halfShell(ctx, spill.egg.def.hatches ? BLUE : E);
    ctx.restore();
  }
  // Yolk on top, a dome that sags as it spreads.
  ctx.beginPath();
  ctx.ellipse(0, 0.2, 0.48 + 0.1 * spread, 0.55 - 0.08 * spread, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = E.yolk;
  ctx.fill();
  ctx.strokeStyle = E.yolkEdge;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-0.18, 0.46, 0.12, 0.07, 0.5, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.restore();
}

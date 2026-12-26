import type { Game, Pose } from '../engine';
import { EBB, beatOf, coneParts, mouthOf, plannedReach, type Geysers, type Vent } from '../geyser';
import { BOARD_W, type Vec } from '../types';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * Geysers: a cone of rock, on exactly the outline that things collide with (geyser.ts), and a column of water with a head of foam. How far that
 * will get is a pale, dashed column on the backdrop. The dial on the front is one round from jet to jet, with a mark for every second and a blue
 * stretch for as long as each one lasts. That works without any movement, too.
 */
const G = {
  rock: '#a79c92',
  dark: '#83766c',
  light: '#c7bdb2',
  edge: '#43382f',
  hole: '#2d4d5c',
  pool: '#7cc6e0',
  crust: '#e8b45a',
  water: '#a8ddf2',
  waterDeep: '#6fbfe0',
  waterEdge: '#2f7397',
  foam: '#ffffff',
  steam: '255, 255, 255',
  plan: 'rgba(168, 221, 242, 0.3)',
  planHalo: 'rgba(255, 255, 255, 0.8)',
  dial: '#fffaf0',
  left: '#f0c24f',
  soon: '#e0432c',
  jet: '#3d9cc9',
};
type Ctx = CanvasRenderingContext2D;

const sizeOf = ({ def: { shape } }: Vent) => (shape.kind === 'box' ? shape : { w: 1.2, h: 0.4 });
/** A steady 0..1 for drop i, without any state. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 73.1 + k * 157.7) * 19341.377;
  return v - Math.floor(v);
};

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, edge?: string, width = 0.03): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width * 2;
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Several discs as one cloud: all the edges first. */
function cloud(ctx: Ctx, discs: Array<[number, number, number]>, fill: string, edge: string, width = 0.03): void {
  for (const by of [width, 0]) {
    ctx.beginPath();
    for (const [x, y, r] of discs) {
      ctx.moveTo(x + r + by, y);
      ctx.arc(x, y, r + by, 0, TAU);
    }
    ctx.fillStyle = by ? edge : fill;
    ctx.fill();
  }
}

/** From here on the middle of the mouth is at 0, 0, and the jet goes along +y. */
function atMouth(ctx: Ctx, v: Vent, a: number): void {
  const p = v.body.getWorldPoint({ x: 0, y: mouthOf(v.def).top });
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
}

// ------------------------------------------------------------------ the plan

/** On the backdrop: how far each jet will get. */
export function paintPlumes(ctx: Ctx, game: Game, night = false): void {
  for (const v of game.geysers?.vents ?? []) {
    const { half } = v;
    const reach = plannedReach(v, game);
    const n = reach.length;
    ctx.save();
    atMouth(ctx, v, v.body.getAngle());
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    reach.forEach((far, i) => {
      ctx.lineTo(-half + (i * 2 * half) / n, far);
      ctx.lineTo(-half + ((i + 1) * 2 * half) / n, far);
    });
    ctx.lineTo(half, 0);
    if (!night) {
      ctx.fillStyle = G.plan;
      ctx.fill();
    }
    ctx.setLineDash([0.16, 0.16]);
    ctx.lineCap = 'butt';
    for (const [width, color] of night ? [[0.05, 'rgba(168, 221, 242, 0.55)'] as const] : ([[0.1, G.planHalo], [0.045, G.waterEdge]] as const)) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }
}

/** Before anything moves: when the first jets come, at the end of where they get to. */
export function paintJetTimes(ctx: Ctx, game: Game): void {
  for (const v of game.geysers?.vents ?? []) {
    // Not on the sheet with the pictures of all pieces.
    if (!v.def.fixed) continue;
    const { every, first } = beatOf(v.def.geyser!);
    const text = `${[0, 1, 2].map((i) => Number((first + i * every).toFixed(1))).join(' · ')} s`;
    const far = Math.max(...plannedReach(v, game));
    const p = v.body.getWorldPoint({ x: 0, y: mouthOf(v.def).top });
    const [dx, dy] = v.dir;
    ctx.save();
    ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
    const size = 0.36;
    const wide = ctx.measureText(text).width * size + 0.62;
    const inside = (at: number, room: number, most: number) => Math.min(most - room, Math.max(room, at));
    const out = far + 0.32;
    ctx.translate(inside(p.x + dx * out, wide / 2 + 0.05, BOARD_W), inside(p.y + dy * out, 0.32, game.height));
    ctx.beginPath();
    ctx.roundRect(-wide / 2, -0.25, wide, 0.5, 0.25);
    ctx.fillStyle = P.cream;
    ctx.fill();
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.04;
    ctx.stroke();
    // A drop says what it is that comes then.
    const x = -wide / 2 + 0.24;
    ctx.beginPath();
    ctx.moveTo(x, 0.16);
    ctx.quadraticCurveTo(x + 0.12, 0, x + 0.1, -0.05);
    ctx.arc(x, -0.05, 0.1, 0, Math.PI, true);
    ctx.quadraticCurveTo(x - 0.12, 0, x, 0.16);
    ctx.fillStyle = G.jet;
    ctx.fill();
    // Text is the one thing that must not be drawn y-up.
    ctx.scale(size, -size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = P.eye;
    ctx.fillText(text, (x + 0.17) / size, 0.05);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ the vent

/** Ahead of the pieces: the water goes behind what it carries. `still` is for people who prefer less motion. */
export function paintGeysers(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const all = game.geysers;
  if (!all) return;
  for (const v of all.vents) {
    const p = game.pose(game.pieces.find((q) => q.body === v.body)!, pose);
    const { w, h } = sizeOf(v);
    const signs = all.signs(v);
    ctx.save();
    ctx.translate(p.x + SH[0], p.y + SH[1]);
    ctx.rotate(p.a);
    ctx.beginPath();
    for (const part of coneParts(v.def)) trace(ctx, part);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();

    ctx.save();
    atMouth(ctx, v, p.a);
    // On the sheet with all the pieces it is always going.
    if (!v.def.fixed) paintColumn(ctx, { ...v, free: v.free.map(() => v.high), met: v.met.map(() => false), age: 7 }, 1, true);
    else if (all.isOn(v)) paintColumn(ctx, v, 1, still);
    else paintEbb(ctx, game, v, all.since(v) - v.lasts, p.a, still);
    if (signs) paintSigns(ctx, v, signs, still);
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintCone(ctx, v, all.isOn(v) || !v.def.fixed ? 1 : signs);
    ctx.translate(0, -0.1 * h);
    ctx.rotate(-p.a);
    paintDial(ctx, all, v, Math.max(0.13, Math.min(0.3, 0.38 * h, 0.2 * w)), signs > 0);
    ctx.restore();
  }
}

function paintCone(ctx: Ctx, v: Vent, hot: number): void {
  const { w, h } = sizeOf(v);
  const { rim, top, dip } = mouthOf(v.def);
  ctx.beginPath();
  for (const part of coneParts(v.def)) trace(ctx, part);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = G.edge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = G.rock;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Layers of stone, one on top of the other, and what the water has left on the rim.
  const steps = Math.max(2, Math.round(h / 0.22));
  for (let i = 0; i < steps; i++) {
    const y = -h / 2 + (i / steps) * h;
    ctx.beginPath();
    ctx.moveTo(-w / 2, y - 0.01);
    for (let k = 0; k <= 8; k++) ctx.lineTo((k / 8 - 0.5) * w, y + 0.05 + 0.05 * chance(k + 9 * i, 1));
    ctx.lineTo(w / 2, y - 0.01);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? G.light : G.dark;
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) disc(ctx, (chance(i, 2) - 0.5) * w * 0.9, (chance(i, 3) - 0.6) * h, 0.03 + 0.03 * chance(i, 4), i % 2 ? G.light : G.dark);
  // The hole, seen a little from above, with a pool in it.
  const deep = Math.max(0.09, 1.3 * (top - dip));
  for (const [color, rx, ry] of [[G.crust, rim, deep + 0.05], [G.hole, 0.9 * rim, deep], [G.pool, 0.78 * rim, (0.45 + 0.35 * hot) * deep]] as const) {
    ctx.beginPath();
    ctx.ellipse(0, top, rx, ry, 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

/** Bubbles that swell in the mouth, and steam above it. */
function paintSigns(ctx: Ctx, { half, age }: Vent, signs: number, still: boolean): void {
  for (let i = 0; i < 4; i++) {
    const t = still ? 0.35 + 0.12 * i : (age / 45 + i / 4) % 1;
    ctx.globalAlpha = 0.75 * signs * (1 - t);
    disc(ctx, half * (0.9 * chance(i, 5) - 0.45) + 0.08 * Math.sin(5 * t + i), 0.12 + (0.35 + 0.65 * signs) * t, 0.1 + 0.16 * t, `rgb(${G.steam})`);
  }
  ctx.globalAlpha = 1;
  const bubbles = Array.from({ length: 5 }, (_, i): [number, number, number] => {
    const beat = still ? 1 : 0.75 + 0.35 * Math.sin(age * 0.45 + i * 2.1);
    const r = Math.min(0.17, 0.22 * half + 0.04) * (0.35 + 0.65 * signs) * beat * (0.7 + 0.5 * chance(i, 6));
    return [half * (-0.68 + 0.34 * i), -0.03 + 0.1 * signs * beat, r];
  });
  cloud(ctx, bubbles, G.water, G.waterEdge);
  for (const [x, y, r] of bubbles) disc(ctx, x - 0.3 * r, y + 0.3 * r, 0.28 * r, G.foam);
}

/** One round of the dial is the time from jet to jet. At the top one begins, and the blue stretch is how long it goes on. */
function paintDial(ctx: Ctx, all: Geysers, v: Vent, r: number, soon: boolean): void {
  const { left, of } = all.wait(v);
  const on = all.isOn(v);
  const turn = (share: number) => Math.PI / 2 - TAU * share;
  const wedge = (from: number, to: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, turn(from), turn(to), true);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const ring = r - 0.03;
  const face = ring - 0.24 * r;
  disc(ctx, 0, 0, r, G.edge);
  disc(ctx, 0, 0, ring, G.dial);
  wedge(0, v.lasts / of, ring, G.jet);
  disc(ctx, 0, 0, face, G.edge);
  disc(ctx, 0, 0, face - 0.015, soon ? '#ffd9cf' : G.dial);
  // What is left of the round, or of the jet.
  if (on) wedge(all.since(v) / of, v.lasts / of, face - 0.015, G.jet);
  else wedge(Math.max(0.0001, 1 - left / of), 1, face - 0.015, soon ? G.soon : G.left);
  const seconds = of / 60;
  if (r < 0.17 || seconds > 12) return;
  ctx.beginPath();
  for (let s = 0; s < seconds - 0.1; s++) {
    const a = turn(s / seconds);
    ctx.moveTo(face * Math.cos(a), face * Math.sin(a));
    ctx.lineTo(ring * Math.cos(a), ring * Math.sin(a));
  }
  ctx.strokeStyle = G.edge;
  ctx.lineWidth = 0.022;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.lineCap = 'round';
}

// ----------------------------------------------------------------- the water

interface Run {
  x0: number;
  x1: number;
  far: number;
  met: boolean;
  /** Where each of its rays ends, from left to right. */
  ends: Vec[];
}

/** Neighbouring rays that get about as far, or end on the same slope, as one stretch each. */
function runsOf(v: Vent, share: number): Run[] {
  const n = v.free.length;
  const wide = (2 * v.half) / n;
  const runs: Run[] = [];
  v.free.forEach((free, i) => {
    const far = free * share;
    const x0 = -v.half + i * wide;
    let last = runs.at(-1);
    if (!last || last.met !== v.met[i] || Math.abs(last.ends[last.ends.length - 1][1] - far) > 2 * wide) runs.push((last = { x0, x1: x0, far, met: v.met[i], ends: [[x0, far]] }));
    last.x1 = x0 + wide;
    last.far = Math.max(last.far, far);
    last.ends.push([x0 + wide / 2, far]);
  });
  for (const r of runs) r.ends.push([r.x1, r.ends[r.ends.length - 1][1]]);
  return runs;
}

function paintColumn(ctx: Ctx, v: Vent, share: number, still: boolean): void {
  const { age, half } = v;
  const clock = still ? 0 : age;
  const runs = runsOf(v, share);
  const top = Math.max(...runs.map((r) => r.far));
  if (top <= 0.02) return;
  // The sides sway a little on their way up, more so further from the vent.
  const sway = (y: number, side: number) => (still ? 0 : 0.035 * Math.min(1, y) * Math.sin(y * 4.2 - clock * 0.55 + side * 1.7));
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-half, -0.04);
    for (let y = 0; y < runs[0].ends[0][1]; y += 0.3) ctx.lineTo(-half + sway(y, 0), y);
    for (const r of runs) for (const [x, y] of r.ends) ctx.lineTo(x, y);
    const last = runs[runs.length - 1].ends.at(-1)![1];
    for (let y = last - (last % 0.3); y >= 0; y -= 0.3) ctx.lineTo(half + sway(y, 1), y);
    ctx.lineTo(half, -0.04);
    ctx.closePath();
  };
  outline();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = G.waterEdge;
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.fillStyle = G.water;
  ctx.fill();
  ctx.save();
  outline();
  ctx.clip();
  // Streaks that shoot up, slower and shorter towards the top, as the water is.
  const lanes = Math.max(3, Math.round(half / 0.13));
  for (const [width, color] of [[0.09, G.waterDeep], [0.05, G.foam]] as const) {
    ctx.beginPath();
    for (let k = 0; k < lanes; k++) {
      const x = -half + ((k + (color === G.foam ? 0.72 : 0.3)) * 2 * half) / lanes;
      for (let i = 0; i < 4; i++) {
        const t = (clock / 38 + i / 4 + chance(k, color === G.foam ? 7 : 8)) % 1;
        const y = v.high * share * t * (2 - t);
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 0.12 + 0.55 * (1 - t));
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
  // Its head.
  for (const r of runs) {
    const wide = r.x1 - r.x0;
    const n = Math.max(2, Math.round(wide / 0.2));
    const big = r.met ? 0.6 : 1;
    const foam = Array.from({ length: n + 1 }, (_, i): [number, number, number] => {
      const bob = still ? 0 : 0.035 * Math.sin(clock * 0.4 + i * 1.9);
      const mid = 1 - Math.abs((2 * i) / n - 1);
      const y = r.ends[Math.round((i / n) * (r.ends.length - 1))][1];
      return [r.x0 + (i / n) * wide, y + big * (0.12 * mid + bob) - (r.met ? 0.08 : 0.04), big * (0.13 + 0.06 * chance(i, 9)) * Math.min(1, 0.4 + y)];
    });
    cloud(ctx, foam, G.foam, G.waterEdge, 0.035);
  }
  // A puff of foam at the foot.
  cloud(ctx, [-1, -0.5, 0, 0.5, 1].map((k, i): [number, number, number] => [k * half * 0.95, 0.02 + (still ? 0 : 0.02 * Math.sin(clock * 0.6 + 2 * i)), 0.09]), G.foam, G.waterEdge, 0.025);
}

/** It breaks off: the column sinks back into the vent, and what was up there comes down in drops. `t` is in steps. */
function paintEbb(ctx: Ctx, game: Game, v: Vent, t: number, a: number, still: boolean): void {
  if (!(t < EBB)) return;
  const sinks = 9;
  if (t < sinks && !still) paintColumn(ctx, v, 1 - (t / sinks) ** 2, still);
  const { x, y } = game.world.getGravity();
  const [gx, gy] = [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)];
  const s = (still ? 14 : t) / 60;
  ctx.globalAlpha = Math.min(1, 2 - (2 * t) / EBB);
  const n = Math.min(26, Math.round(6 + 3 * v.high));
  for (let i = 0; i < n; i++) {
    const ray = Math.floor(chance(i, 11) * v.free.length);
    const from = v.free[ray] * (0.35 + 0.65 * chance(i, 12));
    const at: Vec = [
      -v.half + ((ray + 0.5) * 2 * v.half) / v.free.length + (chance(i, 13) - 0.5) * 2.4 * s + (gx * s * s) / 2,
      from + (2 * chance(i, 14) - 0.6) * s + (gy * s * s) / 2,
    ];
    if (gy < 0 && at[1] < 0.05) continue;
    drop(ctx, at, 0.05 + 0.045 * chance(i, 15));
  }
  ctx.globalAlpha = 1;
}

function drop(ctx: Ctx, [x, y]: Vec, r: number): void {
  disc(ctx, x, y, r, G.water, G.waterEdge, 0.02);
  disc(ctx, x - 0.25 * r, y + 0.3 * r, 0.3 * r, G.foam);
}

/** Over the shapes: spray where the water hits something, and falling drops on either side of the head. */
export function paintSpray(ctx: Ctx, game: Game, still: boolean): void {
  const all = game.geysers;
  if (!all) return;
  const { x: gx, y: gy } = game.world.getGravity();
  for (const v of all.vents) {
    if (!all.isOn(v)) continue;
    const base = v.body.getWorldPoint({ x: 0, y: mouthOf(v.def).top });
    const [dx, dy] = v.dir;
    for (const r of runsOf(v, 1)) {
      if (r.far < 0.05) continue;
      const n = r.met ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const t = still ? 0.3 + 0.05 * i : (v.age / 26 + i / n) % 1;
        const s = 0.55 * t;
        const side = i % 2 ? 1 : -1;
        // Only outwards, where nothing holds it back.
        const edge = side > 0 ? r.x1 : r.x0;
        const out = edge + side * (0.05 + (1.1 + 1.2 * chance(i, 21)) * s);
        const up = (side > 0 ? r.ends[r.ends.length - 1] : r.ends[0])[1] - (r.met ? 0.12 : 0.02) + (r.met ? 0.4 : 1.6) * s;
        const at: Vec = [base.x + dx * up + dy * out + (gx * s * s) / 2, base.y + dy * up - dx * out + (gy * s * s) / 2];
        ctx.globalAlpha = Math.min(1, 2.4 * (1 - t));
        drop(ctx, at, 0.045 + 0.04 * chance(i, 22));
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** In the dark there is only the edge of it to be seen. */
export function paintNightJets(ctx: Ctx, { geysers }: Game): void {
  for (const v of geysers?.vents ?? []) {
    if (!geysers!.isOn(v)) continue;
    ctx.save();
    atMouth(ctx, v, v.body.getAngle());
    ctx.beginPath();
    ctx.moveTo(-v.half, 0);
    for (const r of runsOf(v, 1)) for (const [x, y] of r.ends) ctx.lineTo(x, y);
    ctx.lineTo(v.half, 0);
    ctx.fillStyle = 'rgba(168, 221, 242, 0.4)';
    ctx.fill();
    ctx.restore();
  }
}

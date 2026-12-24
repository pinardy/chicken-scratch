import { PUFF_TIME, type Burrow, type Burrows } from '../burrows';
import type { Pose } from '../engine';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU } from './theme';

type Ctx = CanvasRenderingContext2D;

/**
 * Burrows: a bank of earth with a hole in the top, seen from the side. Every way out has a sign of its own, and
 * whatever leads there carries the same one. Arrows say which way things go: into the hole, or out of it. Where
 * nothing can go in there is a hatch over the hole, as things come to rest on it.
 */
const B = {
  soil: '#8a5530',
  soilLight: '#a06a3d',
  soilDark: '#63391f',
  edge: '#3b2011',
  grass: '#58a546',
  grassLight: '#80ca62',
  hole: '#2a160c',
  holeDeep: '#160a05',
  arrow: '#ffe3a1',
  hatch: '#cf9558',
  hatchEdge: '#6b431f',
  dirt: '#8a5530',
  dust: 'rgba(214, 178, 130, 0.75)',
};

/** Shapes first, colours second: the signs can be told apart without the colours. */
const SIGNS: Array<(ctx: Ctx, r: number) => void> = [carrot, mushroom, leaf, acorn, berry, corncob];

/** The ones that never change, for the backdrop. */
export function paintBurrows(ctx: Ctx, { burrows }: Burrows): void {
  for (const pass of ['shadow', 'body'] as const) for (const b of burrows) if (b.def.fixed) paintBurrow(ctx, b, pass);
}

/**
 * On the live layer, over the pieces and the ink: whatever is in a hole is behind the earth in front of it. So
 * the burrow is painted once more over the lot, but only while there is something in it.
 */
export function paintBurrowFronts(ctx: Ctx, all: Burrows, still: boolean): void {
  for (const b of all.burrows) {
    if (!b.def.fixed || [...b.visits.values()].some((v) => v.state !== 'shut')) paintBurrow(ctx, b, 'body');
  }
  for (const p of all.puffs) paintPuff(ctx, p, all.time - p.time, still);
}

/** Seconds since, or null once it has settled. */
function paintPuff(ctx: Ctx, { at, up, size }: Burrows['puffs'][number], age: number, still: boolean): void {
  if (age >= PUFF_TIME) return;
  // Without movement it is a cloud that fades where it is.
  const t = still ? 0.12 : age;
  const fade = 1 - age / PUFF_TIME;
  const k = 0.6 + 0.6 * size;
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(Math.atan2(up[1], up[0]) - Math.PI / 2);
  ctx.globalAlpha = fade;
  ctx.fillStyle = B.dust;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(side * (0.4 + i * 0.16 + t * (0.8 + i * 0.5)) * k, (0.05 + t * (1.1 - 0.3 * i)) * k, (0.1 + 0.28 * t + 0.02 * i) * k, 0, TAU);
      ctx.fill();
    }
  }
  ctx.fillStyle = B.dirt;
  for (let i = 0; i < 8; i++) {
    const lean = (i - 3.5) / 3.5;
    const x = lean * (0.45 + 1.9 * t) * k;
    const y = ((3.2 - 1.2 * Math.abs(lean)) * t * (0.8 + 0.07 * ((i * 5) % 4)) - 5 * t * t) * k + 0.05;
    ctx.beginPath();
    ctx.arc(x, y, 0.035 + 0.012 * (i % 3), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function paintBurrow(ctx: Ctx, b: Burrow, pass: 'shadow' | 'body'): void {
  const { w, h, mouth } = b;
  const at: Pose = { x: b.def.x, y: b.def.y, a: b.body.getAngle() };
  ctx.save();
  if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
  ctx.translate(at.x, at.y);
  ctx.rotate(at.a);
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.clip();
  ctx.fillStyle = B.soil;
  ctx.fill();
  paintSoil(ctx, b.def, w, h);
  // Grass on the banks either side of the hole.
  const turf = Math.min(0.12, h * 0.2);
  ctx.fillStyle = B.grass;
  ctx.fillRect(-w / 2, h / 2 - turf, w, turf);
  ctx.beginPath();
  for (let x = -w / 2; x <= w / 2 + 0.05; x += 0.15) {
    ctx.moveTo(x + 0.08, h / 2 - turf);
    ctx.arc(x, h / 2 - turf, 0.08, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = B.grassLight;
  ctx.fillRect(-w / 2, h / 2 - 0.04, w, 0.04);

  // The hole, as deep as the bank allows.
  const deep = h * 0.86;
  holePath(ctx, mouth, h / 2, deep);
  ctx.fillStyle = B.hole;
  ctx.fill();
  holePath(ctx, mouth * 0.72, h / 2, deep * 0.8);
  ctx.fillStyle = B.holeDeep;
  ctx.fill();
  holePath(ctx, mouth, h / 2, deep);
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  if (!b.to) paintHatch(ctx, mouth, h);
  ctx.restore();
  ctx.beginPath();
  ctx.rect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04);
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  paintSigns(ctx, b);
  ctx.restore();
}

/** Pebbles and roots, the same every time. */
function paintSoil(ctx: Ctx, { x, y }: PieceDef, w: number, h: number): void {
  const n = Math.round(12 * w * h);
  for (let i = 0; i < n; i++) {
    const u = Math.abs(Math.sin(i * 12.9 + x * 7.1 + y * 3.3) * 43758.5) % 1;
    const v = Math.abs(Math.sin(i * 78.2 + x * 1.7 + y * 9.1) * 12543.1) % 1;
    ctx.beginPath();
    ctx.ellipse((u - 0.5) * w, (v - 0.55) * h, 0.05 + 0.03 * u, 0.03, 0, 0, TAU);
    ctx.fillStyle = i % 2 ? B.soilDark : B.soilLight;
    ctx.fill();
  }
}

/** Straight sides at the top, so that the width of the hole is plain to see, and round at the bottom. */
function holePath(ctx: Ctx, half: number, top: number, deep: number): void {
  const r = Math.min(half, deep * 0.75);
  ctx.beginPath();
  ctx.moveTo(-half, top + 0.1);
  ctx.lineTo(-half, top - deep + r);
  ctx.quadraticCurveTo(-half, top - deep, -half + r, top - deep);
  ctx.lineTo(half - r, top - deep);
  ctx.quadraticCurveTo(half, top - deep, half, top - deep + r);
  ctx.lineTo(half, top + 0.1);
  ctx.closePath();
}

/** Two flaps that open outwards only. */
function paintHatch(ctx: Ctx, half: number, h: number): void {
  const thick = Math.min(0.11, h * 0.2);
  ctx.fillStyle = B.hatch;
  ctx.fillRect(-half, h / 2 - thick, 2 * half, thick);
  ctx.strokeStyle = B.hatchEdge;
  ctx.lineWidth = 0.03;
  ctx.strokeRect(-half, h / 2 - thick, 2 * half, thick);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(0, h / 2 - thick);
  ctx.stroke();
}

function paintSigns(ctx: Ctx, b: Burrow): void {
  const { into, outOf, mouth, h } = b;
  const face = h - 0.06;
  const mid = b.to ? 0 : -0.04;
  if (into === outOf || into === null || outOf === null) {
    const n = into ?? outOf;
    // One that leads nowhere, and that nothing leads to: a hatch and no sign.
    if (n === null) return;
    const r = Math.min(0.3, face / 2, mouth * 0.44);
    const gap = (r + mouth) / 2;
    const size = Math.min(0.17, (mouth - r) * 0.36);
    arrow(ctx, [-gap, mid], size, into !== null);
    arrow(ctx, [gap, mid], size, outOf === null);
    paintBurrowSign(ctx, n, [0, mid], r, b.body.getAngle());
    return;
  }
  const r = Math.min(0.26, face / 2, mouth * 0.29);
  const size = Math.min(0.15, mouth * 0.13);
  for (const [n, side, down] of [[into, -1, true], [outOf, 1, false]] as const) {
    arrow(ctx, [side * mouth * 0.8, mid], size, down);
    paintBurrowSign(ctx, n, [side * mouth * 0.34, mid], r, b.body.getAngle());
  }
}

/** Down into the hole, or up out of it. */
function arrow(ctx: Ctx, [x, y]: Vec, size: number, down: boolean): void {
  if (size < 0.03) return;
  const k = down ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.62, y + k * size * 0.1);
  ctx.lineTo(x, y + k * size);
  ctx.lineTo(x + size * 0.62, y + k * size * 0.1);
  ctx.moveTo(x, y + k * size);
  ctx.lineTo(x, y - k * size);
  ctx.strokeStyle = B.arrow;
  ctx.lineWidth = size * 0.42;
  ctx.stroke();
}

/** A round board with a picture on it. It stays upright however the burrow is turned. */
export function paintBurrowSign(ctx: Ctx, n: number, [x, y]: Vec, r: number, turned = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-turned);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = Math.min(0.035, r * 0.14);
  ctx.stroke();
  SIGNS[n % SIGNS.length](ctx, r * 0.8);
  ctx.restore();
}

// --------------------------------------------------------------------- signs

/** Each fits a circle of radius r. */
function shape(ctx: Ctx, color: string, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = color;
  ctx.fill();
}

function carrot(ctx: Ctx, r: number): void {
  shape(ctx, '#3f8f35', () => {
    for (const a of [-0.55, 0, 0.55]) ctx.ellipse(0.42 * r * Math.sin(a), 0.72 * r, 0.13 * r, 0.36 * r, -a, 0, TAU);
  });
  shape(ctx, '#e8741a', () => {
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(-0.52 * r, 0.1 * r, -0.42 * r, 0.42 * r);
    ctx.quadraticCurveTo(0, 0.66 * r, 0.42 * r, 0.42 * r);
    ctx.quadraticCurveTo(0.52 * r, 0.1 * r, 0, -r);
  });
}

function mushroom(ctx: Ctx, r: number): void {
  shape(ctx, '#c9a77a', () => ctx.roundRect(-0.24 * r, -0.85 * r, 0.48 * r, 1.1 * r, 0.16 * r));
  shape(ctx, '#c22f2f', () => {
    ctx.moveTo(-0.95 * r, 0);
    ctx.bezierCurveTo(-0.95 * r, 1.15 * r, 0.95 * r, 1.15 * r, 0.95 * r, 0);
    ctx.closePath();
  });
  shape(ctx, '#fff6e3', () => {
    for (const [x, y, k] of [[-0.45, 0.27, 0.15], [0.08, 0.56, 0.16], [0.52, 0.25, 0.14]]) {
      ctx.moveTo((x + k) * r, y * r);
      ctx.arc(x * r, y * r, k * r, 0, TAU);
    }
  });
}

function leaf(ctx: Ctx, r: number): void {
  shape(ctx, '#2e7d32', () => {
    ctx.moveTo(-0.75 * r, -0.75 * r);
    ctx.quadraticCurveTo(-0.95 * r, 0.75 * r, 0.8 * r, 0.8 * r);
    ctx.quadraticCurveTo(0.75 * r, -0.95 * r, -0.75 * r, -0.75 * r);
  });
  ctx.beginPath();
  ctx.moveTo(-0.85 * r, -0.85 * r);
  ctx.lineTo(0.45 * r, 0.45 * r);
  ctx.strokeStyle = '#d5efb8';
  ctx.lineWidth = 0.13 * r;
  ctx.stroke();
}

function acorn(ctx: Ctx, r: number): void {
  shape(ctx, '#b9742c', () => {
    ctx.moveTo(-0.55 * r, 0.1 * r);
    ctx.bezierCurveTo(-0.55 * r, -0.6 * r, -0.15 * r, -0.75 * r, 0, -r);
    ctx.bezierCurveTo(0.15 * r, -0.75 * r, 0.55 * r, -0.6 * r, 0.55 * r, 0.1 * r);
  });
  shape(ctx, '#5a3421', () => {
    ctx.rect(-0.09 * r, 0.5 * r, 0.18 * r, 0.48 * r);
    ctx.moveTo(-0.75 * r, 0.05 * r);
    ctx.bezierCurveTo(-0.7 * r, 0.85 * r, 0.7 * r, 0.85 * r, 0.75 * r, 0.05 * r);
  });
}

function berry(ctx: Ctx, r: number): void {
  shape(ctx, '#5b3fa8', () => {
    for (const [x, y] of [[-0.42, 0.18], [0.42, 0.18], [0, -0.5]]) {
      ctx.moveTo((x + 0.42) * r, y * r);
      ctx.arc(x * r, y * r, 0.42 * r, 0, TAU);
    }
  });
  shape(ctx, '#2e7d32', () => {
    ctx.ellipse(-0.3 * r, 0.76 * r, 0.32 * r, 0.14 * r, -0.4, 0, TAU);
    ctx.ellipse(0.3 * r, 0.76 * r, 0.32 * r, 0.14 * r, 0.4, 0, TAU);
  });
}

function corncob(ctx: Ctx, r: number): void {
  shape(ctx, '#e2ab22', () => ctx.ellipse(0, 0.12 * r, 0.42 * r, 0.86 * r, 0, 0, TAU));
  shape(ctx, '#3f8f35', () => {
    for (const k of [-1, 1]) {
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(k * 0.95 * r, -0.5 * r, k * 0.7 * r, 0.45 * r);
      ctx.quadraticCurveTo(k * 0.2 * r, -0.1 * r, 0, -r);
    }
  });
}

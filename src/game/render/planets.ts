import type { Planet } from '../planets';
import { BOARD_W, type PieceDef, type Vec } from '../types';
import { disc } from './dusk';
import { FLOOR_BAND, TAU } from './theme';

/**
 * Little planets, the rings they pull in, and the evening sky they hang in. Each planet is a tiny round farm, with everything on it painted
 * inside its circle, as what sticks out would look solid.
 */
type Ctx = CanvasRenderingContext2D;

const S = {
  skyTop: '#454389',
  skyMid: '#8c6fb4',
  skyLow: '#f2b7a0',
  star: '#fff6d6',
  hillFar: '#9c83b8',
  hillNear: '#7f78a8',
  barn: '#6d5a92',
  window: '#ffdf8a',
  grass: '#5b8f6b',
  grassLight: '#7fb083',
  soil: '#6a4a52',
  soilDark: '#573b45',
  ring: 'rgba(255, 246, 214, 0.13)',
  edge: 'rgba(255, 248, 226, 0.9)',
  dark: 'rgba(52, 40, 92, 0.55)',
};

/** Each planet has the colours of one of these: its meadow, its field, the furrows in it, and its edge. */
const FARMS = [
  { meadow: '#7cc05c', light: '#a5dc7c', field: '#e3b95a', furrow: '#c2923a', edge: '#3f7a35' },
  { meadow: '#e2a34a', light: '#f6c877', field: '#a9713f', furrow: '#8a572c', edge: '#8f5a1d' },
  { meadow: '#5fb39b', light: '#93d8c0', field: '#c9a2dc', furrow: '#a377bd', edge: '#2f7464' },
  { meadow: '#d9836f', light: '#f3ad98', field: '#8fbf62', furrow: '#6c9c44', edge: '#8c3f31' },
];

/** One of them goes by where it is, so that it keeps its looks for as long as it stays there. */
const farmOf = ({ x, y }: PieceDef) => FARMS[Math.abs(Math.round(x * 3 + y * 4)) % FARMS.length];

/** How many arrowheads stand behind each other for how strong a pull. */
const barbsFor = (pull: number): number => (pull < 13 ? 1 : pull < 24 ? 2 : 3);

// ----------------------------------------------------------------- rings

/**
 * All the rings: a pale round of air, its edge, arrows towards the ground, and a dotted line where one planet takes over from another.
 * `dark` is for the ones on the dark of night: moonlight, without the air.
 */
export function paintRings(ctx: Ctx, planets: readonly Planet[], dark = false): void {
  ctx.save();
  if (dark) ctx.globalAlpha = 0.45;
  ctx.beginPath();
  for (const { at: [x, y], reach } of planets) {
    ctx.moveTo(x + reach, y);
    ctx.arc(x, y, reach, 0, TAU);
  }
  ctx.fillStyle = S.ring;
  if (!dark) ctx.fill();

  /** Is this planet the one that counts there? */
  const rules = (p: Planet, x: number, y: number) =>
    planets.every((q) => {
      const e = Math.hypot(x - q.at[0], y - q.at[1]);
      return q === p || e >= q.reach || e - q.r >= Math.hypot(x - p.at[0], y - p.at[1]) - p.r;
    });

  for (const p of planets) {
    const { at: [px, py], r, reach, pull } = p;
    // The edge, in dashes that stop where the ring of a nearer planet begins.
    const n = Math.round((reach * TAU) / 0.4);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 0.55) / n) * TAU];
      if (!rules(p, px + reach * Math.cos((a + b) / 2), py + reach * Math.sin((a + b) / 2))) continue;
      ctx.moveTo(px + reach * Math.cos(a), py + reach * Math.sin(a));
      ctx.arc(px, py, reach, a, b);
    }
    lines(ctx, 0.055);
    // Arrows, in rows from the edge to just above the ground.
    const rows = Math.max(1, Math.round((reach - r) / 0.85));
    const barbs = barbsFor(pull);
    ctx.beginPath();
    for (let row = 0; row < rows; row++) {
      const d = reach - 0.42 - (row * (reach - r - 0.5)) / rows;
      const m = Math.max(6, Math.round((d * TAU) / 1.9));
      for (let i = 0; i < m; i++) {
        const a = ((i + (row % 2) / 2) / m) * TAU + 0.26;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        if (!rules(p, px + d * c, py + d * s)) continue;
        for (let k = 0; k < barbs; k++) {
          const e = d - k * 0.13;
          const point = (out: number, side: number): Vec => [px + (e + out) * c - side * s, py + (e + out) * s + side * c];
          ctx.moveTo(...point(0.12, 0.14));
          ctx.lineTo(...point(0, 0));
          ctx.lineTo(...point(0.12, -0.14));
        }
      }
    }
    lines(ctx, 0.05);
  }

  // Where they meet.
  ctx.beginPath();
  planets.forEach((p, i) => {
    for (const q of planets.slice(i + 1)) for (const [x, y] of borderOf(p, q)) if (rules(p, x, y)) {
      ctx.moveTo(x + 0.045, y);
      ctx.arc(x, y, 0.045, 0, TAU);
    }
  });
  ctx.fillStyle = S.edge;
  ctx.fill();
  ctx.restore();
}

function lines(ctx: Ctx, width: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, w] of [[S.dark, width + 0.045], [S.edge, width]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
}

/** Dots where the ground of both is as far away, as far as both rings go. */
export function borderOf(p: Planet, q: Planet): Vec[] {
  const [dx, dy] = [q.at[0] - p.at[0], q.at[1] - p.at[1]];
  const far = Math.hypot(dx, dy);
  const more = q.r - p.r;
  if (far >= p.reach + q.reach || far <= Math.abs(more)) return [];
  const turn = Math.atan2(dy, dx);
  const out: Vec[] = [];
  let last: Vec | null = null;
  for (let a = -Math.PI; a < Math.PI; a += 0.004) {
    // d - p.r = |x - q| - q.r, for a spot at d from p in that direction.
    const under = 2 * (far * Math.cos(a) + more);
    const d = (far * far - more * more) / under;
    if (under <= 0 || d > p.reach || d + more > q.reach) continue;
    const at: Vec = [p.at[0] + d * Math.cos(turn + a), p.at[1] + d * Math.sin(turn + a)];
    if (last && Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.22) continue;
    out.push(at);
    last = at;
  }
  return out;
}

// --------------------------------------------------------------- planets

/** A tiny round farm, in its own frame and exactly as round as it is solid. */
export function paintPlanet(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind !== 'ball') return;
  const { r } = def.shape;
  const f = farmOf(def);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = f.meadow;
  ctx.fill();
  ctx.clip();
  // From here on one unit is its radius.
  ctx.scale(r, r);

  // A field with furrows that go round with the ground.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-0.36, 0.2, 0.5, 0.36, 0.5, 0, TAU);
  ctx.fillStyle = f.field;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = f.furrow;
  ctx.lineWidth = 0.045;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(0.5, -0.9, 0.86 + i * 0.14, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  // A pond, and a path from it to the barn.
  ctx.beginPath();
  ctx.moveTo(-0.24, -0.5);
  ctx.quadraticCurveTo(0.1, -0.36, 0.3, 0.12);
  ctx.strokeStyle = f.light;
  ctx.lineWidth = 0.09;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-0.34, -0.52, 0.24, 0.14, -0.35, 0, TAU);
  ctx.fillStyle = '#6db9dd';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.38, -0.49, 0.1, 0.035, -0.35, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.fill();

  // The barn.
  ctx.fillStyle = '#c64f41';
  ctx.fillRect(0.2, 0.16, 0.36, 0.24);
  ctx.beginPath();
  for (const [x, y] of [[0.15, 0.38], [0.22, 0.52], [0.38, 0.62], [0.54, 0.52], [0.61, 0.38]]) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = '#7f3a33';
  ctx.fill();
  ctx.fillStyle = '#fbeccb';
  ctx.fillRect(0.32, 0.16, 0.12, 0.15);

  // Bushes.
  for (const [x, y, k] of [[0.36, -0.42, 0.1], [0.5, -0.34, 0.08], [0.44, -0.54, 0.07], [-0.02, 0.66, 0.08], [0.1, 0.7, 0.06]]) {
    disc(ctx, x, y - 0.02, k, f.edge);
    disc(ctx, x - 0.015, y + 0.02, k * 0.72, f.light);
  }
  ctx.restore();

  // The grass all round, with tufts that point inwards, and the night side of it.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  ctx.strokeStyle = f.light;
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.07, 0, TAU);
  ctx.stroke();
  const n = Math.round((TAU * r) / 0.19);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    ctx.moveTo((r - 0.13) * Math.cos(a) + 0.065, (r - 0.13) * Math.sin(a));
    ctx.arc((r - 0.13) * Math.cos(a), (r - 0.13) * Math.sin(a), 0.065, 0, TAU);
  }
  ctx.fillStyle = f.light;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.01, 0, TAU);
  ctx.arc(-0.2 * r, 0.24 * r, r * 1.06, 0, TAU, true);
  ctx.fillStyle = 'rgba(48, 34, 92, 0.26)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.025, 0, TAU);
  ctx.strokeStyle = f.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------- sky

/** The last of the daylight, with the ordinary farm far down below. `rnd` is this level's own, and `at` where the farm has its sun. */
export function paintEvening(ctx: Ctx, rnd: () => number, height: number, [mx, my]: Vec): void {
  const sky = ctx.createLinearGradient(0, height, 0, 0);
  sky.addColorStop(0, S.skyTop);
  sky.addColorStop(0.55, S.skyMid);
  sky.addColorStop(1, S.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);
  for (let i = 0; i < Math.round(height * 5); i++) {
    const [x, y] = [rnd() * BOARD_W, 4 + rnd() * (height - 4.1)];
    ctx.globalAlpha = Math.min(1, 0.15 + ((y - 4) / height) * 1.2);
    disc(ctx, x, y, 0.018 + 0.024 * rnd() ** 3, S.star);
  }
  ctx.globalAlpha = 1;
  // A thin new moon.
  ctx.beginPath();
  ctx.arc(mx, my, 0.42, -Math.PI * 0.75, Math.PI * 0.25);
  ctx.arc(mx - 0.13, my + 0.13, 0.4, Math.PI * 0.16, -Math.PI * 0.66, true);
  ctx.closePath();
  ctx.fillStyle = S.star;
  ctx.fill();

  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  const far = (x: number) => 1.3 + 0.35 * Math.sin(x * 0.55 + ph[0]) + 0.12 * Math.sin(x * 1.3 + ph[1]);
  const near = (x: number) => 0.62 + 0.22 * Math.sin(x * 0.75 + ph[2]) + 0.09 * Math.sin(x * 1.8 + ph[0]);
  const hill = (f: (x: number) => number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, -FLOOR_BAND);
    for (let x = 0; x <= BOARD_W + 0.01; x += 0.1) ctx.lineTo(x, f(x));
    ctx.lineTo(BOARD_W, -FLOOR_BAND);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill(far, S.hillFar);
  // The barn down there has its light on.
  const bx = rnd() < 0.5 ? 1.2 + rnd() * 1.6 : 7.2 + rnd() * 1.6;
  const by = far(bx) - 0.05;
  ctx.fillStyle = S.barn;
  ctx.beginPath();
  for (const [x, y] of [[-0.34, 0], [-0.34, 0.36], [-0.27, 0.54], [0, 0.66], [0.27, 0.54], [0.34, 0.36], [0.34, 0]]) ctx.lineTo(bx + x, by + y);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(bx + 0.42, by, 0.2, 0.6);
  ctx.fillStyle = S.window;
  ctx.fillRect(bx - 0.07, by + 0.3, 0.14, 0.12);
  hill(near, S.hillNear);

  // The floor. Its top edge is exactly y = 0, where things come to rest.
  ctx.fillStyle = S.soil;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, FLOOR_BAND);
  ctx.fillStyle = S.soilDark;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * BOARD_W, -0.24 - rnd() * 0.17, 0.05 + rnd() * 0.05, 0.022, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = S.grass;
  ctx.fillRect(0, -0.13, BOARD_W, 0.13);
  ctx.beginPath();
  for (let x = 0; x < BOARD_W + 0.2; x += 0.17) {
    ctx.moveTo(x + 0.1, -0.13);
    ctx.arc(x, -0.13, 0.1, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = S.grassLight;
  ctx.fillRect(0, -0.04, BOARD_W, 0.04);
}

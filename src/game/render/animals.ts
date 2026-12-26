import type { Body } from 'planck';
import { animalParts, crowParts, dogParts, facing, goatParts, pigParts, sheepParts } from '../animals';
import type { Crow, Crows } from '../crow';
import type { Game, PieceInstance, Pose } from '../engine';
import { TELL, LUNGE, goatDots, type Goat } from '../goat';
import { dist, lerp } from '../geometry';
import type { Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/**
 * The goat and the crow. Both are painted in a frame of their own, one unit long and facing right, on exactly the
 * outline that they collide with (animals.ts). Only a goat about to butt sticks his neck out of it.
 */
const A = {
  coat: '#f3ead6',
  edge: '#6f5a3c',
  patch: '#b98d5a',
  hoof: '#4a3322',
  horn: '#8c7350',
  hornRing: 'rgba(43, 26, 18, 0.45)',
  muzzle: '#e3c9a8',
  collar: '#b5392c',
  bell: '#f0c24f',
  bellEdge: '#a87c16',
  crow: '#343a55',
  crowEdge: '#171a2b',
  sheen: '#4d5780',
  feather: 'rgba(200, 212, 255, 0.35)',
  beak: '#8d8794',
  bark: '#7a5230',
  barkLight: '#a87848',
};

type Ctx = CanvasRenderingContext2D;

const GOAT = goatParts(1, 1);
const CROW = crowParts(1, 1);
/** How far down the head goes, about where the neck begins (radians), and how far he jumps forward with it. */
const BOW = -1.15;
const NECK: Vec = [0.23, 0.17];
const JUMP = 0.12;

function shape(ctx: Ctx, parts: Vec[][], fill: string, edge?: string, width = 0.04): void {
  ctx.beginPath();
  for (const part of parts) trace(ctx, part);
  // Edge first: filling over it leaves only the outer half, so the joins between parts don't show.
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  ctx.fill();
}

function dot(ctx: Ctx, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function stroke(ctx: Ctx, pts: Vec[], color: string, width: number): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Those that stand or sit there. `still` for people who prefer less movement. */
export function paintAnimals(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  if (!game.goats && !game.crows) return;
  for (const pass of ['shadow', 'body'] as const) {
    const put = (def: { body: Goat['body'] }, dir: number, w: number, paint: () => void) => {
      const p = game.pose(game.pieces.find((q) => q.body === def.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.scale(dir * w, w);
      paint();
      ctx.restore();
    };
    for (const g of game.goats?.goats ?? []) put(g, g.dir, g.w, () => paintGoat(ctx, g, still, pass === 'shadow'));
    for (const c of game.crows?.crows ?? []) {
      const home = c.mood === 'sits';
      put(c, c.dir, c.w, () => {
        if (pass === 'shadow') return shape(ctx, home ? [...CROW.perch, ...CROW.bird] : CROW.perch, COLORS.shadow);
        paintPerch(ctx, c.w);
        if (!home) return;
        // Something is in his place, and he is only a guest there.
        if (!c.solid) ctx.globalAlpha = 0.6;
        paintSitting(ctx, c);
      });
    }
  }
}

/** For the dark, in which there are only outlines: without a crow who is away, and the head of a goat while it is down. */
export function outlineOf(game: Game, { def, body }: PieceInstance): Vec[][] {
  const crow = game.crows?.crows.find((c) => c.body === body);
  if (crow && crow.mood !== 'sits') return crowParts(crow.w, crow.dir).perch;
  const pig = game.pigs?.pigs.find((p) => p.body === body);
  if (pig) return pigParts(pig.w, pig.dir);
  const dog = game.herd?.dogs.find((d) => d.body === body);
  if (dog) return dogParts(dog.w, dog.dir);
  const sheep = game.herd?.sheep.find((s) => s.body === body);
  if (sheep) return sheepParts(sheep.w, sheep.dir);
  if (game.hush?.isAwake(body) && def.shape.kind === 'dog') return dogParts(def.shape.w, facing(def));
  const goat = game.goats?.goats.find((g) => g.body === body);
  return goat && butting(goat, true).down ? goatParts(goat.w, goat.dir).trunk : animalParts(def);
}

/** 0..1: how far the head is down, and how far forward he is. */
function butting({ mood, since }: Goat, still: boolean): { down: number; jump: number } {
  if (mood === 'horns') return { down: still ? 1 : Math.min(1, since / (0.5 * TELL)), jump: still ? 0 : -0.35 * Math.min(1, since / TELL) };
  if (mood === 'rest' && since < 2 * LUNGE) return { down: still ? 1 : Math.min(1, 2 - since / LUNGE), jump: still ? 0 : Math.max(0, 1 - since / LUNGE) };
  return { down: 0, jump: 0 };
}

function paintGoat(ctx: Ctx, goat: Goat, still: boolean, shadow: boolean): void {
  const { down, jump } = butting(goat, still);
  const thin = 0.05 / goat.w;
  const at = (paint: () => void) => {
    ctx.save();
    ctx.translate(jump * JUMP + NECK[0], NECK[1] - 0.05 * down);
    ctx.rotate(BOW * down);
    ctx.translate(-NECK[0], -NECK[1]);
    paint();
    ctx.restore();
  };
  const horns = GOAT.head.slice(2);
  const skull = GOAT.head.slice(0, 2);
  // His feet stay where they are.
  const lean = () => ctx.transform(1, 0, (jump * JUMP) / 0.6, 1, (jump * JUMP * 0.425) / 0.6, 0);
  if (shadow) {
    at(() => shape(ctx, GOAT.head, COLORS.shadow));
    lean();
    return shape(ctx, GOAT.trunk, COLORS.shadow);
  }
  // All edges first, so that none runs across him.
  at(() => shape(ctx, GOAT.head, A.edge, A.edge, thin));
  ctx.save();
  lean();
  shape(ctx, GOAT.trunk, A.coat, A.edge, thin);
  ctx.save();
  ctx.clip();
  shape(ctx, [[[-0.36, 0.2], [-0.3, 0.02], [-0.17, -0.04], [-0.05, 0], [0.02, 0.2]]], A.patch);
  shape(ctx, [[[-0.6, -0.36], [0.6, -0.36], [0.6, -0.5], [-0.6, -0.5]]], A.hoof);
  stroke(ctx, [[-0.21, -0.11], [-0.25, -0.02]], A.edge, 0.014);
  stroke(ctx, [[0.05, -0.12], [0.09, -0.02]], A.edge, 0.014);
  // Collar.
  stroke(ctx, [[0.08, 0.1], [0.2, 0.0], [0.27, 0.02]], A.collar, 0.045);
  ctx.restore();
  ctx.restore();
  at(() => {
    shape(ctx, horns, A.horn);
    for (const pts of [[[0.21, 0.31], [0.29, 0.32]], [[0.18, 0.355], [0.245, 0.375]], [[0.15, 0.375], [0.16, 0.425]]] as Vec[][]) stroke(ctx, pts, A.hornRing, 0.014);
    shape(ctx, skull, A.coat);
    ctx.save();
    ctx.clip();
    shape(ctx, [[[0.4, -0.02], [0.41, 0.2], [0.55, 0.2], [0.55, -0.02]]], A.muzzle);
    shape(ctx, [[[0.31, 0.075], [0.45, 0.03], [0.38, -0.1]]], A.patch);
    ctx.restore();
    // Ear, laid back.
    shape(ctx, [[[0.26, 0.22], [0.2, 0.2], [0.13, 0.13], [0.22, 0.15]]], A.patch, A.edge, 0.014);
    // The eyes of goats lie flat.
    dot(ctx, [0.345, 0.19], 0.034, P.straw);
    stroke(ctx, [[0.325, 0.19], [0.365, 0.19]], P.eye, 0.018);
    dot(ctx, [0.465, 0.115], 0.013, P.eye);
    stroke(ctx, [[0.475, 0.07], [0.41, 0.065]], P.eye, 0.012);
  });
  // The bell hangs from the collar.
  const bx = 0.225 + jump * JUMP * 0.8;
  shape(ctx, [[[bx - 0.045, -0.08], [bx - 0.03, -0.01], [bx + 0.03, -0.01], [bx + 0.045, -0.08]]], A.bell, A.bellEdge, 0.022);
  dot(ctx, [bx, -0.09], 0.016, A.bellEdge);
}

function paintPerch(ctx: Ctx, w: number): void {
  shape(ctx, CROW.perch, A.bark, P.timberEdge, 0.045 / w);
  stroke(ctx, [[-0.33, -0.31], [-0.05, -0.305], [0.2, -0.315]], A.barkLight, 0.016);
  // The sawn end, and what holds it to the board.
  ctx.beginPath();
  ctx.ellipse(-0.385, -0.3, 0.012, 0.035, 0, 0, TAU);
  ctx.fillStyle = A.barkLight;
  ctx.fill();
  for (const x of [-0.28, 0.27]) dot(ctx, [x, -0.3], 0.02, P.nail);
}

const [TAIL, BODY, HEAD, BEAK, LEGS] = CROW.bird;

/** The eye, with the pupil towards what he has his eye on. */
function paintEye(ctx: Ctx, [x, y]: Vec = [0, 0]): void {
  dot(ctx, [0.235, 0.215], 0.036, '#fff4dc');
  dot(ctx, [0.235 + 0.014 * x, 0.215 + 0.014 * y], 0.02, P.eye);
}

function paintSitting(ctx: Ctx, { w, prey, at, dir }: Crow): void {
  shape(ctx, CROW.bird, A.crow, A.crowEdge, 0.045 / w);
  shape(ctx, [LEGS], A.beak);
  shape(ctx, [BEAK], A.beak);
  stroke(ctx, [[0.35, 0.165], [0.47, 0.155]], A.crowEdge, 0.014);
  // The folded wing.
  shape(ctx, [[[-0.4, -0.13], [-0.2, 0.03], [0.02, 0.11], [0.12, 0.05], [0.08, -0.06], [-0.08, -0.13]]], A.sheen);
  stroke(ctx, [[-0.3, -0.09], [-0.12, -0.02], [0.05, 0.02]], A.feather, 0.014);
  stroke(ctx, [[-0.22, -0.11], [-0.06, -0.07], [0.06, -0.04]], A.feather, 0.014);
  const to = prey?.getWorldCenter();
  const d = to ? dist([to.x, to.y], at) : 0;
  paintEye(ctx, to && d ? [(dir * (to.x - at[0])) / d, (to.y - at[1]) / d] : [0.6, 0]);
}

/** Wings up, spread and down, as seen from the side: the near one, from the shoulder to the tip. */
const WINGS: Vec[][] = [
  [[0.1, 0.06], [0.06, 0.34], [-0.1, 0.62], [-0.3, 0.7], [-0.26, 0.56], [-0.36, 0.52], [-0.26, 0.42], [-0.32, 0.34], [-0.16, 0.04]],
  [[0.1, 0.08], [0, 0.24], [-0.26, 0.36], [-0.56, 0.34], [-0.46, 0.27], [-0.56, 0.21], [-0.42, 0.17], [-0.46, 0.09], [-0.16, 0.0]],
  [[0.1, 0.06], [0.08, -0.2], [-0.06, -0.42], [-0.26, -0.5], [-0.22, -0.37], [-0.33, -0.34], [-0.24, -0.25], [-0.32, -0.17], [-0.16, 0.06]],
];
const FLAP = [0, 1, 2, 1];
/** How long each of these is held (s). */
const BEAT = 0.09;

function paintFlying(ctx: Ctx, { w, flown }: Crow, still: boolean): void {
  const wing = WINGS[still ? 1 : FLAP[Math.floor(flown / BEAT) % FLAP.length]];
  const thin = 0.045 / w;
  ctx.save();
  // The far wing, a little ahead.
  ctx.translate(0.09, 0.02);
  shape(ctx, [wing], A.crowEdge, A.crowEdge, thin);
  ctx.restore();
  // Claws.
  for (const x of [-0.02, 0.07]) stroke(ctx, [[x, -0.14], [x - 0.01, -0.26], [x + 0.04, -0.3]], A.crowEdge, 0.034);
  shape(ctx, [TAIL, BODY, HEAD, BEAK], A.crow, A.crowEdge, thin);
  shape(ctx, [BEAK], A.beak);
  stroke(ctx, [[0.35, 0.165], [0.47, 0.155]], A.crowEdge, 0.014);
  shape(ctx, [wing], A.sheen, A.crowEdge, thin);
  paintEye(ctx, [0.6, -0.4]);
}

/** Over everything else: a crow in the air. */
export function paintFlight(ctx: Ctx, game: Game, still: boolean): void {
  for (const c of game.crows?.crows ?? []) {
    if (c.mood === 'sits') continue;
    const [x, y] = lerp(c.prev, c.at, game.alpha);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(c.way * c.w, c.w);
    paintFlying(ctx, c, still);
    ctx.restore();
  }
}

/**
 * What they are about to do: what the crow has his eye on and where he would take it, and before anything moves, how far the goat
 * would send a hen.
 */
export function paintIntents(ctx: Ctx, game: Game): void {
  const ready = game.status === 'ready';
  if (ready) {
    for (const g of game.goats?.goats ?? []) {
      // Not on the sheet with the pictures of all pieces.
      if (!g.def.fixed) continue;
      goatDots(g, game.world.getGravity().y, game.world.getGravity().x).forEach((at, i) => {
        const r = 0.085 - 0.006 * i;
        dot(ctx, at, r + 0.035, COLORS.inkEdge);
        dot(ctx, at, r, COLORS.ink);
      });
    }
  }
  const taken: Array<Body | null> = [];
  for (const c of game.crows?.crows ?? []) {
    if (!c.def.fixed || (c.mood !== 'sits' && c.mood !== 'out')) continue;
    const prey = ready ? game.crows!.choose(c, taken) : c.prey;
    taken.push(prey);
    if (!prey) continue;
    const { x, y } = prey.getWorldCenter();
    const eye: Vec = [c.at[0] + c.dir * 0.3 * c.w, c.at[1] + 0.1 * c.w];
    const d = dist(eye, [x, y]);
    ctx.setLineDash([0.02, 0.2]);
    if (c.mood === 'sits' && d > 1) {
      ctx.beginPath();
      ctx.moveTo(...lerp(eye, [x, y], 0.25 / d));
      ctx.lineTo(...lerp(eye, [x, y], 1 - RING / d));
      strokeMark(ctx, 0.03, 'ink');
    }
    ctx.setLineDash([0.14, 0.12]);
    ctx.beginPath();
    ctx.arc(x, y, RING, 0, TAU);
    strokeMark(ctx, 0.05, 'ink');
    ctx.setLineDash([]);
  }
}

/** Round what he has his eye on. */
const RING = 0.46;

/** Where a crow lets go of things: a ring in the colours of a drawn line, with a feather of his over an arrow down. */
export function paintDrops(ctx: Ctx, { crows }: Crows): void {
  for (const { drops: [x, y], def } of crows) {
    if (!def.fixed) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, 0.36, 0, TAU);
    ctx.fillStyle = 'rgba(52, 58, 85, 0.22)';
    ctx.fill();
    ctx.setLineDash([0.14, 0.14]);
    strokeMark(ctx, 0.05, 'ink');
    ctx.setLineDash([]);
    shape(ctx, [[[-0.06, 0.02], [-0.09, 0.16], [0.02, 0.3], [0.08, 0.16], [0.05, 0.02]]], A.crow, COLORS.ink, 0.06);
    stroke(ctx, [[0, -0.02], [0, 0.2]], A.feather, 0.02);
    ctx.beginPath();
    ctx.moveTo(-0.13, -0.08);
    ctx.lineTo(0, -0.22);
    ctx.lineTo(0.13, -0.08);
    strokeMark(ctx, 0.05, 'ink');
    ctx.restore();
  }
}

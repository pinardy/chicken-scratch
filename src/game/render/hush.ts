import { sleeperParts } from '../animals';
import type { Game, Pose } from '../engine';
import type { Dog, Herd } from '../herd';
import { BARKS, GETS_UP, RING_TIME, SPREADS, type Hush, type Ring, type Sleeper } from '../hush';
import { BOARD_W, type Vec } from '../types';
import { DOG, about, fill, line, oval, paintDog } from './herd';
import { COLORS, P, SH, TAU } from './theme';

/**
 * The sleeping dog, how near he is to waking up, and the rings that noise makes. He is painted in a frame of his own, one unit long and facing
 * right, on the outline that he collides with (animals.ts). Only an ear that he pricks up sticks out of it. On his feet he is the sheepdog (herd.ts).
 *
 * How awake he is shows in three ways at once: his ear, his eye, and how many Zs are left over him. How big those are goes by how deep he sleeps.
 */
type Ctx = CanvasRenderingContext2D;

const [TRUNK, TAIL, HEAD] = sleeperParts(1, 1);
/** How often he breathes (1/s), and how much bigger that makes him. */
const BREATHS = 0.3;
const SWELLS = 0.05;
const EAR_DOWN: Vec[] = [[0.2, -0.1], [0.29, -0.09], [0.33, -0.17], [0.29, -0.27], [0.23, -0.22]];
const EAR_UP: Vec[] = [[0.2, -0.12], [0.31, -0.1], [0.25, 0.05], [0.2, 0.04]];
/** The Zs, from the first to go to the last: where they are, from the top of his head, and how big (m). The nearest one stays longest. */
const ZS: Array<[x: number, y: number, size: number]> = [[0.95, 1.14, 0.38], [0.55, 0.69, 0.3], [0.22, 0.3, 0.23]];
/** For this long after a bark it can be seen (s). */
const BARK = 0.22;

/** `still` is for people who prefer less motion. */
export function paintSleepers(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { hush } = game;
  if (!hush) return;
  const still = clock === 0;
  for (const shadow of [true, false]) {
    for (const s of hush.sleepers) {
      if (!s.body.isActive()) continue;
      const p = game.pose(game.pieces.find((q) => q.body === s.body)!, pose);
      ctx.save();
      if (shadow) ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.scale(s.dir * s.w, s.w);
      ctx.lineJoin = ctx.lineCap = 'round';
      if (s.wokeAt === null) paintAsleep(ctx, s, hush.stage(s), still ? 0 : Math.sin(clock * BREATHS * TAU), shadow);
      else paintDog(ctx, { time: hush.clock } as Herd, standing(hush, s), still, shadow);
      ctx.restore();
    }
  }
}

/** The sheepdog that he looks like once he is up: on his feet at first, and then he sits. */
function standing(hush: Hush, { w, wokeAt }: Sleeper): Dog {
  const since = hush.clock - wokeAt!;
  const barks = BARKS.some((t) => since >= t && since < t + BARK);
  return { w, pace: 0, stands: true, turning: 0, walked: 0, there: false, order: since < GETS_UP ? [0, 0] : null, pricked: barks ? 1 : 0 } as unknown as Dog;
}

function paintAsleep(ctx: Ctx, s: Sleeper, stage: number, breath: number, shadow: boolean): void {
  const thin = 0.05 / s.w;
  const ear = stage > 0 ? EAR_UP : EAR_DOWN;
  // His belly goes up and down, and his paws stay where they are.
  const breathing = (paint: () => void) => {
    ctx.save();
    ctx.translate(0, -0.35);
    ctx.scale(1, 1 + SWELLS * (breath - 1) * 0.5);
    ctx.translate(0, 0.35);
    paint();
    ctx.restore();
  };
  const nod = (paint: () => void) => about(ctx, [0.24, -0.3], stage > 1 ? 0.1 : 0, paint);
  if (shadow) {
    breathing(() => fill(ctx, [TRUNK, TAIL], COLORS.shadow));
    return nod(() => fill(ctx, [HEAD, ear], COLORS.shadow));
  }
  breathing(() => {
    fill(ctx, [TRUNK], DOG.coat, DOG.edge, thin);
    // His haunch, and the hind paw under it.
    line(ctx, [[-0.12, -0.31], [-0.1, -0.2], [-0.17, -0.1], [-0.28, -0.08]], DOG.edge, 0.018);
  });
  // The tail comes round to his paws.
  fill(ctx, [TAIL, [[-0.46, -0.35], [-0.2, -0.35], [-0.2, -0.27], [-0.42, -0.24]]], DOG.coat, DOG.edge, 0.018);
  fill(ctx, [[[-0.26, -0.345], [-0.16, -0.345], [-0.14, -0.31], [-0.18, -0.275], [-0.26, -0.275]]], DOG.white, DOG.edge, 0.014);
  // The white ruff, and the front paw that he has his chin on.
  fill(ctx, [[[0.12, -0.05], [0.09, -0.2], [0.14, -0.33], [0.24, -0.33], [0.29, -0.2], [0.22, -0.07]]], DOG.white);
  fill(ctx, [[[0.16, -0.35], [0.16, -0.29], [0.4, -0.27], [0.45, -0.31], [0.44, -0.35]]], DOG.white, DOG.edge, 0.016);
  nod(() => {
    fill(ctx, [HEAD], DOG.coat, DOG.edge, thin);
    fill(ctx, [[[0.37, -0.12], [0.33, -0.12], [0.37, -0.2], [0.33, -0.29], [0.44, -0.33], [0.49, -0.31], [0.485, -0.245], [0.42, -0.165]]], DOG.white);
    line(ctx, [[0.475, -0.3], [0.41, -0.305], [0.37, -0.29]], DOG.edge, 0.014);
    oval(ctx, 0.485, -0.25, 0.024, 0.021, DOG.edge);
    if (stage > 1) {
      // One eye, and it looks round.
      oval(ctx, 0.35, -0.19, 0.045, 0.05, '#fff');
      oval(ctx, 0.36, -0.185, 0.024, 0.03, P.eye);
      line(ctx, [[0.3, -0.13], [0.35, -0.115], [0.39, -0.14]], DOG.edge, 0.016);
    } else line(ctx, [[0.315, -0.19], [0.34, -0.21], [0.37, -0.205], [0.39, -0.185]], P.eye, 0.022);
    fill(ctx, [ear], DOG.coat, DOG.edge, 0.018);
    if (stage > 0) fill(ctx, [[[0.225, -0.09], [0.28, -0.085], [0.245, 0.01]]], DOG.tan);
  });
  line(ctx, [[0.15, -0.09], [0.13, -0.18], [0.16, -0.28]], P.barn, 0.04);
}

/** Over everything else: the rings, the Zs over him, and what he has to say. */
export function paintNoise(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { hush } = game;
  if (!hush) return;
  const still = clock === 0;
  // Where one sleeps deeper than the other, a ring gets further for the one than for the other: each is shown the part that comes his way.
  const alike = hush.sleepers.every((s) => s.hears === hush.sleepers[0].hears);
  const now = hush.clock - (1 - game.alpha) / 60;
  for (const ring of hush.rings) if (now - ring.time < RING_TIME) {
    const since = Math.max(0, now - ring.time);
    if (alike) paintRing(ctx, ring, hush.sleepers[0].hears, ring.woke.length > 0, since, still);
    else for (const s of hush.sleepers) paintRing(ctx, ring, s.hears, ring.woke.includes(s), since, still, spot(s));
  }
  for (const s of hush.sleepers) {
    if (!s.body.isActive()) continue;
    const p = game.pose(game.pieces.find((q) => q.body === s.body)!, pose);
    // Over his head, unless that is right at the edge of the board. With his tail to the wall there is always room.
    const x = p.x + s.dir * 0.22 * s.w;
    const way = x + s.dir * 1.3 > BOARD_W || x + s.dir * 1.3 < 0 ? -s.dir : s.dir;
    const top: Vec = [x, p.y - 0.05 * s.w];
    if (s.wokeAt === null) paintZs(ctx, top, way, 3 - hush.stage(s), clock, Math.max(0.75, Math.min(1.3, 1 / s.hears)));
    else if (now - s.wokeAt < GETS_UP) paintStart(ctx, [p.x + s.dir * 0.1 * s.w, p.y + 0.42 * s.w]);
  }
}

const spot = ({ body }: Sleeper): Vec => [body.getPosition().x, body.getPosition().y];

/** How much of a ring is shown to each, to either side of the way to him (rad). */
const SECTOR = 0.62;

function paintRing(ctx: Ctx, { at: [x, y], loud }: Ring, hears: number, woke: boolean, since: number, still: boolean, to?: Vec): void {
  const reach = loud * hears;
  const way = to ? Math.atan2(to[1] - y, to[0] - x) : 0;
  const arc = (r: number) => ctx.arc(x, y, r, to ? way - SECTOR : 0, to ? way + SECTOR : TAU);
  const t = still ? 1 : Math.min(1, since / SPREADS);
  const front = reach * t * (2 - t);
  const fade = 1 - Math.max(0, since - SPREADS) / (RING_TIME - SPREADS);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (to) ctx.moveTo(x, y);
  arc(front);
  ctx.fillStyle = woke ? 'rgba(181, 57, 44, 0.14)' : 'rgba(255, 250, 240, 0.16)';
  ctx.fill();
  // The one that wakes him is thicker, and red.
  const wide = woke ? 0.13 : 0.07;
  for (const [share, thick] of [[1, wide], [0.7, 0.6 * wide], [0.42, 0.45 * wide]]) {
    if (front * share < 0.12) continue;
    ctx.globalAlpha = fade * (share === 1 ? 1 : 0.65);
    ctx.beginPath();
    arc(front * share);
    ctx.strokeStyle = COLORS.inkEdge;
    ctx.lineWidth = thick + 0.06;
    ctx.stroke();
    ctx.strokeStyle = woke ? COLORS.deny : COLORS.ink;
    ctx.lineWidth = thick;
    ctx.stroke();
  }
  ctx.restore();
}

/** A stroke with a dark edge, for what has to be read against anything. */
function letter(ctx: Ctx, wide: number, color: string): void {
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = wide + 0.09;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = wide;
  ctx.stroke();
}

export function paintZs(ctx: Ctx, [x, y]: Vec, way: number, left: number, clock: number, big: number): void {
  ctx.lineJoin = ctx.lineCap = 'round';
  ZS.forEach(([dx, dy, size], i) => {
    if (3 - i > left) return;
    const bob = clock ? Math.sin(clock * 1.6 - i * 0.9) : 0;
    ctx.save();
    ctx.translate(x + big * way * dx + 0.05 * bob, y + big * dy + 0.06 * bob);
    ctx.rotate(-0.12 * way);
    const [w, h] = [0.42 * size * big, 0.5 * size * big];
    ctx.beginPath();
    ctx.moveTo(-w, h);
    ctx.lineTo(w, h);
    ctx.lineTo(-w, -h);
    ctx.lineTo(w, -h);
    letter(ctx, 0.09 + 0.06 * (size - 0.25), COLORS.ink);
    ctx.restore();
  });
}

/** Wide awake all of a sudden. */
function paintStart(ctx: Ctx, [x, y]: Vec): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 0.72);
  ctx.lineTo(x, y + 0.32);
  letter(ctx, 0.15, COLORS.deny);
  ctx.beginPath();
  ctx.moveTo(x, y + 0.06);
  ctx.lineTo(x, y + 0.061);
  letter(ctx, 0.17, COLORS.deny);
}

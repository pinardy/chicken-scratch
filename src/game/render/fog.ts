import type { Game, Pose } from '../engine';
import { BUMP, driftOf, type FogLook } from '../fog';
import { lightsOf } from '../lights';
import { BOARD_W, type Vec } from '../types';
import { TAU, toWorldSpace, type Overlay, type View } from './theme';

type Ctx = CanvasRenderingContext2D;

/** Banks of cut paper, the furthest first. Each hides all that is below its top edge, as far as the next one. */
const DAY = { banks: ['#d5dee1', '#c6d2d7', '#d0dade', '#bccad0', '#c9d5d9', '#b4c3ca'], rim: 'rgba(255, 255, 255, 0.5)', shade: 'rgba(58, 74, 86, 0.16)', edge: '#f2f6f5' };
const NIGHT = { banks: ['#555f7c', '#4a5472', '#525c79', '#434d6a', '#4d5774', '#3c4662'], rim: 'rgba(190, 206, 240, 0.28)', shade: 'rgba(10, 14, 38, 0.28)', edge: '#a9b8dc' };
type Look = typeof DAY;

/** How far apart the banks are, and how far one goes past the sides of the board (m). */
const APART = 2.45;
const PAST = 1.4;
/** The puffs along the top of a bank come round again after so many metres. */
const ROUND = 6;
/** Their size and where they are along that, for a bank to pick from where it likes. */
const PUFFS: Array<[at: number, up: number, r: number]> = [[0, 0.05, 0.62], [0.9, 0.3, 0.8], [2, 0.02, 0.66], [2.9, 0.2, 0.72], [3.9, 0.42, 0.86], [5, 0.1, 0.7]];
/** The edge of the grass stays in sight, for something to go by. What stands on it doesn't, shadow and all. */
const FOOT = -0.1;
/** A lamp's own edge is a little ragged: so many scallops round a hole. */
const SCALLOPS = 14;

const ease = (t: number) => t * t * (3 - 2 * t);

interface Hole {
  at: Vec;
  r: number;
}

function holesOf(game: Game, bump: FogLook['bump'], pose: Pose): Hole[] {
  const holes: Hole[] = lightsOf(game).map(({ item, at, reach }) => {
    if (!item) return { at, r: reach };
    const { x, y } = game.pose(item, pose);
    return { at: [x, y], r: reach };
  });
  // It closes again from the outside.
  if (bump) holes.push({ at: bump.at, r: BUMP * ease(Math.min(1, bump.left * 2.5)) });
  return holes;
}

export class FogPainter {
  /** Only where there are holes in it does the fog need a canvas of its own. */
  private canvas: HTMLCanvasElement | null = null;
  private readonly pose: Pose = { x: 0, y: 0, a: 0 };

  constructor(private readonly view: View) {}

  /** Whether it hides everything, so that there is no need to paint what is under it. */
  hides(game: Game, { thick, bump }: FogLook): boolean {
    return thick === 1 && !bump && lightsOf(game).length === 0;
  }

  paint(ctx: Ctx, game: Game, { fog, clock, low = 0 }: Overlay): void {
    if (!fog) return;
    const look = game.level.dark ? NIGHT : DAY;
    const holes = holesOf(game, fog.bump, this.pose);
    if (!holes.length) {
      paintBanks(ctx, look, fog.thick, clock, low, this.view.top);
      return;
    }
    const { width, height } = this.view;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      [this.canvas.width, this.canvas.height] = [width, height];
    }
    const own = this.canvas.getContext('2d')!;
    own.setTransform(1, 0, 0, 1, 0, 0);
    own.clearRect(0, 0, width, height);
    toWorldSpace(own, this.view);
    paintBanks(own, look, fog.thick, clock, low, this.view.top);
    // First the edges of them all and then the holes, so that where two meet there is no edge in between.
    own.globalCompositeOperation = 'source-atop';
    own.fillStyle = look.edge;
    for (const h of holes) scallops(own, h, 0.09);
    own.globalCompositeOperation = 'destination-out';
    for (const h of holes) scallops(own, h, 0);
    own.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();
  }
}

/** All of the fog, or as much of it as has come in: every other bank from the left, and the rest from the right. */
function paintBanks(ctx: Ctx, look: Look, thick: number, clock: number, low: number, top: number): void {
  const foot = low > 0 ? low - 1 : FOOT;
  const count = Math.ceil((top - foot) / APART) + 1;
  const drift = driftOf(clock);
  for (let i = 0; i < count; i++) {
    // The top of the first one is out of sight.
    const y = top + 0.9 - i * APART;
    if (y < foot + 0.3) break;
    const side = i % 2 ? 1 : -1;
    const here = ease(Math.min(1, Math.max(0, thick * 1.5 - 0.5 * (i / count))));
    if (here === 0) continue;
    const off = side * (1 - here) * (BOARD_W + 2 * PAST + 1);
    const sway = (((i * 2.3 + side * drift * (0.1 + 0.03 * (i % 3))) % ROUND) + ROUND) % ROUND;
    const shape = () => bank(ctx, off, sway, y, Math.max(foot, y - APART - 1.6));
    ctx.save();
    ctx.translate(0.05, 0.13);
    ctx.fillStyle = look.shade;
    shape();
    ctx.restore();
    ctx.fillStyle = look.banks[i % look.banks.length];
    shape();
    // A cut edge catches the light on the upper left of every other puff.
    ctx.beginPath();
    for (const [x, up, r] of puffs(sway)) {
      const a = Math.PI * 0.62;
      ctx.moveTo(off + x + Math.cos(a) * r * 0.8, y + up + Math.sin(a) * r * 0.8);
      ctx.arc(off + x, y + up, r * 0.8, a, a + 0.75);
    }
    ctx.lineWidth = 0.05;
    ctx.lineCap = 'round';
    ctx.strokeStyle = look.rim;
    ctx.stroke();
  }
}

/** The puffs of a bank from one end to the other. */
function* puffs(sway: number): Generator<[x: number, up: number, r: number]> {
  for (let x0 = sway - ROUND - PAST; x0 < BOARD_W + PAST; x0 += ROUND) {
    for (const [at, up, r] of PUFFS) {
      const x = x0 + at;
      if (x > -PAST && x < BOARD_W + PAST) yield [x, up, r];
    }
  }
}

function bank(ctx: Ctx, off: number, sway: number, y: number, foot: number): void {
  ctx.fillRect(off - PAST, foot, BOARD_W + 2 * PAST, y - foot);
  ctx.beginPath();
  const puff = (x: number, py: number, r: number) => {
    ctx.moveTo(off + x + r, py);
    ctx.arc(off + x, py, r, 0, TAU);
  };
  for (const [x, up, r] of puffs(sway)) puff(x, y + up, r);
  // The ends are round too, for when it comes in.
  for (let e = y - 0.4; e > foot + 0.5; e -= 0.85) for (const x of [-PAST, BOARD_W + PAST]) puff(x, e, 0.6);
  ctx.fill();
}

function scallops(ctx: Ctx, { at: [x, y], r }: Hole, more: number): void {
  if (r < 0.15) return;
  const small = (Math.PI * r) / SCALLOPS;
  const ring = r - small;
  ctx.beginPath();
  ctx.arc(x, y, ring + more, 0, TAU);
  for (let i = 0; i < SCALLOPS; i++) {
    const a = (i / SCALLOPS) * TAU;
    ctx.moveTo(x + Math.cos(a) * ring + small + more, y + Math.sin(a) * ring);
    ctx.arc(x + Math.cos(a) * ring, y + Math.sin(a) * ring, small + more, 0, TAU);
  }
  ctx.fill();
}

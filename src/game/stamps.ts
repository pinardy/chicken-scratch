import { AABB, BoxShape, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Fixture, Shape, World } from 'planck';
import { DEG, clampToBoard, dist, segmentHitsRect } from './geometry';
import { DOT_EDGE, LINE_EDGE, MIRROR_X, reflect, type Mirror } from './mirror';
import { DOT_R, HALF } from './stroke';
import type { Rect, StampId, Vec } from './types';

/**
 * Ready-made shapes, for levels with `stamps`: nothing can be drawn freely there. Each entry in the list can be put on the board once,
 * wherever there is room for it and turned any way round, and from then on it is a drawn shape like any other.
 */

/** Points from `from` to `to` degrees round a circle. */
const arc = (r: number, from: number, to: number, n: number, up = 0): Vec[] =>
  Array.from({ length: n + 1 }, (_, i): Vec => {
    const a = (from + ((to - from) * i) / n) * DEG;
    return [r * Math.cos(a), up + r * Math.sin(a)];
  });

/** What each looks like, as a line around the point it turns about, upright. Corners are far enough apart that smoothing a line leaves them alone. */
const LINES: Record<StampId, Vec[]> = {
  dot: [[0, 0]],
  stick: [[-1, 0], [1, 0]],
  pole: [[-2.2, 0], [2.2, 0]],
  vee: [[-0.9, 0.6], [0, -0.6], [0.9, 0.6]],
  // A walking stick upside down: a long shaft, and a short one to catch things with.
  hook: [[-0.45, 1.3], [-0.45, -0.9], [0.45, -0.9], [0.45, -0.2]],
  bowl: arc(0.95, 180, 360, 8, 0.6),
  ring: arc(0.6, 0, 360, 12),
  // Close together, so that it weighs a lot for its size.
  zigzag: [[-0.8, -0.6], [-0.48, 0.6], [-0.16, -0.6], [0.16, 0.6], [0.48, -0.6], [0.8, 0.6]],
};

export const STAMP_IDS = Object.keys(LINES) as StampId[];

/** What it is called on a button. In a sentence, `the hook`. */
export const stampName = (id: StampId) => id[0].toUpperCase() + id.slice(1);

/** One in its place: where its middle is, and how far it is turned, in degrees, counter-clockwise. */
export interface StampPose {
  id: StampId;
  at: Vec;
  turn: number;
}

/** The line it makes there. */
export function stampLine({ id, at, turn }: StampPose): Vec[] {
  const [c, s] = [Math.cos(turn * DEG), Math.sin(turn * DEG)];
  return LINES[id].map(([x, y]): Vec => [at[0] + x * c - y * s, at[1] + x * s + y * c]);
}

/** How far it sticks out from its middle. */
export const stampReach = (id: StampId) => Math.max(id === 'dot' ? DOT_R : HALF, ...LINES[id].map((p) => dist(p, [0, 0]) + HALF));

/** A line this close to a stamp all along is that stamp (metres). It takes up rounding, and the tremble of a hand in the tests. */
const SAME = 0.06;

/** Which of these a line is, and where, whatever way it is turned. Null for anything drawn freely. */
export function readStamp(line: readonly Vec[], among: Iterable<StampId>): StampPose | null {
  const mid: Vec = [0, 1].map((k) => line.reduce((sum, p) => sum + p[k], 0) / line.length) as Vec;
  for (const id of new Set(among)) {
    const shape = LINES[id];
    if (shape.length !== line.length) continue;
    const from: Vec = [0, 1].map((k) => shape.reduce((sum, p) => sum + p[k], 0) / shape.length) as Vec;
    let [along, across] = [0, 0];
    shape.forEach(([x, y], i) => {
      const [u, v] = [x - from[0], y - from[1]];
      const [p, q] = [line[i][0] - mid[0], line[i][1] - mid[1]];
      along += u * p + v * q;
      across += u * q - v * p;
    });
    const a = Math.atan2(across, along);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const pose: StampPose = { id, turn: a / DEG, at: [mid[0] - from[0] * c + from[1] * s, mid[1] - from[0] * s - from[1] * c] };
    if (stampLine(pose).every((p, i) => dist(p, line[i]) <= SAME)) return pose;
  }
  return null;
}

/** Things may touch, and their outlines are a little generous, so what is tried for room is this much thinner (metres). */
const SKIN = 0.025;
/** With no room for it in the very spot, somewhere this close will do (metres). */
const NUDGES = [0.05, 0.11, 0.18, 0.26];
const WAYS = 16;

/** The tray of one attempt. */
export class Stamps {
  /** What has been put on the board, in order. */
  readonly used: StampId[] = [];

  constructor(
    readonly tray: readonly StampId[],
    private readonly world: World,
    private readonly height: number,
    private readonly noDraw: readonly Rect[],
    private readonly blocks: (f: Fixture) => boolean,
    private readonly mirror: Mirror | null = null,
    /** Whether a spot is in a cage, where nothing can be put either. */
    private readonly caged: (p: Vec) => boolean = () => false,
  ) {}

  /** What is still in the tray. */
  get left(): StampId[] {
    const left = [...this.tray];
    for (const id of this.used) left.splice(left.indexOf(id), 1);
    return left;
  }

  /** Whether there is room for it: nothing in the way, and no chicken wire. With a mirror it is all on one side, and its reflection has room as well. */
  fits(pose: StampPose): boolean {
    const line = stampLine(pose);
    if (line.some((p) => dist(p, clampToBoard(p, HALF, this.height)) > 1e-6)) return false;
    if (this.noDraw.some((r) => line.some((p, i) => segmentHitsRect(line[Math.max(0, i - 1)], p, r)))) return false;
    if (line.some(this.caged) || (this.mirror && reflect(line).some(this.caged))) return false;
    if (!this.mirror) return this.isClear(line);
    return dist(this.byMirror(pose).at, pose.at) < 1e-6 && this.isClear(line) && this.isClear(reflect(line));
  }

  /** On this side of the mirror, moved as little as it takes. */
  private byMirror(pose: StampPose): StampPose {
    if (!this.mirror) return pose;
    const right = pose.at[0] > MIRROR_X;
    const edge = pose.id === 'dot' ? DOT_EDGE : LINE_EDGE;
    const over = Math.max(0, ...stampLine(pose).map(([x]) => edge - (right ? x - MIRROR_X : MIRROR_X - x)));
    return over ? moved(pose, [right ? 1 : -1, 0], over) : pose;
  }

  /** Whether there is nothing solid along this line. */
  private isClear(line: Vec[]): boolean {
    const parts = solidsOf(line);
    const at = Transform.identity();
    const [xs, ys] = [line.map((p) => p[0]), line.map((p) => p[1])];
    const area = new AABB(new Vec2(Math.min(...xs) - DOT_R, Math.min(...ys) - DOT_R), new Vec2(Math.max(...xs) + DOT_R, Math.max(...ys) + DOT_R));
    let clear = true;
    this.world.queryAABB(area, (f) => {
      if (!this.blocks(f)) return true;
      const there = f.getBody().getTransform();
      for (let i = f.getShape().getChildCount(); i-- > 0; ) clear &&= !parts.some((part) => testOverlap(f.getShape(), i, part, 0, there, at));
      return clear;
    });
    return clear;
  }

  /**
   * As near as it can be to where it is held: on the board, and if it is only just in the way of something, up against that. Null if there
   * is no room for it around there.
   */
  settle(pose: StampPose): StampPose | null {
    const held = onBoard(this.byMirror(pose), this.height);
    if (this.fits(held)) return held;
    for (const by of NUDGES) {
      const free = Array.from({ length: WAYS }, (_, i): Vec => [Math.cos((i / WAYS) * 2 * Math.PI), Math.sin((i / WAYS) * 2 * Math.PI)]).filter((way) => this.fits(moved(held, way, by)));
      if (!free.length) continue;
      // The middle of the ways out is straight away from what is in the way.
      const sum = free.reduce((a, b): Vec => [a[0] + b[0], a[1] + b[1]], [0, 0]);
      const far = Math.hypot(...sum);
      const out = far > 0.01 ? moved(held, [sum[0] / far, sum[1] / far], by) : null;
      return out && this.fits(out) ? out : moved(held, free[0], by);
    }
    return null;
  }

  /** Take the stamp that this line is out of the tray. False if it isn't one of those that are left. */
  take(line: readonly Vec[]): boolean {
    const id = readStamp(line, this.left)?.id;
    if (id) this.used.push(id);
    return id !== undefined;
  }
}

/** The same, moved over the edge of the board as little as it takes. */
export function onBoard(pose: StampPose, height: number): StampPose {
  let [x, y] = pose.at;
  // Twice, as it can stick out on both sides of a corner.
  for (const p of stampLine(pose)) {
    const q = clampToBoard([p[0] + x - pose.at[0], p[1] + y - pose.at[1]], pose.id === 'dot' ? DOT_R : HALF, height);
    x += q[0] - (p[0] + x - pose.at[0]);
    y += q[1] - (p[1] + y - pose.at[1]);
  }
  return { ...pose, at: [x, y] };
}

const moved = ({ at, ...pose }: StampPose, way: Vec, by: number): StampPose => ({ ...pose, at: [at[0] + way[0] * by, at[1] + way[1] * by] });

function solidsOf(line: Vec[]): Shape[] {
  if (line.length === 1) return [new CircleShape(new Vec2(...line[0]), DOT_R - SKIN)];
  return line.flatMap((b, i): Shape[] => {
    const end = new CircleShape(new Vec2(...b), HALF - SKIN);
    if (!i) return [end];
    const a = line[i - 1];
    return [end, new BoxShape(dist(a, b) / 2, HALF - SKIN, new Vec2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), Math.atan2(b[1] - a[1], b[0] - a[0]))];
  });
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** What is in a tray, in words: "a stick, two bowls and a hook". */
export function trayText(tray: readonly StampId[]): string {
  const kinds = STAMP_IDS.filter((id) => tray.includes(id)).map((id) => {
    const n = tray.filter((k) => k === id).length;
    return n === 1 ? `a ${id}` : `${NUMBERS[n]} ${id}s`;
  });
  return kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : (kinds[0] ?? 'nothing');
}

/** For players who can't see the board. */
export const describeStamps = ({ tray }: Stamps): string =>
  `Nothing can be drawn here. Instead there are shapes to put in place: ${trayText(tray)}. Pick one from the tray, move it with the arrow keys, turn it with Q and E, and press Enter to drop it.`;

/** How far it is turned, in words. Those that look the same after half a turn, or any, don't make a difference where there is none. */
export function turnText(id: StampId, turn: number): string {
  if (id === 'dot' || id === 'ring') return '';
  const half = id === 'stick' || id === 'pole' || id === 'zigzag' ? 180 : 360;
  let by = ((Math.round(turn) % half) + half) % half;
  if (by > half / 2) by -= half;
  return by === 0 ? 'not turned' : `turned ${Math.abs(by)} degrees to the ${by > 0 ? 'left' : 'right'}`;
}

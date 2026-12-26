import type { Body } from 'planck';
import { POOL, type Beams } from './beams';
import type { Circuits } from './circuits';
import type { DrawnShape, PieceInstance, Pose } from './engine';
import type { Fires } from './fire';
import type { Flood } from './flood';
import type { Rockets } from './rockets';
import type { PieceDef, Vec } from './types';

/**
 * What gives light on a `dark` level, and how far. Nothing is kept here: where the light is follows from where
 * the lanterns and the fires are at this moment.
 *
 * The rules, kept to what a player can guess:
 *  - A lantern lights a round patch as wide as its `lamp`, wherever it goes. So does anything that is on fire.
 *  - Only a flood puts a lantern out (flood.ts).
 *  - A light bulb does the same for as long as it has power (circuits.ts).
 *  - Where a spotlight's beam lands there is a small patch of light, too (beams.ts).
 *  - Light goes through things. What can be seen of it on the board is all there is to know.
 *  - Something is `lit` if its middle is in the light.
 *  - A fox who paces won't go on towards a light once it reaches his nose: he turns round. So he stays out of it, and
 *    if it comes to him he walks out of it, as far as his beat lets him.
 */

/** How far a line that burns gives light, all along the part of it that is alight (m). */
export const FUSE_LIGHT = 1.4;

export interface Light {
  at: Vec;
  reach: number;
  /** What carries it, so that it can be painted between two steps. A line that burns is lit all along, and has none. */
  item: { body: Body; prev: Pose } | null;
  /** Fire flickers and lanterns don't. */
  fire: boolean;
  /** It is where a beam lands (beams.ts). */
  pool?: boolean;
}

interface Board {
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly fires: Fires | null;
  readonly rockets?: Rockets | null;
  readonly flood: Flood | null;
  readonly circuits?: Circuits | null;
  readonly beams?: Beams | null;
}

/** How far a burning piece gives light: a bigger fire, a bigger patch. */
export function fireLight({ shape }: PieceDef): number {
  const size = 'r' in shape ? shape.r * 2 : 'h' in shape ? Math.max(shape.w, shape.h) : 1;
  return 1.8 + Math.min(1.6, size);
}

export function lightsOf({ pieces, fires, rockets, flood, circuits, beams }: Board): Light[] {
  const lights: Light[] = [];
  const add = (body: Body, prev: Pose, reach: number, fire: boolean) => {
    const { x, y } = body.getPosition();
    lights.push({ at: [x, y], reach, item: { body, prev }, fire });
  };
  for (const { def, body, prev } of pieces) if (def.lamp && body.isActive() && !flood?.isOut(body)) add(body, prev, def.lamp, false);
  for (const { def, body, prev } of circuits?.shining ?? []) add(body, prev, def.bulb!, false);
  for (const k of fires?.kindling ?? []) if (fires!.isBurning(k.body)) add(k.body, k.prev, fireLight(k.def), true);
  for (const r of rockets?.rockets ?? []) if (r.flying && r.body.isActive()) add(r.body, r.prev, fireLight(r.def), true);
  for (const f of fires?.fuses ?? []) {
    for (const b of f.bits) {
      if (b.litAt === null) continue;
      const [a, z] = [b.points[0], b.points[b.points.length - 1]];
      const [x, y] = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
      const { p, q } = b.body.getTransform();
      lights.push({ at: [p.x + x * q.c - y * q.s, p.y + x * q.s + y * q.c], reach: FUSE_LIGHT, item: null, fire: true });
    }
  }
  for (const r of beams?.rays ?? []) if (r.on) lights.push({ at: r.points[r.points.length - 1], reach: POOL, item: null, fire: false, pool: true });
  return lights;
}

export function isLit(lights: Light[], [x, y]: Vec): boolean {
  return lights.some(({ at, reach }) => Math.hypot(at[0] - x, at[1] - y) <= reach);
}

/** Whether a fox with his nose here has a light in front of him that he won't go further into. */
export function shuns(board: Board, [x, y]: Vec, dir: 1 | -1): boolean {
  return lightsOf(board).some(({ at, reach }) => (at[0] - x) * dir > 0 && Math.hypot(at[0] - x, at[1] - y) <= reach);
}

/** What a screen reader is told about it. */
export function describeNight(pieces: PieceDef[]): string {
  const lamps = pieces.filter((p) => p.lamp).length;
  const foxes = pieces.some((p) => p.patrol);
  const what = lamps ? `It is night, and there ${lamps === 1 ? 'is a lantern' : `are ${lamps} lanterns`} on the board.` : `It is night. ${pieces.some((p) => p.bulb) ? 'A light bulb gives light while it has power.' : 'Fire gives light.'}`;
  return foxes ? `${what} A fox on his round won\u2019t walk into the light.` : what;
}

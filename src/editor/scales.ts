import { PAN_T } from '../game/scales';
import type { PieceDef } from '../game/types';
import { NUM } from './limits';
import { keepOnBoard, shift } from './ops';

const clamp = (v: number, { min, max }: { min: number; max: number }) => Number(Math.min(max, Math.max(min, v)).toFixed(2));

/**
 * A pair of scales as it may be: arms and strings no longer or shorter than they come, the pans over the ground and all of it on the
 * board. Strings that would reach below the ground are shortened before the post is moved.
 */
export function fitScale(p: PieceDef): PieceDef {
  if (!p.scale || p.shape.kind !== 'box') return p;
  const room = p.y + p.shape.h / 2 - PAN_T;
  const scale = { arm: clamp(p.scale.arm, NUM.scaleArm), drop: clamp(Math.min(p.scale.drop, Math.floor(room * 10) / 10), NUM.scaleDrop) };
  const out = { ...p, scale };
  const [x, y] = keepOnBoard(out, out.x, out.y);
  return x === out.x && y === out.y ? out : shift(out, x, y);
}

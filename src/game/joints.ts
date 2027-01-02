import { Vec2 } from 'planck';
import type { Body, Joint, World } from 'planck';
import type { Pin } from './engine';
import type { Gears } from './gears';
import type { Honey } from './honey';
import { isMudGrip } from './mud';
import type { Ropes } from './rope';
import { isLean } from './tether';
import type { Vec } from './types';
import { isTrolley } from './zip';

/** What is pinned or tied to a line, and what becomes of that when the line comes apart: burnt (fire.ts) or cut (snips.ts). */

interface Board {
  readonly world: World;
  readonly pins: Pin[];
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
  readonly gears?: Gears | null;
}

export function jointsOn(body: Body): Joint[] {
  const all: Joint[] = [];
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.joint) all.push(j.joint);
  return all;
}

/** Everything that is pinned or tied to a body, and where on it, in its own frame. Honey sees to its own (see Honey.split). */
export function heldTo({ honey, world }: Board, body: Body): Array<{ joint: Joint; at: Vec }> {
  return jointsOn(body).flatMap((joint) => {
    if (honey?.owns(joint) || isMudGrip(joint) || isTrolley(joint) || isLean(joint)) return [];
    // A finger that is pulling at it (free play) loses its hold, and so do the teeth of a wheel.
    if (joint.getType() === 'mouse-joint' || joint.getType() === 'gear-joint') {
      world.destroyJoint(joint);
      return [];
    }
    const w = joint.getBodyA() === body ? joint.getAnchorA() : joint.getAnchorB();
    const l = body.getLocalPoint(new Vec2(w.x, w.y));
    return { joint, at: [l.x, l.y] as Vec };
  });
}

/** What was fixed to a bit of the line that is gone comes loose. */
export function undoJoint({ pins, ropes, world }: Board, joint: Joint, body: Body): void {
  for (const other of [joint.getBodyA(), joint.getBodyB()]) other.setAwake(true);
  // A pin that has nothing to hold falls out, and can be used again.
  const pin = pins.findIndex((p) => p.joint === joint);
  if (pin >= 0) pins.splice(pin, 1);
  ropes?.retie(joint, body, null);
  world.destroyJoint(joint);
}

/** The rest goes along with the bit it is fixed to, which has a body with the same frame now. Or else `at` is where on it that is. */
export function moveJoint({ pins, ropes, world, gears }: Board, joint: Joint, from: Body, to: Body, at?: Vec): void {
  const def = (joint as unknown as { _serialize(): Record<string, unknown> })._serialize();
  const side = def.bodyA === from ? 'A' : 'B';
  def[`body${side}`] = to;
  if (at) def[`localAnchor${side}`] = new Vec2(...at);
  const moved = world.createJoint(new (joint.constructor as new (def: unknown) => Joint)(def))!;
  const pin = pins.find((p) => p.joint === joint);
  if (pin) pin.joint = moved;
  gears?.moved(joint, moved);
  ropes?.retie(joint, from, to, at);
  world.destroyJoint(joint);
}

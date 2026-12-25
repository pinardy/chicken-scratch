import { RevoluteJoint } from 'planck';
import type { Body, World } from 'planck';
import { DEG } from './geometry';
import { weightIn } from './moon';
import type { PieceDef } from './types';

/**
 * Turnstiles: mills with a `ratchet`. The engine calls `after` following every physics step; levels without one never create
 * a Turnstiles. The shape is made in mills.ts, as for windmills.
 *
 * The rules, so that a player can plan around them:
 *  - Nothing drives it. Whatever lies on an arm, or bumps into one, pushes it round, but only the way its arrow points.
 *  - The other way it is as solid as a shelf, however heavy the load.
 *  - The axle is a bit stiff: at the tip of an arm it takes STIFF metres of line to get it going, and it comes to rest soon after
 *    the last push. So a hen is plenty, and a dot is too little.
 *  - What is caught between an arm and something solid stops it, as with a windmill.
 *  - The arms go behind a slingshot.
 */

/** What an arm just holds up at its tip, in metres of drawn line. */
export const STIFF = 0.5;
/** What a metre of line weighs (N). */
const METRE = 0.16 * 10;
/** It loses its swing quickly, or a hen who falls on it would send it round like a top. */
const DRAG = 1.2;
/** Teeth on the wheel: that many clicks a turn. */
export const TEETH = 16;
/** It falls back this far before it is caught (radians). Less than that is only things settling, which mustn't walk it round. */
const PLAY = 0.4 * DEG;
/** If something with even more of a grip, such as two shelves it is jammed between, has got it further back than this (radians), it is put right. */
const SAG = 3 * DEG;
/** There is no stop the other way. */
const FAR = 1e9;

export interface Turnstile {
  def: PieceDef;
  body: Body;
  joint: RevoluteJoint;
  /** Which way it turns: 1 is anticlockwise. */
  way: 1 | -1;
  /** How far round it has been, and where it is held (radians, along its way). */
  turned: number;
}

export function isTurnstile(def: PieceDef): boolean {
  return def.shape.kind === 'mill' && Boolean(def.ratchet);
}

export class Turnstiles {
  readonly turnstiles: Turnstile[] = [];
  /** How many teeth have gone by, for the sound. */
  readonly count = { clicks: 0 };

  constructor(world: World, ground: Body, pieces: Array<{ def: PieceDef; body: Body }>) {
    for (const { def, body } of pieces) {
      if (def.shape.kind !== 'mill' || !isTurnstile(def)) continue;
      const joint = new RevoluteJoint(
        // The other end is the floor, which the arms must still bump into.
        { enableMotor: true, motorSpeed: 0, maxMotorTorque: STIFF * METRE * weightIn(world) * def.shape.r, enableLimit: true, lowerAngle: 0, upperAngle: 0, collideConnected: true },
        ground,
        body,
        body.getPosition(),
      );
      world.createJoint(joint);
      body.setSleepingAllowed(true);
      body.setAngularDamping(DRAG);
      const t: Turnstile = { def, body, joint, way: def.ratchet === 'left' ? 1 : -1, turned: 0 };
      this.hold(t);
      this.turnstiles.push(t);
    }
  }

  has(body: Body): boolean {
    return this.turnstiles.some((t) => t.body === body);
  }

  /** Go on from another board. How far each has turned is in its body, which may have been moved there since it was made. */
  adopt(): void {
    for (const t of this.turnstiles) {
      t.turned = t.way * t.joint.getJointAngle();
      this.hold(t);
    }
  }

  after(): void {
    for (const t of this.turnstiles) {
      const now = t.way * t.joint.getJointAngle() - PLAY;
      if (now < t.turned - PLAY - SAG) {
        t.body.setTransform(t.body.getPosition(), t.body.getAngle() + t.way * (t.turned - now - PLAY));
        t.body.setAngularVelocity(0);
      }
      if (now <= t.turned) continue;
      const tooth = (a: number) => Math.floor((a * TEETH) / (2 * Math.PI));
      if (tooth(now) !== tooth(t.turned)) this.count.clicks++;
      t.turned = now;
      this.hold(t);
    }
  }

  private hold({ joint, way, turned }: Turnstile): void {
    if (way === 1) joint.setLimits(turned, FAR);
    else joint.setLimits(-FAR, -turned);
  }
}

/** What a screen reader is told about them. */
export function describeTurnstiles({ turnstiles }: Turnstiles): string {
  const ways = new Set(turnstiles.map((t) => (t.way === 1 ? 'counter-clockwise' : 'clockwise')));
  const way = ways.size === 1 ? `${[...ways][0]} only` : 'one way only';
  return turnstiles.length === 1 ? `There is a turnstile, which can be pushed round ${way}.` : `There are ${turnstiles.length} turnstiles, which can be pushed round ${way}.`;
}

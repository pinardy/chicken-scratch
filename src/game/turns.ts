import type { Body, World } from 'planck';
import type { Vec } from './types';

/**
 * Which way things fall, for the parts of the engine that go by up and down. Upside-down zones (upside.ts) keep this up to date.
 * Where there are none it is exactly 1 for everything, so that nothing there changes by as much as a rounding.
 */
export interface Turned {
  /** Its gravityScale out in the open: 1, or less than nothing for a balloon. */
  own: number;
  /** 1 outside, -1 inside a zone, and in between at the edge of one. */
  turn: number;
}

export const turned = new WeakMap<Body, Turned>();
/** How much of a body would be in the zones of its world if it were there. */
export const zonesOf = new WeakMap<World, (body: Body, at: Vec) => number>();

/** Which way this falls, and how hard: 1 is down as ever, -1 is up. */
export const turnOf = (body: Body): number => turned.get(body)?.turn ?? 1;

/** What its gravityScale is outside of any zone. For making another body like it. */
export const ownScale = (body: Body): number => turned.get(body)?.own ?? body.getGravityScale();

/** What its gravityScale would be if it were there. */
export function scaleAt(body: Body, at: Vec): number {
  const share = zonesOf.get(body.getWorld());
  return share ? ownScale(body) * (1 - 2 * share(body, at)) : body.getGravityScale();
}

import type { World } from 'planck';
import type { LevelDef } from './types';

/**
 * On the moon everything weighs a quarter of what it does on the farm. The rules, so that a player can plan around them:
 *  - A fall over the same distance takes twice as long and ends half as fast.
 *  - So whatever is measured in m/s goes four times as far and as high: shots, burrows, what a belt throws off its end. By
 *    the same token it takes four times the drop to break an egg or a crate.
 *  - Wind and magnets push just as hard, and so are four times as strong against weight. A windmill lifts four times as much.
 *  - Heights and weights that a level gives stay what they are: a trampoline throws as high as it says, a fox hops no
 *    higher, a button takes as many metres of line, and water and mud bear as much. It only all takes twice as long.
 * Left to itself, then, the moon is the farm at half speed. What makes it another place is everything that has a speed of
 * its own, the player's hand included.
 *
 * Whatever works with gravity asks the world it is in, through these. On the farm they are exactly 1, so that nothing there
 * changes by as much as a rounding.
 */

/** Of the farm (m/s^2), and of the moon. */
export const EARTH = 10;
export const MOON = 2.5;

export const gravityOf = (level: Pick<LevelDef, 'moon'>): number => (level.moon ? MOON : EARTH);

/** What things weigh here, as a share of what they do on the farm. */
export const weightIn = (world: World): number => {
  const { x, y } = world.getGravity();
  // On a board that is tipped (tilt.ts), part of it is sideways.
  return (x ? Math.hypot(x, y) : -y) / EARTH;
};

/** How fast things fall over the same distance, as a share of that. What slows them down goes by this too, or they would stop short. */
export const paceIn = (world: World): number => Math.sqrt(weightIn(world));

/** For whoever can't see the board. */
export const describeMoon = (): string => 'This is on the moon. Everything weighs a quarter of what it does on the farm, and falls half as fast.';

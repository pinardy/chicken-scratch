import { Vec2, type World } from 'planck';
import { DEG } from './geometry';

/**
 * Tipping the whole board. The player says how far, and the board gets there at its own speed. Levels without `tilt` never create
 * a Tilt at all.
 *
 * On screen the board stays where it is, and it is down that moves: things fall and roll towards the side that is tipped down. The
 * rules, so that a player can plan around them:
 *  - Everything that has weight feels it, the whole board over, and a balloon rises towards the other side.
 *  - It takes a third of a second to tip by 20 degrees. Let go, and it goes back to level just as fast.
 *  - Nothing moves before the first shape lands. Tipped by then, the board starts out that way.
 *  - Water, mud and high water stay level with the board. What floats drifts towards the lower side.
 *  - Things that stand on their own feet, like a fox, a goat or a crow, or go along a rail, like gates and lifts, don't mind. A chick
 *    that follows feels it as a slope.
 *
 * Whatever works with gravity asks the world, and that has a part sideways here: `weightIn` (moon.ts) is all of it, and
 * `getGravity().y` only what pulls towards the floor.
 */

/** Degrees per physics step: 60 a second. */
const TURNS = 1;
/** The player's angle is rounded to this many degrees. */
const GRAIN = 1;

export class Tilt {
  /** Where the player wants it, and where it is, in degrees. Above 0 the right side is down. */
  target = 0;
  angle = 0;
  /** How often it has been tipped to one side or the other since things began to move, and to which side it is now (see sideAfter). */
  count = 0;
  private side = 0;
  /** The first step has been made. Until then it only turns for show. */
  private begun = false;
  private readonly weight: number;

  constructor(
    private readonly world: World,
    /** The furthest it goes to either side. */
    readonly most: number,
  ) {
    this.weight = -world.getGravity().y;
  }

  /** What becomes of an angle the player asks for. */
  within(angle: number): number {
    const most = Math.floor(this.most / GRAIN) * GRAIN;
    // Adding 0 turns a -0 into a plain 0.
    return Math.max(-most, Math.min(most, Math.round(angle / GRAIN) * GRAIN)) + 0;
  }

  /** True while it is on its way. */
  get turning(): boolean {
    return this.angle !== this.target;
  }

  aim(angle: number): void {
    this.target = this.within(angle);
    if (this.begun) this.tally();
  }

  private tally(): void {
    const was = this.side;
    this.side = sideAfter(was, this.target, this.most);
    if (this.side && this.side !== was) this.count++;
  }

  /** Before anything moves, just so that it can be seen to tip. */
  idle(): void {
    if (this.turning) this.turnTo(this.next());
  }

  /** Ahead of a physics step. */
  before(): void {
    if (!this.begun) {
      this.begun = true;
      // However far it had got for show makes no difference.
      this.tally();
      if (this.angle || this.target) this.turnTo(this.target);
      return;
    }
    if (!this.turning) return;
    this.turnTo(this.next());
    for (let b = this.world.getBodyList(); b; b = b.getNext()) if (b.isDynamic() && b.isActive()) b.setAwake(true);
  }

  private next(): number {
    const left = this.target - this.angle;
    return Math.abs(left) <= TURNS ? this.target : this.angle + Math.sign(left) * TURNS;
  }

  private turnTo(angle: number): void {
    this.angle = angle;
    const a = angle * DEG;
    this.world.setGravity(angle ? new Vec2(this.weight * Math.sin(a), -this.weight * Math.cos(a)) : new Vec2(0, -this.weight));
  }
}

/**
 * To which side the board counts as tipped once the player has it at `angle`: -1 for left, 1 for right or 0. A phone gets there bit by
 * bit and is never still, so there is something in between where it stays what it `was`.
 */
export function sideAfter(was: number, angle: number, most: number): number {
  if (Math.abs(angle) >= most / 2) return Math.sign(angle);
  return Math.abs(angle) < most / 4 || Math.sign(angle) !== was ? 0 : was;
}

/** A direction on the board as it would be if up were straight up. */
export function upright(world: World, d: { x: number; y: number }): { x: number; y: number } {
  const g = world.getGravity();
  if (!g.x) return d;
  const size = Math.hypot(g.x, g.y);
  const [s, c] = [g.x / size, -g.y / size];
  return { x: d.x * c + d.y * s, y: d.y * c - d.x * s };
}

/** For whoever can't see the board. */
export const describeTilt = ({ most }: Tilt): string =>
  `The whole board can be tipped to either side, by up to ${most} degrees, and everything on it rolls that way. Hold the left or right arrow key, or one of the Tip buttons, and let go to level it again.`;

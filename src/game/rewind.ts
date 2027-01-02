import { Vec2 } from 'planck';
import type { Body } from 'planck';
import type { DrawnShape, Game, PieceInstance, Pose } from './engine';
import type { Part } from './parts';
import { Swaps, gapTo, wakeAround } from './swap';
import type { Vec } from './types';

/**
 * The rewind, on levels with `rewinds`, which is how often it can be done: one thing goes back to where it was, and everything else
 * carries on. Not to be mixed up with undo (undo.ts), which takes back what the player did.
 *
 * The rules, so that a player can plan around them:
 *  - It goes back BACK seconds along its own way, all at once: to where it was then, turned as it was, and as fast as it was. So it does
 *    the same again, unless something on its way has changed meanwhile.
 *  - Only the time that it was on the move counts. What has come to rest, or only creeps about, can be sent back later as well, so there
 *    is no hurry.
 *  - If it has not been on the move for that long, it goes back to where it began: a piece to where the level has it, a line to where it
 *    was drawn. A second rewind goes on from there, further back.
 *  - Only its place goes back. What has become of it stays as it is: its size, its paint, its cracks, and whether it burns.
 *  - Walls don't stop it, nor does chicken wire. If its old place is taken, it goes to the nearest spot with room, up to half a metre
 *    away. With no room that near nothing happens, and the rewind isn't used up.
 *  - Whatever is loose and all in one, drawn shapes included. Not what is nailed down, hinged, pinned, tied or stuck, on a lift, a wire or
 *    under a balloon, behind bars, nor what a whistle, a bubble, a crow, a cannon or a whirlwind has hold of. Nor animals that go where
 *    they like: the fox, the goat, the crow, the pig, dogs, sheep, and hens and chicks that walk.
 *  - It makes no noise: a sleeping dog hears only what comes of it.
 */
export const BACK = 3;
/** A tap this far beside something is still meant for it (m). */
export const REACH = 0.6;
/** How long its way back is to be seen (s). */
export const TRIP_TIME = 0.7;

const STEPS = BACK * 60;
/** Slower than this (m/s and radians/s) it only creeps, and that hardly counts: there is no new place on its tape before it has got this far (m, radians). */
const CREEPS = 0.6;
const TURNS = 2.5;
const PLACE = 0.05;
const TURN = 0.1;
/** Less than this far from where it would go (m, radians, m/s) there is no going back: it only settled where it stood. */
const FAR = 0.2;
const TURNED = 0.25;
const FAST = 0.6;

/** Numbers for each step on a tape: where, how it was turned, and how fast it went and turned. */
const PER = 6;

/** A place on a tape: where, turned how, and how fast it went and turned there. */
export interface Past extends Pose {
  vx: number;
  vy: number;
  spin: number;
}

/** What can be sent back. */
export type Thing = PieceInstance | DrawnShape;

/** Where a body has been, step by step, as far back as the rewinds of the level can get it. */
class Tape {
  private readonly log: Float64Array;
  private readonly size: number;
  /** The latest step, and how many there are before it. */
  private head = 0;
  steps = 0;

  constructor(body: Body, goes: number) {
    this.size = goes * STEPS + 1;
    this.log = new Float64Array(this.size * PER);
    this.write(body);
  }

  private write(body: Body): void {
    const { x, y } = body.getPosition();
    const v = body.getLinearVelocity();
    this.log.set([x, y, body.getAngle(), v.x, v.y, body.getAngularVelocity()], this.head * PER);
  }

  /** One more step. While the body lies still or creeps, the latest place is only brought up to date. The very first stays as it was. */
  note(body: Body): void {
    const from = this.at(Math.min(1, this.steps));
    const { x, y } = body.getPosition();
    const on =
      body.getLinearVelocity().length() > CREEPS ||
      Math.abs(body.getAngularVelocity()) > TURNS ||
      Math.hypot(x - from.x, y - from.y) > PLACE ||
      Math.abs(body.getAngle() - from.a) > TURN;
    if (on) {
      this.head = (this.head + 1) % this.size;
      this.steps = Math.min(this.steps + 1, this.size - 1);
    }
    if (this.steps) this.write(body);
  }

  /** How it was so many steps before the latest. */
  at(ago: number): Past {
    const i = ((this.head - ago + this.size) % this.size) * PER;
    const [x, y, a, vx, vy, spin] = this.log.subarray(i, i + PER);
    return { x, y, a, vx, vy, spin };
  }

  /** It is there again, and what came after has not happened to it. */
  wind(body: Body, ago: number): void {
    this.head = (this.head - ago + this.size) % this.size;
    this.steps -= ago;
    this.write(body);
  }
}

/** One that has been sent back: the way it went, latest first, and when. For the painter. */
export interface Trip {
  body: Body;
  way: Past[];
  time: number;
}

export class Rewinds implements Part {
  /** How many are left. */
  left: number;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { sentBack: 0 };
  /** The latest ones, for the painter. */
  readonly trips: Trip[] = [];
  /**
   * Only for show, and no part of the attempt, so nothing in here goes by them: whether the player has the rewind in hand, and where
   * something had no room a moment ago. Whoever sets these takes them back as well (components/Rewind.tsx).
   */
  inHand = false;
  refused: Vec | null = null;

  private readonly total: number;
  private readonly tapes = new Map<Body, Tape>();
  /** It knows what is loose, and where there is room. */
  private readonly room: Swaps;

  constructor(
    protected readonly game: Game,
    total: number,
  ) {
    this.left = this.total = total;
    this.room = new Swaps(game, 0);
  }

  // --------------------------------------------------------------- asking

  /** Everything that can be sent back now. */
  *candidates(): Generator<Thing> {
    for (const p of this.game.pieces) if (this.room.canSwap(p) && this.hasCome(p.body)) yield p;
    for (const d of this.game.drawn) if (!d.gone && !d.links && this.room.isLoose(d.body) && this.hasCome(d.body)) yield d;
  }

  /** Whether it has got anywhere that it could be sent back from. */
  private hasCome(body: Body): boolean {
    const then = this.then(body);
    if (!then) return false;
    const { x, y } = body.getPosition();
    return Math.hypot(then.x - x, then.y - y) > FAR || Math.abs(then.a - body.getAngle()) > TURNED || Math.hypot(then.vx, then.vy) > FAST;
  }

  /** How it was as long ago as it would be sent back. */
  then(body: Body) {
    const tape = this.tapes.get(body);
    return tape ? tape.at(Math.min(STEPS, tape.steps)) : null;
  }

  /** The way it would go, from where it is, and every so many steps another place. The last one is where it ends. */
  wayOf(body: Body, every: number): Past[] {
    const tape = this.tapes.get(body);
    if (!tape) return [];
    const far = Math.min(STEPS, tape.steps);
    const way: Past[] = [];
    for (let ago = 0; ago < far; ago += every) way.push(tape.at(ago));
    way.push(tape.at(far));
    return way;
  }

  /** The nearest thing to p that can be sent back, if there is one within reach. */
  aim(p: Vec, reach = REACH): Thing | null {
    let best: Thing | null = null;
    let [least, middle] = [Infinity, Infinity];
    for (const thing of this.candidates()) {
      const far = gapTo(thing.body, p);
      if (far > reach || far > least) continue;
      const { x, y } = thing.body.getWorldCenter();
      const mid = Math.hypot(x - p[0], y - p[1]);
      // Inside two at once, or as far from both: the one whose middle is nearer.
      if (far === least && mid >= middle) continue;
      [best, least, middle] = [thing, far, mid];
    }
    return best;
  }

  /** The same for a tap on where a thing would go, which is there to be seen as well. */
  aimThere(p: Vec, reach: number): Thing | null {
    let best: Thing | null = null;
    let least = reach;
    for (const thing of this.candidates()) {
      const then = this.then(thing.body)!;
      const far = Math.hypot(then.x - p[0], then.y - p[1]);
      if (far < least) [best, least] = [thing, far];
    }
    return best;
  }

  /** A spot on this thing that is meant for nothing else: what to hand to `Game.rewind` for it. */
  spotOn({ body }: Thing): Vec {
    const { x, y } = body.getWorldCenter();
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      const at: Vec = [(lo.x + hi.x) / 2, (lo.y + hi.y) / 2];
      if (gapTo(body, at) < 1e-6 && this.aim(at, 0.05)?.body === body) return at;
    }
    return [x, y];
  }

  /** Where there is room for it back there, or null if there is none. */
  plan({ body }: Thing): Vec2 | null {
    const then = this.then(body);
    return then && this.room.settle(body, new Vec2(then.x, then.y), [body], null, then.a);
  }

  // --------------------------------------------------------------- doing

  /** Send what is at this place back to where it was. False if there is nothing to send back, no room for it there, or none are left. */
  back(at: Vec): boolean {
    if (this.left <= 0) return false;
    const thing = this.aim(at);
    const to = thing && this.plan(thing);
    if (!to) return false;
    const { body, prev } = thing;
    const then = this.then(body)!;
    this.left--;
    this.count.sentBack++;
    this.trips.push({ body, way: this.wayOf(body, 6), time: this.time });
    if (this.trips.length > 3) this.trips.shift();
    wakeAround(body);
    body.setTransform(to, then.a);
    body.setLinearVelocity(new Vec2(then.vx, then.vy));
    body.setAngularVelocity(then.spin);
    // So that it isn't seen to fly across the board between two steps.
    Object.assign(prev, { x: to.x, y: to.y, a: then.a });
    const tape = this.tapes.get(body)!;
    tape.wind(body, Math.min(STEPS, tape.steps));
    // The physics would only notice what it touches now at the end of its next step, and until then it would sink in.
    (this.game.world as unknown as { findNewContacts(): void }).findNewContacts();
    this.refused = null;
    return true;
  }

  // ----------------------------------------------------------- simulation

  /** Everything that moves and is all in one, whether it can be sent back or not: what is held now may be free again later. */
  private *moving(): Generator<Body> {
    for (const { body } of this.game.pieces) if (!body.isStatic() && body.isActive()) yield body;
    for (const d of this.game.drawn) if (!d.gone && !d.links && !d.body.isStatic() && d.body.isActive()) yield d.body;
  }

  before(_dt: number, running: boolean): void {
    if (!running) return;
    for (const body of this.moving()) if (!this.tapes.has(body)) this.tapes.set(body, new Tape(body, this.total));
  }

  after(dt: number, running: boolean): void {
    this.time += dt;
    if (!running) return;
    // What sleeps has not got anywhere.
    for (const body of this.moving()) if (body.isAwake()) this.tapes.get(body)?.note(body);
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  /** True while there is somebody's way back to be seen. */
  get stirring(): boolean {
    const last = this.trips.at(-1);
    return last !== undefined && this.time - last.time < TRIP_TIME;
  }

  get notch(): string | number {
    return `${this.count.sentBack} ${this.inHand} ${this.refused ?? ''}`;
  }
}

/** What a screen reader is told about it. */
export const describeRewinds = (times: number): string =>
  `You can send one thing ${BACK} seconds back along its own way, ${times === 1 ? 'once' : `${times} times`}, while everything else carries on: take the rewind in hand and tap it. It is as fast as it was then, so it does the same again unless something has changed. Time that it lay still doesn't count.`;

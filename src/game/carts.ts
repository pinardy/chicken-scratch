import { CircleShape, PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, Fixture } from 'planck';
import type { PieceDef, Rect, Vec, ZoneDef } from './types';

/**
 * The hen house on wheels. It is one body: its wheels are round and all but free of friction, which is what a wheel
 * comes down to. So everything that knows about bodies knows about carts: rope, honey, water, fans, fire, undo.
 * Levels without one never create a Carts at all.
 *
 * The rules, so that a player can plan around them:
 *  - It rolls down anything steeper than about 3 degrees, and stays where it is on the level. Given a push there it
 *    slows down by half a metre per second every second.
 *  - Its wheels roll over what is no higher than their middle, if it is fast enough. A line standing on end stops it.
 *  - It weighs about as much as a hen and a half, and is heaviest at the wheels, so that it doesn't tip over easily.
 *  - A conveyor belt takes it along like everything else, as if somebody had put the brake on.
 *  - It is made of boards: it floats like a basket, burns if it `burns`, and no magnet cares for it.
 *  - A knock on the house is a knock on what is inside, once that has slid into the wall.
 */

/** Rolling resistance. The engine takes the root of this times what it rolls on, so with most things that comes to about 0.05. */
const ROLL = 0.005;
/** What a belt gets hold of the wheels with. */
export const WHEEL_ON_BELT = 0.7;
/** Wheels are this much denser than boards. */
const TYRES = 1.6;
/** Wheels off the ground lose this share of their spin every second, more or less. */
const SPIN_DOWN = 2;

/** How far the wheels and the eaves stick out from the walls, how thick those are, and how tall the eaves. */
const EAVES = 0.1;
const WALL = 0.12;
const EAVES_H = 0.17;

type CartShape = { w: number; h: number };

/** Everything there is to know about the way one is built, in its own frame. */
export interface CartPlan {
  /** Radius of a wheel, and where the two axles are. */
  r: number;
  axles: [Vec, Vec];
  /** The solid parts apart from the wheels: the bed, two walls and the eaves on top of them. All convex, counter-clockwise. */
  parts: Vec[][];
  /** The room inside. Its x and y are the middle. */
  room: Rect;
}

export function cartPlan({ w, h }: CartShape): CartPlan {
  const r = Math.min(0.2 * h, 0.16 * w, 0.42);
  const [top, floor, belly] = [h / 2, -h / 2 + 2 * r, -h / 2 + 1.15 * r];
  const out = w / 2 - EAVES;
  const inner = out - WALL;
  const lip = Math.min(EAVES_H, (top - floor) / 2);
  const box = (x0: number, y0: number, x1: number, y1: number): Vec[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return {
    r,
    axles: [[-w / 2 + r, -h / 2 + r], [w / 2 - r, -h / 2 + r]],
    parts: [
      box(-out, belly, out, floor),
      box(-out, floor, -inner, top - lip),
      box(inner, floor, out, top - lip),
      [[-w / 2, top - lip], [-inner, top - lip], [-inner, top], [-w / 2, top - lip * 0.55]],
      [[inner, top - lip], [w / 2, top - lip], [w / 2, top - lip * 0.55], [inner, top]],
    ],
    room: { x: 0, y: (floor + top) / 2, w: 2 * inner, h: top - floor },
  };
}

/** Build one. Its inside is a zone, as with a cup. */
export function shapeCart(body: Body, id: string, shape: CartShape, mat: { density: number; friction: number; restitution: number }): ZoneDef {
  const { r, axles, parts, room } = cartPlan(shape);
  for (const pts of parts) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
  axles.forEach(([x, y], i) => {
    body.createFixture({ shape: new CircleShape(new Vec2(x, y), r), ...mat, density: mat.density * TYRES, friction: ROLL, userData: { wheel: i } });
  });
  return { id: `${id}.inside`, on: id, ...room, hidden: true };
}

/** Which wheel of a cart this is, if it is one. */
function wheelOf(fixture: Fixture): number | null {
  return (fixture.getUserData() as { wheel?: number } | null)?.wheel ?? null;
}

export const isWheel = (fixture: Fixture): boolean => wheelOf(fixture) !== null;

export const isCart = (def: PieceDef): boolean => def.shape.kind === 'cart';

export interface Wheel {
  /** The axle, in the frame of the house. */
  at: Vec;
  /** How far it has turned (radians, counter-clockwise, as seen from the house), now and before the latest step. */
  turn: number;
  prev: number;
  /** How fast it turns (radians per second). */
  spin: number;
}

export interface Cart {
  def: PieceDef;
  body: Body;
  r: number;
  wheels: Wheel[];
  /** How far the first wheel had turned when it last squeaked. */
  squeaked: number;
}

/** Keeps track of the wheels, which is only for show: they turn as far as the house has rolled. */
export class Carts {
  readonly carts: Cart[] = [];
  /** How many turns the wheels have made so far, for the squeak. */
  squeaks = 0;

  constructor(pieces: Array<{ def: PieceDef; body: Body }>) {
    for (const { def, body } of pieces) {
      if (def.shape.kind !== 'cart') continue;
      const { r, axles } = cartPlan(def.shape);
      this.carts.push({ def, body, r, wheels: axles.map((at) => ({ at, turn: 0, prev: 0, spin: 0 })), squeaked: 0 });
    }
  }

  /** Carry on for the carts of another board that this one is made after. `twin` is what stands in for a body here. */
  adopt(old: Carts, twin: (body: Body) => Body | undefined): void {
    this.squeaks = old.squeaks;
    for (const cart of this.carts) {
      const was = old.carts.find((c) => twin(c.body) === cart.body);
      if (!was) continue;
      cart.squeaked = was.squeaked;
      was.wheels.forEach(({ turn, prev, spin }, i) => Object.assign(cart.wheels[i], { turn, prev, spin }));
    }
  }

  /** It has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    const cart = this.carts.find((c) => c.body === body);
    if (!cart || def.shape.kind !== 'cart') return;
    const { r, axles } = cartPlan(def.shape);
    Object.assign(cart, { def, r });
    cart.wheels.forEach((w, i) => (w.at = axles[i]));
  }

  after(dt: number): void {
    for (const cart of this.carts) {
      const { body, r, wheels } = cart;
      const rolls = body.isAwake() && body.isActive() ? rolling(body, r) : [];
      wheels.forEach((w, i) => {
        w.prev = w.turn;
        w.spin = rolls[i] ?? (body.isAwake() ? w.spin * (1 - SPIN_DOWN * dt) : 0);
        w.turn += w.spin * dt;
      });
      if (Math.abs(wheels[0].turn - cart.squeaked) >= 2 * Math.PI) {
        cart.squeaked = wheels[0].turn;
        this.squeaks++;
      }
    }
  }
}

/** For whoever can't see the board. */
export function describeCarts({ carts }: Carts): string {
  return carts.length === 1
    ? 'A hen house on wheels rolls down whatever slopes. It is open at the top.'
    : `${carts.length} hen houses on wheels roll down whatever slopes. They are open at the top.`;
}

/** How fast each wheel turns to keep up with what it stands on. Left out: a wheel in the air. */
function rolling(body: Body, r: number): number[] {
  const rolls: number[] = [];
  const firm: number[] = [];
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    const { contact } = e;
    if (!contact.isTouching() || !contact.isEnabled()) continue;
    const mine = contact.getFixtureA().getBody() === body;
    const i = wheelOf(mine ? contact.getFixtureA() : contact.getFixtureB());
    const m = contact.getWorldManifold(null);
    if (i === null || !m) continue;
    const push = contact.getManifold().points[0].normalImpulse;
    if (push <= (firm[i] ?? 0)) continue;
    firm[i] = push;
    rolls[i] = -slip(contact, body, mine, m.normal, m.points[0]) / r - body.getAngularVelocity();
  }
  return rolls;
}

/** How fast the axle goes over the ground, clockwise as seen from the front. */
function slip(contact: Contact, body: Body, mine: boolean, normal: { x: number; y: number }, at: { x: number; y: number }): number {
  const ground = (mine ? contact.getFixtureB() : contact.getFixtureA()).getBody();
  const wheel = (mine ? contact.getFixtureA() : contact.getFixtureB()).getShape() as CircleShape;
  // From the ground to the wheel, and then along the ground to the right of that.
  const side = mine ? -1 : 1;
  const [tx, ty] = [normal.y * side, -normal.x * side];
  const v = body.getLinearVelocityFromLocalPoint(wheel.getCenter());
  const g = ground.getLinearVelocityFromWorldPoint(new Vec2(at.x, at.y));
  return (v.x - g.x) * tx + (v.y - g.y) * ty - contact.getTangentSpeed();
}

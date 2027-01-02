import { Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { isCircle } from './bonus';
import { WHEEL_ON_BELT, isWheel } from './carts';
import { isHeld, type Button, type Gates } from './gates';
import { pullOn } from './planets';
import type { PieceDef, Vec } from './types';
import { isOnFeet } from './walkers';

/**
 * Conveyor belts. The engine calls `before` and `after` around every physics step; levels without a belt never
 * create a Belts at all.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever rests on a belt is taken along until it goes as fast as the belt, never faster. That goes for uphill,
 *    against the way it came and downhill as well, where a belt is a brake.
 *  - Round things ride like the rest. (By the book a ball on a belt mostly spins on the spot. A hen sits down.)
 *  - All of it is grip: up to about 30 degrees nothing slips back, and ice slips always.
 *  - The surface runs right round, so underneath it goes the other way.
 */

/** Friction of a belt that has none of its own. With plain things that makes a grip of 0.7, enough for 35 degrees. */
export const BELT_GRIP = 1;
/** How fast a belt slows down and speeds up again when it is turned round (m/s^2). */
const TURN_PULL = 8;

/** A drawn loop counts as round if its flattest side is at least this share of its longest reach from the middle. */
const ROUND = 0.75;

/**
 * A belt never stops shoving at what is stuck against a wall. If in this long (s) nothing has got further than
 * DRIFT (m), the board is as good as settled, and what has hardly turned either is laid to rest.
 */
const IDLE_TIME = 3;
const DRIFT = 0.12;
const DRIFT_TURN = 0.12;
/** More than this much of a turn (radians) on the spot, and it will spin for ever, like a wheel on a pin. */
const SPUN = 5;

export interface Belt {
  def: PieceDef;
  body: Body;
  /** How fast it runs right now (m/s), clockwise as seen from the front, and how fast when nobody has turned it round. */
  speed: number;
  readonly usual: number;
  /** Metres it has run, for the painter: only ever used to say where the cleats are. */
  run: number;
  /** The buttons that turn it round, and the sign they share with it. */
  buttons: Button[];
  sign: number | null;
  /** It needs power, and has none (circuits.ts). */
  off?: boolean;
  /** Its lever is over (levers.ts). */
  flipped?: boolean;
}

interface Grip {
  /** Way the surface goes, how fast, and the most it can pull (N). */
  way: Vec;
  speed: number;
  most: number;
}

/** Belts are painted by render/belts.ts instead of the usual piece painters. */
export function isBeltPiece(def: PieceDef): boolean {
  return Boolean(def.belt) && def.shape.kind === 'box';
}

export class Belts {
  readonly belts: Belt[] = [];
  /** How often a belt has been turned round, for the sound. */
  turns = 0;
  /** Things are still being shoved about, but nothing gets anywhere any more. */
  idle = false;

  private readonly round = new Set<Body>();
  private readonly from = new Map<Body, { x: number; y: number; a: number }>();
  private since = 0;

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
    gates: Gates | null,
  ) {
    for (const { def, body } of pieces) {
      // Chicks that walk have their own two feet on it.
      if (def.shape.kind === 'ball' && !isOnFeet(def)) this.round.add(body);
      if (!isBeltPiece(def)) continue;
      const buttons = gates?.buttons.filter((b) => b.def.button!.opens === def.id) ?? [];
      // Gates have the first signs.
      const sign = buttons.length ? gates!.gates.length + this.belts.filter((b) => b.sign !== null).length : null;
      for (const b of buttons) b.sign = sign;
      const belt: Belt = { def, body, usual: def.belt!, speed: 0, run: 0, buttons, sign, ...(def.wired && { off: true }) };
      belt.speed = wish(belt);
      this.belts.push(belt);
    }
    // Grip that isn't a ride (see `carry`) is left to the engine, which only has to know how fast the surface runs.
    world.on('pre-solve', (contact) => {
      const a = contact.getFixtureA().getBody();
      const b = contact.getFixtureB().getBody();
      const belt = this.belts.find((x) => x.body === a || x.body === b);
      if (!belt) return;
      if (this.rides(belt.body === a ? b : a)) contact.setFriction(0);
      else {
        contact.resetFriction();
        if (isWheel(contact.getFixtureA()) || isWheel(contact.getFixtureB())) contact.setFriction(WHEEL_ON_BELT);
        // Clockwise is the same sign whichever side of the contact the belt is on.
        contact.setTangentSpeed(belt.speed);
      }
    });
  }

  addDrawn(body: Body, points: Vec[]): void {
    const far = points.map(([x, y]) => Math.hypot(x, y));
    if (points.length < 2 || (isCircle(points) && Math.min(...far) > ROUND * Math.max(...far))) this.round.add(body);
    else this.round.delete(body);
  }

  /** Fresh from the egg, it has two feet (hatching.ts). */
  hatched(body: Body): void {
    this.round.delete(body);
  }

  /** For a free play board that takes over from another: belts that are still there run on as they did. `twin` has the new body for an old one. */
  adopt(old: Belts, twin: (body: Body) => Body | undefined): void {
    for (const b of this.belts) {
      const was = old.belts.find((o) => twin(o.body) === b.body);
      // One that was put up just now has known its buttons all along.
      if (was) Object.assign(b, { speed: was.speed, run: was.run });
      else b.speed = wish(b);
    }
  }

  /** Before anything moves: each as fast as it should be, without taking its time. */
  settle(): void {
    for (const b of this.belts) b.speed = wish(b);
  }

  /** True while a belt is being turned round. */
  get turning(): boolean {
    return this.belts.some((b) => b.speed !== wish(b));
  }

  /** Ahead of a physics step. Pushes are read as in Gates.after: `round` is how long one round of solving is. */
  before(dt: number, round = dt): void {
    for (const b of this.belts) {
      const to = wish(b);
      b.run += b.speed * dt;
      if (b.speed === to) continue;
      if (b.speed === -to) this.turns++;
      b.speed = to > b.speed ? Math.min(to, b.speed + TURN_PULL * dt) : Math.max(to, b.speed - TURN_PULL * dt);
      for (let e = b.body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching()) e.other?.setAwake(true);
    }
    this.carry(dt, round);
  }

  /** Round things are pulled along by the middle, as if they had a flat bottom, and kept from rolling. */
  private carry(dt: number, round: number): void {
    const riders = new Map<Body, Grip[]>();
    for (const belt of this.belts) {
      for (let e = belt.body.getContactList(); e; e = e.next ?? null) {
        const { contact, other } = e;
        if (!other || !contact.isTouching() || !other.isAwake() || !this.rides(other)) continue;
        const m = contact.getWorldManifold(null);
        if (!m) continue;
        const side = contact.getFixtureA().getBody() === belt.body ? 1 : -1;
        const { points, pointCount } = contact.getManifold();
        let push = 0;
        for (let i = 0; i < pointCount; i++) push += points[i].normalImpulse / round;
        const grip = Math.sqrt(contact.getFixtureA().getFriction() * contact.getFixtureB().getFriction());
        const held = riders.get(other) ?? [];
        held.push({ way: [m.normal.y * side, -m.normal.x * side], speed: belt.speed, most: grip * push });
        riders.set(other, held);
      }
    }
    for (const [body, grips] of riders) {
      const most = grips.reduce((sum, g) => sum + g.most, 0);
      if (most <= 0) continue;
      const mass = body.getMass();
      const v = body.getLinearVelocity();
      const planet = pullOn(body);
      const down = this.world.getGravity().y * body.getGravityScale() + (planet?.y ?? 0);
      const aside = this.world.getGravity().x * body.getGravityScale() + (planet?.x ?? 0);
      for (const { way, speed, most: mine } of grips) {
        // What it takes to go exactly as fast as the belt after this step, weight included. Two belts share the work.
        const need = (mass * ((speed - v.x * way[0] - v.y * way[1]) / dt - down * way[1] - aside * way[0]) * mine) / most;
        const pull = Math.max(-mine, Math.min(mine, need));
        body.applyForceToCenter(new Vec2(way[0] * pull, way[1] * pull), false);
      }
      const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared();
      // How far out it is gripped: for a ball its radius.
      const arm = Math.sqrt((2 * inertia) / mass);
      const spin = (-body.getAngularVelocity() * inertia) / dt;
      body.applyTorque(Math.max(-most * arm, Math.min(most * arm, spin)), false);
    }
  }

  /** A wheel that is pinned or tied to the board has nowhere to go: the belt turns it, as it would any wheel. */
  private rides(body: Body): boolean {
    return this.round.has(body) && !isHeld(body);
  }

  /** After a physics step. `busy` is whether anything else is under way, which there is no telling the end of from here. */
  after(dt: number, busy: boolean): void {
    this.since += dt;
    const awake: Body[] = [];
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      // A mill may not sleep. It is never done, so there is no waiting for it.
      if (b.isDynamic() && b.isAwake() && b.isActive() && b.isSleepingAllowed()) awake.push(b);
    }
    const now = (b: Body) => ({ x: b.getPosition().x, y: b.getPosition().y, a: b.getAngle() });
    const start = () => {
      this.since = 0;
      this.idle = false;
      this.from.clear();
      for (const b of awake) this.from.set(b, now(b));
    };
    const turned = (b: Body) => Math.abs(b.getAngle() - this.from.get(b)!.a);
    const strayed = (b: Body) => {
      const p = this.from.get(b);
      return !p || Math.hypot(b.getPosition().x - p.x, b.getPosition().y - p.y) > DRIFT;
    };
    if (busy || this.turning || awake.length === 0 || awake.some(strayed)) return start();
    if (this.idle || this.since < IDLE_TIME) return;
    if (awake.every((b) => turned(b) < DRIFT_TURN)) {
      for (const b of awake) b.setAwake(false);
      start();
    } else if (awake.every((b) => turned(b) < DRIFT_TURN || turned(b) > SPUN)) this.idle = true;
    else start();
  }
}

/** The speed it should have, given its buttons and its power. */
const wish = (b: Belt): number => (b.off ? 0 : b.buttons.some((x) => x.down) !== Boolean(b.flipped) ? -b.usual : b.usual);

/** What a screen reader is told about them. */
export function describeBelts({ belts }: Belts): string {
  const ways = new Set(belts.map((b) => (b.speed >= 0 ? 'right' : 'left')));
  const wired = belts.some((b) => b.buttons.length);
  const [what, runs] = belts.length === 1 ? ['A conveyor belt', 'carries'] : ['Conveyor belts', 'carry'];
  return `${what} ${runs} things to the ${[...ways].join(' and the ')}.${wired ? ' Pressing the button with the same sign turns a belt round.' : ''}`;
}

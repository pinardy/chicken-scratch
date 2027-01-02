import { RevoluteJoint, Vec2 } from 'planck';
import type { Body, World } from 'planck';
import type { DrawnShape, Game } from './engine';
import { PIN_FRICTION } from './engine';
import { takeAway } from './fire';
import { DEG, simplify } from './geometry';
import { heldTo, moveJoint } from './joints';
import { gravityOf, paceIn, weightIn } from './moon';
import type { Part } from './parts';
import { worldOf, type Rope } from './rope';
import { DRAWN_DAMPING, HALF, shapeLine } from './stroke';
import type { Vec } from './types';

/**
 * Clay ink. The engine makes a Clay only on levels that offer it.
 *
 * The rules, so that a player can plan around them:
 *  - A line of it is soft at first. It bends where its own weight, or what lies on it, is more than it can hold up: a long stretch in
 *    the air soon, a short end hardly at all. It gives slowly, and it stays bent.
 *  - DRY seconds after it was put down it is hard, in the shape it has by then, and never bends again. It weighs what other ink does, soft or
 *    hard. Before the board moves, and on pin levels before the player lets go, it doesn't dry.
 *  - Touching things makes no difference. Fire bakes it at once, and doesn't burn it. Under water it stays soft for as long as it is there.
 *  - It doesn't stick or tie on, but soft it has a good grip, and soft it lands softly. Two ends that are drawn up against each other are pinched
 *    together, and make a ring.
 *  - A dot is a ball of clay and never was soft. So is a line on a hub, which is a wheel.
 *  - Pins, knots and honey hold it while it is soft, and hold on to the same spot when it is hard. The knife, scissors and the eraser
 *    work on it either way, and both halves of a cut go on drying. A whistle stops its clock as well.
 *
 * Soft, it is a chain of links, kept by Ropes (rope.ts) as rope is. Hard, it is one body like any other line: that of its middle link,
 * with the outline of them all.
 */

/** How long it takes to dry (s). */
export const DRY = 3;
/** For this long the dust of one that has just hardened hangs around it (s). */
export const DUST_TIME = 0.6;

/** What a bend takes before it gives at all (N·m), and how much more for every radian a second that it gives (N·m·s). */
const HOLDS = 0.1;
const TOUGH = 3;
/** Towards the end it sets: it is this many times as tough by the time it is hard, most of it within the last stretch. */
const SETS = 60;
/** How fast the memory of how fast a bend was giving fades: this much of it is new every step. Without one it would stick and slip by turns. */
const NEW = 0.15;
/** No bend gets sharper than this. */
const SHARPEST = 125 * DEG;
const SPIN_DAMPING = 0.5;
/** The warmth of a fire reaches this far (m). It is looked for every so many steps. */
const WARMTH = 0.06;
const LOOK = 6;
/** Chords that are straight to within this (m) become one piece. */
const STRAIGHT = 0.006;

const TAU = Math.PI * 2;

/** What makes a rope a line of soft clay. */
export interface Wet {
  /** How dry it is, 0..1. */
  dry: number;
  /** Its two ends are pinched together. */
  ring: boolean;
}

/** A bend, and how fast it has been giving of late (1/s). */
class Bend extends RevoluteJoint {
  rate = 0;
}

/** Join the links of a fresh line of clay. */
export function bond(world: World, { links, clay }: Rope): void {
  const n = links.length;
  links.forEach((l, i) => {
    const before = links[i - 1] ?? (clay!.ring && n > 2 ? links[n - 1] : null);
    l.body.setLinearDamping(0);
    l.body.setAngularDamping(SPIN_DAMPING * paceIn(world));
    if (!before) return;
    const [p, q] = [wayOf(before), wayOf(l)];
    const bent = Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]);
    const most = Math.max(SHARPEST, Math.abs(bent));
    world.createJoint(
      new Bend({
        bodyA: before.body,
        bodyB: l.body,
        localAnchorA: new Vec2(...before.b),
        localAnchorB: new Vec2(...l.a),
        enableMotor: true,
        motorSpeed: 0,
        // A copy (free play) may have been turned right round a few times less than what it is joined to.
        referenceAngle: Math.round((l.body.getAngle() - before.body.getAngle()) / TAU) * TAU,
        maxMotorTorque: HOLDS * weightIn(world),
        enableLimit: true,
        lowerAngle: -most - bent,
        upperAngle: most - bent,
      }),
    );
  });
}

const wayOf = ({ a, b }: { a: Vec; b: Vec }): Vec => [b[0] - a[0], b[1] - a[1]];

export class Clay implements Part {
  /** What has happened so far that can be heard. */
  readonly count = { clayDries: 0, clayBakes: 0 };
  /** What has hardened lately, and when, by `time`. */
  readonly dust: Array<{ shape: DrawnShape; at: number; baked: boolean }> = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  private steps = 0;

  constructor(private readonly game: Game) {}

  /** The lines that are still soft. */
  get soft(): DrawnShape[] {
    return this.game.drawn.filter((d) => d.rope?.clay && !d.gone);
  }

  before(dt: number, _running: boolean): void {
    this.time += dt;
    this.steps++;
    for (const shape of this.soft) {
      const { links, clay } = shape.rope!;
      if (this.steps % LOOK === 0 && links.some((l) => this.game.fires?.warms(l.body, WARMTH))) {
        this.harden(shape, true);
        continue;
      }
      if (this.ticks(shape)) clay!.dry += dt / DRY;
      if (clay!.dry >= 1 - 1e-9) this.harden(shape);
      else this.knead(shape.rope!);
    }
  }

  after(_dt: number, _running: boolean): void {}

  /** Whether the clock of this one is running: not under water, and not while it is held still. */
  private ticks({ rope }: DrawnShape): boolean {
    return rope!.links.every((l) => l.body.isDynamic()) && !this.soaked(rope!);
  }

  /** In the water, if only in part. */
  soaked({ links }: Rope): boolean {
    return links.some((l) => this.game.pond?.isWet(l.body));
  }

  /** How much every bend holds up during this step. */
  private knead({ links, clay }: Rope): void {
    const { world } = this.game;
    const weight = weightIn(world);
    const set = 1 + (SETS - 1) * clay!.dry ** 6;
    for (const { body } of links) {
      for (let j = body.getJointList(); j; j = j.next ?? null) {
        const { joint } = j;
        if (!(joint instanceof Bend) || joint.getBodyB() !== body) continue;
        joint.rate += (Math.abs(joint.getJointSpeed()) - joint.rate) * NEW;
        // Not through its setter, which wakes both ends of it every time.
        (joint as unknown as { m_maxMotorTorque: number }).m_maxMotorTorque = (HOLDS + TOUGH * joint.rate) * set * weight;
      }
    }
  }

  // ------------------------------------------------------------ hardening

  /** From here on it is one body, as heavy and as fast as all of its links together, and whatever held them holds that. */
  private harden(shape: DrawnShape, baked = false): void {
    const { game } = this;
    const { ropes, pond, honey } = game;
    const { links, clay } = shape.rope!;
    const { body } = shape;
    const line = spine(shape.rope!);
    if (clay!.ring) line.push(line[0]);

    let [mass, vx, vy, cx, cy] = [0, 0, 0, 0, 0];
    for (const l of links) {
      const m = l.body.getMass();
      const [v, c] = [l.body.getLinearVelocity(), l.body.getWorldCenter()];
      [mass, vx, vy, cx, cy] = [mass + m, vx + m * v.x, vy + m * v.y, cx + m * c.x, cy + m * c.y];
    }
    [vx, vy, cx, cy] = [vx / mass, vy / mass, cx / mass, cy / mass];
    let spin = 0;
    for (const l of links) {
      const m = l.body.getMass();
      const [v, c] = [l.body.getLinearVelocity(), l.body.getWorldCenter()];
      const own = l.body.getInertia() - m * l.body.getLocalCenter().lengthSquared();
      spin += m * ((c.x - cx) * (v.y - vy) - (c.y - cy) * (v.x - vx)) + own * l.body.getAngularVelocity();
    }

    for (const l of links) {
      for (const { joint, at } of heldTo(game, l.body)) {
        if (joint instanceof Bend) {
          game.world.destroyJoint(joint);
          continue;
        }
        if (l.body === body) continue;
        const w = body.getLocalPoint(l.body.getWorldPoint(new Vec2(...at)));
        moveJoint(game, joint, l.body, body, [w.x, w.y]);
      }
    }
    const fixture = body.getFixtureList()!;
    const mat = { friction: fixture.getFriction(), restitution: fixture.getRestitution() };
    for (const l of links) {
      if (l.body === body) continue;
      honey?.split(l.body, () => body);
      pond?.reshape(l.body, [], HALF);
      takeAway(l.body);
    }
    takeAway(body);
    body.setActive(true);
    body.destroyFixture(fixture);
    const points = simplify(line, STRAIGHT).map((p): Vec => {
      const l = body.getLocalPoint(new Vec2(...p));
      return [l.x, l.y];
    });
    shapeLine(body, points, mat);
    // The corners have been cut a little, and it weighs what it did.
    for (let f = body.getFixtureList(); f; f = f.getNext()) f.setDensity((f.getDensity() * mass) / body.getMass());
    body.resetMassData();
    body.setLinearVelocity(new Vec2(vx, vy));
    body.setAngularVelocity(spin / (body.getInertia() - body.getMass() * body.getLocalCenter().lengthSquared()));
    body.setAwake(true);
    pond?.reshape(body, points, HALF, 'clay');
    game.belts?.addDrawn(body, points);
    ropes!.drop(shape.rope!);
    Object.assign(shape, { points, rope: undefined, links: undefined });
    this.repin(body);

    this.count[baked ? 'clayBakes' : 'clayDries']++;
    this.dust.push({ shape, at: this.time, baked });
    if (this.dust.length > 8) this.dust.shift();
  }

  /** A pin was made for the weight of a single link. */
  private repin(body: Body): void {
    const pins = this.game.pins.filter((p) => p.joint.getBodyB() === body);
    for (const pin of pins) {
      const joint = pin.joint as RevoluteJoint;
      const mass = body.getMass();
      const arm = Vec2.distance(body.getLocalCenter(), joint.getLocalAnchorB());
      const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * arm * arm;
      joint.setMaxMotorTorque(PIN_FRICTION * gravityOf(this.game.level) * Math.sqrt(mass * inertia));
    }
    body.setAngularDamping(pins.length ? 0.2 : DRAWN_DAMPING);
  }

  // ----------------------------------------------------- for everybody else

  /** What is still drying has not settled, however quiet it is. What is under water never will be dry. */
  get busy(): boolean {
    return this.soft.some((d) => this.ticks(d));
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return this.busy || this.dust.some(({ at }) => this.time - at < DUST_TIME);
  }

  get notch(): string | number {
    return this.count.clayDries + this.count.clayBakes;
  }

  /** Free play goes on with another board. How dry each line is went along with its links (rope.ts). */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Clay;
    Object.assign(this.count, old.count);
    this.time = old.time;
    for (const d of old.dust) {
      const shape = this.game.drawn.find((x) => x.body === twin(d.shape.body));
      if (shape) this.dust.push({ ...d, shape });
    }
  }
}

/** The line through the middle of a soft one, on the board. */
export function spine({ links, clay }: Rope): Vec[] {
  const n = links.length;
  const at = (i: number): Vec => {
    const before = links[i - 1] ?? (clay?.ring ? links[n - 1] : undefined);
    const ends = [before && worldOf({ body: before.body, local: before.b }), links[i] && worldOf({ body: links[i].body, local: links[i].a })].filter((p) => p !== undefined);
    return [ends.reduce((s, p) => s + p[0], 0) / ends.length, ends.reduce((s, p) => s + p[1], 0) / ends.length];
  };
  return Array.from({ length: n + (clay?.ring ? 0 : 1) }, (_, i) => at(i));
}

/** Clay that hasn't dried yet lands without a sound (hush.ts). */
export const isSoftClay = (d?: DrawnShape): boolean => Boolean(d?.rope?.clay);

/** What a screen reader is told about it. */
export function describeClay({ soft }: Clay): string {
  const now = soft.length ? ` ${soft.length === 1 ? 'One line is' : `${soft.length} lines are`} still soft.` : '';
  return `A line in clay ink is soft for ${DRY} seconds after things start to move. It sags under its own weight and whatever lies on it, and stays bent. Then it is hard, in the shape it has by then. Fire bakes it at once, and water keeps it soft.${now}`;
}

import { AABB, BoxShape, RevoluteJoint, RopeJoint, Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { DEG } from './geometry';
import { INK_CHOICES } from './inks';
import { paceIn } from './moon';
import { STROKE_W, inkCost } from './stroke';
import type { InkChoice, PenId, PieceDef, Vec } from './types';

/**
 * Scales: a beam that turns on top of its post, with a pan hanging from either end. The engine calls `before` and `after` around
 * every physics step; levels without a pair never create a Scales at all.
 *
 * The rules, so that a player can plan around them:
 *  - Ink is weight, and so is everything else. The heavier pan sinks, by about 5 degrees for every half metre of line that it has
 *    too much, and the beam stops at 20 degrees: 2 m too much, or 20, look the same.
 *  - What counts is how hard each pan is pressed down, wherever on it that is: so a balloon under a pan makes it lighter, wind,
 *    water and magnets count for what they push and pull, and on the moon nothing changes, as both sides weigh a quarter.
 *  - The pans stay level, whatever the beam does. What stands in one stays in it.
 *  - Beam and pans weigh nothing themselves: they fall neither down nor, in an upside-down zone, up. Tipping the board tips
 *    what is in the pans and leaves the beam alone.
 *  - They are balanced when the beam is within LEVEL degrees of level and has been for DWELL seconds, with at least the weight of
 *    a dot in either pan, and hanging free: nothing on them may touch the ground, or anything fixed, or be pinned or tied to it.
 *    That is a quarter of a metre of line either way, so a dot is always fine enough to get there.
 *  - The beam and the pans are solid. The strings are not: lines and birds pass in front of them.
 *
 * Beam and pans are bodies of planck's with hinges between them, so that everything else on the board meets them as it meets
 * anything: they can be stood on, pushed up, blown at, tied to and stuck to. A pan can't turn, which is what keeps it level and makes
 * it the same wherever its load lies. What pulls the beam back to level is not a weight below the hinge, as on real scales, but a
 * torque that does the same and goes by the board, not by which way things fall.
 */

/** The beam stops this far from level (degrees), and counts as level within this. */
export const MOST_TILT = 20;
export const LEVEL = 2.5;
/** The difference in weight, in metres of line, that tips it 45 degrees: the tangent of its angle is the difference over this. */
export const SENSE = 5.5;
/** It has to stay level for this long (s), so that swinging through doesn't count. */
export const DWELL = 0.5;
/** The least that has to be in a pan, in metres of line: a bit less than a dot. */
export const LEAST = 0.25;

/** How thick the beam is, and how far it goes on beyond where the pans hang (m). */
export const BEAM_H = 0.16;
export const BEAM_END = 0.12;
/** A pan: how thick its plate is, and how wide and high the rim at either end of it (m). */
export const PAN_T = 0.12;
export const RIM_W = 0.1;
export const RIM_H = 0.12;

/** How far the dial behind the beam reaches up from where it turns (m). */
export const DIAL_R = 1;

/** What a metre of line weighs (kg). */
const METRE = STROKE_W;
/** What a pan and a beam weigh when they are pushed about (kg, and kg per metre). Gravity doesn't get hold of them. */
const PAN_MASS = 0.35;
const BEAM_MASS = 0.12;
/** How much of what it would take to stop the beam swinging at all. */
const DAMPING = 0.7;
/** A pan feels the average over this many steps, as a button does, and no knock counts for more than this many metres of line. */
const READINGS = 24;
const HARDEST = 60;
/** Never to collide with each other: the parts of a pair of scales. Rope has -1. */
const SCALE_GROUP = -2;
/** Slower than this at the pans (m/s) for this long (s), and the scales have come to rest. */
const REST_SPEED = 0.01;
const REST_TIME = 0.5;
/** Nothing on the scales has got anywhere if it is no further than this (m) from where it was, for this long (s): longer than a beam hangs at the end of a swing. */
const REST_DRIFT = 0.005;
const REST_WAIT = 1.5;
/** A beam that still turns faster than this (rad/s) is kept awake. */
const CREEP = 0.002;
/** Faster than this at the pans (m/s), and the beam is on its way through level, not there. */
const STEADY = 0.02;
/** It creaks for every so many degrees that the beam has turned. */
const CREAK_EVERY = 9;
/** As far as the search for something fixed goes. Beyond that many things the scales are taken to hang free. */
const MOST_SEEN = 80;

export interface Pan {
  body: Body;
  joint: RevoluteJoint;
  /** -1 for the left one. */
  side: -1 | 1;
  /** Metres of line pressing on it, knocks left out. Below 0 if it is being lifted. */
  load: number;
  /** Something on it leans on the ground or is held by it. */
  propped: boolean;
  readonly recent: number[];
}

export interface Scale {
  def: PieceDef;
  post: Body;
  beam: Body;
  hinge: RevoluteJoint;
  pans: [Pan, Pan];
  arm: number;
  drop: number;
  /** How wide a pan is. */
  wide: number;
  /** Where the beam turns. */
  pivot: Vec;
  /** The angle of the beam before the latest step, for the painter. */
  prev: number;
  /** Something lies on the beam that leans on the ground. */
  propped: boolean;
  /** For how long it has been level with something on both pans (s). */
  level: number;
  /** For how long it has hardly moved (s). */
  rested: number;
  /** How far the beam has turned in all, either way (degrees). */
  run: number;
  /** Where everything on the scales was when any of it last got anywhere, and how long ago that is (s). */
  idle: { time: number; from: Map<Body, Vec> };
}

/** What Scales needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
}

/** How wide the pans of a pair are: wide enough for a hen and a bit, and never so wide that the two meet in the middle. */
export const panWidth = (arm: number): number => Math.min(1.6, 2 * arm - 0.6);

/** Where the beam of a pair turns: in the middle of the top of its post. */
export function pivotOf(def: PieceDef): Vec {
  const h = def.shape.kind === 'box' ? def.shape.h : 0;
  const a = (def.angle ?? 0) * DEG;
  return [def.x - (h / 2) * Math.sin(a), def.y + (h / 2) * Math.cos(a)];
}

/**
 * Everything solid about a pair besides its post, as boxes around (0, 0) where the beam turns: the beam, and of either pan the plate and
 * its two rims. For whoever has to know where a pair is without building one.
 */
export function scaleParts({ arm, drop }: { arm: number; drop: number }): Array<{ x0: number; y0: number; x1: number; y1: number }> {
  const half = panWidth(arm) / 2;
  const long = arm + BEAM_END;
  const pans = [-arm, arm].flatMap((x) => [
    { x0: x - half, y0: -drop - PAN_T, x1: x + half, y1: -drop },
    { x0: x - half, y0: -drop, x1: x - half + RIM_W, y1: -drop + RIM_H },
    { x0: x + half - RIM_W, y0: -drop, x1: x + half, y1: -drop + RIM_H },
  ]);
  return [{ x0: -long, y0: -BEAM_H / 2, x1: long, y1: BEAM_H / 2 }, ...pans];
}

/** What a line weighs on the scales, in metres of plain line: each ink has its own weight, and a balloon has less than none. */
export function weightOf(line: Vec[], ink: InkChoice, pen?: PenId): number {
  return inkCost(line, pen) * INK_CHOICES[ink].gravityScale * (ink === 'elastic' ? 0.5 : 1);
}

export class Scales {
  readonly scales: Scale[] = [];
  /** How often each of these has happened, for the sounds: a creak of the beam, and coming level. */
  readonly count = { groans: 0, dings: 0 };

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) if (def.scale && def.shape.kind === 'box') this.scales.push(this.build(def, body));
  }

  private build(def: PieceDef, post: Body): Scale {
    const { world } = this.board;
    const { arm, drop } = def.scale!;
    const wide = panWidth(arm);
    const pivot = pivotOf(def);
    for (let f = post.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: SCALE_GROUP, categoryBits: f.getFilterCategoryBits(), maskBits: f.getFilterMaskBits() });
    const loose = { type: 'dynamic' as const, gravityScale: 0 };
    const beam = world.createBody({ ...loose, position: new Vec2(...pivot) });
    const long = arm + BEAM_END;
    beam.createFixture({ shape: new BoxShape(long, BEAM_H / 2), density: BEAM_MASS / BEAM_H, friction: 0.5, filterGroupIndex: SCALE_GROUP });
    const hinge = world.createJoint(new RevoluteJoint({ enableLimit: true, lowerAngle: -MOST_TILT * DEG, upperAngle: MOST_TILT * DEG }, post, beam, new Vec2(...pivot)))!;
    const pans = ([-1, 1] as const).map((side): Pan => {
      const at = new Vec2(pivot[0] + side * arm, pivot[1]);
      const body = world.createBody({ ...loose, position: at, fixedRotation: true });
      const area = wide * PAN_T + 2 * RIM_W * RIM_H;
      const mat = { density: PAN_MASS / area, friction: 0.6, filterGroupIndex: SCALE_GROUP };
      body.createFixture({ shape: new BoxShape(wide / 2, PAN_T / 2, new Vec2(0, -drop - PAN_T / 2)), ...mat });
      for (const end of [-1, 1]) body.createFixture({ shape: new BoxShape(RIM_W / 2, RIM_H / 2, new Vec2(end * (wide / 2 - RIM_W / 2), -drop + RIM_H / 2)), ...mat });
      const joint = world.createJoint(new RevoluteJoint({}, beam, body, at))!;
      // Far too long to hold anything, but it says to whoever asks that a pan is part of what is nailed to the board: no gate lifts it, and no goat butts it.
      world.createJoint(new RopeJoint({ maxLength: 100 }, post, body, at));
      return { body, joint, side, load: 0, propped: false, recent: [] };
    }) as [Pan, Pan];
    const scale: Scale = { def, post, beam, hinge, pans, arm, drop, wide, pivot, prev: 0, propped: false, level: 0, rested: REST_TIME, run: 0, idle: { time: 0, from: new Map() } };
    // What stands in a pan to begin with is known before anything has moved.
    for (const pan of pans) {
      pan.load = this.standing(scale, pan) / METRE;
      for (let i = 0; i < READINGS; i++) pan.recent.push(pan.load);
    }
    return scale;
  }

  /** The mass of what stands in a pan, one thing on top of another, by where everything is. Only used before anything has moved. */
  private standing({ wide, drop }: Scale, pan: Pan): number {
    const { x, y } = pan.body.getPosition();
    const tops = [{ x0: x - wide / 2, x1: x + wide / 2, y: y - drop }];
    const found = new Set<Body>();
    let mass = 0;
    for (let again = true; again; ) {
      again = false;
      for (const { body } of this.board.pieces) {
        if (!body.isDynamic() || found.has(body)) continue;
        const box = boundsOf(body);
        const c = body.getWorldCenter();
        if (!box || !tops.some((t) => c.x > t.x0 && c.x < t.x1 && Math.abs(box.y0 - t.y) < 0.06)) continue;
        found.add(body);
        mass += body.getMass() * body.getGravityScale();
        tops.push({ x0: box.x0, x1: box.x1, y: box.y1 });
        again = true;
      }
    }
    return mass;
  }

  of(body: Body): Scale | undefined {
    return this.scales.find((s) => s.post === body);
  }

  /** Whether this body is a beam or a pan. */
  has(body: Body): boolean {
    return this.scales.some((s) => s.beam === body || s.pans.some((p) => p.body === body));
  }

  /** The condition `balanced`. */
  isBalanced(post: Body): boolean {
    return (this.of(post)?.level ?? 0) >= DWELL;
  }

  /** True while a beam is on its way somewhere. */
  get busy(): boolean {
    return this.scales.some((s) => s.rested < REST_TIME);
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(old: Scales, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const was of old.scales) {
      const post = twin(was.post);
      const s = post && this.of(post);
      // One that has another size is another pair of scales.
      if (!s || s.arm !== was.arm || s.drop !== was.drop || s.pivot[0] !== was.pivot[0] || s.pivot[1] !== was.pivot[1]) continue;
      follow(s.beam, was.beam);
      s.pans.forEach((pan, i) => {
        const from = was.pans[i];
        follow(pan.body, from.body);
        Object.assign(pan, { load: from.load, propped: from.propped });
        pan.recent.splice(0, READINGS, ...from.recent);
      });
      Object.assign(s, { prev: was.prev, propped: was.propped, level: was.level, rested: was.rested, run: was.run });
    }
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step: pull the beams back towards level, and hold them back the faster they go. */
  before(): void {
    const g = this.board.world.getGravity().length();
    for (const s of this.scales) {
      s.prev = s.beam.getAngle();
      for (const { body } of s.pans) {
        // Honey lets whatever it sticks to turn (honey.ts). A pan never does.
        if (body.isFixedRotation()) continue;
        body.setFixedRotation(true);
        body.setTransform(body.getPosition(), 0);
      }
      if (!s.beam.isAwake()) continue;
      const stiff = METRE * s.arm * SENSE * g;
      // What swings with it: the beam, the pans and all that they carry.
      const carried = PAN_MASS * 2 + METRE * (Math.abs(s.pans[0].load) + Math.abs(s.pans[1].load));
      const inertia = s.beam.getInertia() + s.arm * s.arm * carried;
      const drag = 2 * DAMPING * Math.sqrt(stiff * inertia);
      s.beam.applyTorque(-stiff * Math.sin(s.beam.getAngle()) - drag * s.beam.getAngularVelocity(), false);
    }
  }

  /** After a physics step. Pushes are per round of solving, so if the step was made in several, `round` is how long each of them was. */
  after(dt: number, round = dt): void {
    const g = this.board.world.getGravity();
    const size = g.length() || 1;
    for (const s of this.scales) {
      const parts = [s.beam, s.pans[0].body, s.pans[1].body];
      const awake = parts.some((b) => b.isAwake());
      if (awake) {
        const all = new Set<Body>(parts);
        for (const pan of s.pans) {
          // What the string has to hold up, against the way things fall here.
          const f = pan.joint.getReactionForce(1 / round);
          const reading = -(f.x * g.x + f.y * g.y) / size / (METRE * size);
          pan.recent.push(Math.max(-HARDEST, Math.min(HARDEST, reading)));
          pan.recent.shift();
          pan.load = pan.recent.reduce((sum, x) => sum + x, 0) / READINGS;
          pan.propped = this.leans(s, pan.body, all);
        }
        s.propped = this.leans(s, s.beam, all);
        this.rest(s, all, dt);
      } else if (s.idle.from.size) {
        // Whatever wakes them finds them as good as new, not half a step from being sent back to sleep.
        s.idle = { time: 0, from: new Map() };
      }
      // The engine would send a beam to sleep that still creeps towards where it belongs, most of a degree short of it.
      if (awake && Math.abs(s.beam.getAngularVelocity()) > CREEP) s.beam.setAwake(true);
      const turn = Math.abs(s.beam.getAngle() - s.prev) / DEG;
      const speed = s.beam.isAwake() ? Math.abs(s.beam.getAngularVelocity()) * s.arm : 0;
      s.rested = speed > REST_SPEED ? 0 : s.rested + dt;
      if (Math.floor((s.run + turn) / CREAK_EVERY) > Math.floor(s.run / CREAK_EVERY)) this.count.groans++;
      s.run += turn;
      const level = Math.abs(s.beam.getAngle()) <= LEVEL * DEG && speed <= STEADY && s.pans.every((p) => p.load >= LEAST && !p.propped) && !s.propped;
      const was = s.level >= DWELL;
      s.level = level ? s.level + dt : 0;
      if (s.level >= DWELL && !was) this.count.dings++;
    }
  }

  /**
   * Whether a part of the scales, through whatever lies on it or holds on to it, leans on something that can't move. Everything
   * loose that it found on the way is added to `all`.
   */
  private leans(s: Scale, part: Body, all: Set<Body>): boolean {
    const own = [s.beam, s.pans[0].body, s.pans[1].body];
    const seen = new Set<Body>(own);
    const next = [part];
    let fast = false;
    while (next.length && seen.size < MOST_SEEN) {
      const body = next.pop()!;
      const meet = (other: Body | null | undefined) => {
        if (!other || seen.has(other)) return;
        seen.add(other);
        if (!other.isDynamic()) fast = true;
        else if (other.isActive()) next.push(other);
      };
      for (let e = body.getContactList(); e; e = e.next ?? null) {
        const { contact } = e;
        if (contact.isTouching() && contact.isEnabled() && !contact.getFixtureA().isSensor() && !contact.getFixtureB().isSensor()) meet(e.other);
      }
      // Pins, knots, honey and mud hold as fast as a prop does. Its own hinges are no such thing.
      for (let j = body.getJointList(); j; j = j.next ?? null) if (!(own.includes(body) && j.other === s.post)) meet(j.other);
    }
    for (const b of seen) if (b.isDynamic()) all.add(b);
    return fast;
  }

  /**
   * A rope that is tied to a pan never quite stops trembling, and then neither does anything else on the scales. So they are also at
   * rest once nothing on them has got anywhere for a while, as a rope is (rope.ts).
   */
  private rest(s: Scale, all: Set<Body>, dt: number): void {
    let strayed = false;
    for (const b of all) {
      const from = s.idle.from.get(b);
      const { x, y } = b.getPosition();
      if (!from || Math.hypot(x - from[0], y - from[1]) > REST_DRIFT) strayed = true;
    }
    if (strayed) {
      s.idle.time = 0;
      s.idle.from = new Map([...all].map((b) => [b, [b.getPosition().x, b.getPosition().y]]));
    } else if ((s.idle.time += dt) >= REST_WAIT / paceIn(this.board.world)) {
      s.idle.time = 0;
      for (const b of all) b.setAwake(false);
    }
  }
}

function follow(body: Body, from: Body): void {
  body.setTransform(from.getPosition(), from.getAngle());
  body.setLinearVelocity(from.getLinearVelocity());
  body.setAngularVelocity(from.getAngularVelocity());
  body.setAwake(from.isAwake());
}

function boundsOf(body: Body): { x0: number; y0: number; x1: number; y1: number } | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const box = new AABB();
    f.getShape().computeAABB(box, body.getTransform(), 0);
    const { lowerBound: lo, upperBound: hi } = box;
    [x0, y0, x1, y1] = [Math.min(x0, lo.x), Math.min(y0, lo.y), Math.max(x1, hi.x), Math.max(y1, hi.y)];
  }
  return x0 < x1 ? { x0, y0, x1, y1 } : null;
}

/** What a screen reader is told about them. */
export function describeScales({ scales }: Scales): string {
  if (!scales.length) return '';
  const what = scales.length === 1 ? 'A pair of scales stands here' : `${scales.length} pairs of scales stand here`;
  return `${what}: a beam with a pan hanging from either end. The heavier pan sinks, and ink is weight. They hang level when both pans hold the same.`;
}

/** And once the board has come to rest: what they say now. */
export function readScales({ scales }: Scales): string {
  return scales
    .map((s, i) => {
      const which = scales.length > 1 ? `Scales ${i + 1}: ` : '';
      const [left, right] = s.pans.map((p) => Math.max(0, p.load));
      if (s.level >= DWELL) return `${which}The scales hang level.`;
      const off = Math.abs(left - right);
      const holds = `the left pan holds ${left.toFixed(1)} metres of line, the right pan ${right.toFixed(1)}`;
      if (s.propped || s.pans.some((p) => p.propped)) return `${which}Something props the scales up, so they weigh nothing: ${holds}.`;
      if (off < 0.05) return `${which}Both pans are empty.`;
      return `${which}The ${left > right ? 'left' : 'right'} pan is heavier by ${off.toFixed(1)}: ${holds}.`;
    })
    .join(' ');
}

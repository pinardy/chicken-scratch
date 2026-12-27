import { CircleShape, Joint, BoxShape, RevoluteJoint, Vec2 } from 'planck';
import type { Body, Contact, Fixture, TimeStep, World } from 'planck';
import { spanOf } from './elastic';
import type { DrawnShape } from './engine';
import { outline, type Fires } from './fire';
import type { Gears } from './gears';
import { DEG, dist, lerp, nearestOnPath, pathLength } from './geometry';
import { jointsOn } from './joints';
import { paceIn, weightIn } from './moon';
import { fallAt } from './planets';
import { bodiesOf } from './stroke';
import { turnOf } from './turns';
import type { InkChoice, PieceDef, Vec } from './types';

/**
 * Zip lines and gondolas. The engine calls `before` and `after` around every physics step; levels without either never create a Zip.
 *
 * The rules, so that a player can plan around them:
 *  - A gondola hangs from a wheel, and the wheel is held on its line: it can be pushed along it, but not lifted off. It runs on the
 *    wire of a zip line and on whatever is drawn, rope as well.
 *  - It rolls downhill, on slopes of two degrees and more. The steeper the line the faster, but never very fast.
 *  - At the end of a line it goes on to the next, if that is within REACH: to one that leads on, or else to one that leads back down.
 *    If there is none it comes off, and falls. Only at a post is there a stop, and in the bottom of a sharp V.
 *  - Off its line, the wheel takes hold of the first line that comes within REACH of it. So a line can also be drawn to where it hangs.
 *  - Only the wheel meets the line it runs on. The gondola and all that is in it pass that by, as they do any line it can go on to
 *    from there, and all posts and wires.
 *  - A line hangs along with whoever is on it: it sags, tips and falls under the weight.
 *  - Wires and posts are scenery: everything passes in front of them. But at either end of a wire there is a hook, and a line that is
 *    drawn past it stays on it, and turns around it. Held by two hooks, it is as firm as the wire.
 *  - Ice ink makes the wheel run faster, and honey holds it fast.
 *
 * There is no wheel in the physics, only a joint (Trolley) that keeps one spot over the gondola on the line, and slows it down along it.
 */

/** Its size, for the painter, and how far from the wheel a line may be for it to take hold (m). */
export const WHEEL_R = 0.2;
export const REACH = 0.35;
/** So far from a hook a line may pass and still be caught on it, and how big the hook is (m). */
export const HOOK_REACH = 0.25;
export const HOOK_R = 0.1;
/** Nothing shorter than this can be hung on a hook or run along (m). */
const LEAST = 0.3;
/** This far from a post it stops (m). */
const STOP = 0.12;
/** The way of a wheel is evened out over this much line on either side, so that corners don't jolt it (m). */
const EASE = 0.1;
/** Coming on to a line that is a little way off, it closes in at this speed (m/s). */
const CLOSE_IN = 1.5;

/** Rolling costs this share of the weight, as much as a slope of a degree and a bit... */
const ROLL = 0.02;
/** ...and by so much more for the square of its speed: it does 1.5 m/s down 5 degrees, 2.7 down 15 and 4 down 30. */
const AIR = 0.036;
const ON_ICE = 0.35;
/** What it takes to get a wheel through honey (N). */
const STUCK = 1e4;
/** Share of its swing that it loses each second, going hard and nearly at rest. */
const SWING = 0.7;
const IDLE_SWING = 3;
/** A line on a hook turns a little less freely than one on a pin, so that it doesn't swing for long. */
const HOOK_FRICTION = 0.08;
/** So far from a line that it came off (m), it can take hold of it again. */
const CLEAR = REACH + 0.1;

/** It hums once for every so many metres, and a stop harder than this (m/s) can be heard. */
const WHIRR_EVERY = 0.9;
const CLUNK = 0.8;

export const isZip = (def: PieceDef): boolean => def.cable !== undefined || isGondola(def);
export const isGondola = (def: PieceDef): boolean => def.hangs !== undefined && def.shape.kind === 'cup';

/** Where its wheel is, in its own frame. */
export const wheelOf = (def: PieceDef): Vec => [0, (def.shape.kind === 'cup' ? def.shape.h / 2 : 0) + (def.hangs ?? 0)];

/** The two ends of a wire: at the top of its post, and wherever it goes. */
export function wireOf(def: PieceDef): [Vec, Vec] {
  const h = def.shape.kind === 'box' ? def.shape.h / 2 : 0;
  const a = (def.angle ?? 0) * DEG;
  return [[def.x - h * Math.sin(a), def.y + h * Math.cos(a)], def.cable!.to];
}

/** A post is in nobody's way. The hooks are only there for rope and honey to find: nothing bumps into them. */
export function shapePost(body: Body, def: PieceDef): void {
  if (def.shape.kind === 'box') body.createFixture({ shape: new BoxShape(def.shape.w / 2, def.shape.h / 2), isSensor: true });
  for (const end of wireOf(def)) body.createFixture({ shape: new CircleShape(body.getLocalPoint(new Vec2(...end)), HOOK_R), filterMaskBits: 0, userData: HOOK });
}
const HOOK = { hook: true };
export const isHook = (f: Fixture): boolean => f.getUserData() === HOOK;

/** Anything that a wheel can run along, as it is right now. */
export interface Track {
  points: Vec[];
  /** Which body each stretch of it belongs to. */
  owners: Body[];
  length: number;
  ink?: InkChoice;
  /** The post of a wire. */
  post?: Body;
  /** What was drawn. */
  shape?: DrawnShape;
  ring: boolean;
}

export interface Gondola {
  def: PieceDef;
  body: Body;
  wheel: Vec;
  ride: Ride | null;
  /** What it last came off, until it is clear of it. */
  left: Body | null;
  /** How far it has come along lines, either way (m). For the sound, and for the painter to turn the wheel by. */
  run: number;
}

interface Ride {
  joint: Trolley;
  /** The body it is on just now, by which its line is found again. */
  on: Body;
  /** How far along it is (m). */
  s: number;
  /** How far beside the line the wheel still is. */
  off: number;
  /** The way from the end of the last line to this one: a spot on `on`, before its start or after its end. */
  gap: { at: Vec; body: Body; end: boolean } | null;
  /** The end of this line at which it can't get off: 1 for the far one, -1 for the start. */
  stop: 1 | -1 | null;
  /** What it weighs on the line (N). */
  load: number;
  /** How fast it goes along the line, and how fast it went a moment ago (m/s). */
  speed: number;
  lately: number;
}

/** What Zip needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly fires: Fires | null;
  readonly gears: Gears | null;
}

/** What keeps a drawn line on a hook. */
class Hanger extends RevoluteJoint {}

export class Zip {
  readonly gondolas: Gondola[] = [];
  readonly wires: Array<{ def: PieceDef; body: Body; ends: [Vec, Vec] }> = [];
  /** How often each of these has happened, for the sounds: a bit of the way, a wheel that took hold, and a hard stop. */
  readonly count = { whirrs: 0, clips: 0, clunks: 0 };

  /** What each gondola passes in front of, until they are apart. */
  private readonly past = new Map<Body, Set<Body>>();

  constructor(private readonly board: Board) {
    const { world, pieces } = board;
    for (const { def, body } of pieces) if (def.cable) this.wires.push({ def, body, ends: wireOf(def) });
    for (const p of pieces) {
      if (!isGondola(p.def)) continue;
      const g: Gondola = { def: p.def, body: p.body, wheel: wheelOf(p.def), ride: null, left: null, run: 0 };
      this.gondolas.push(g);
      this.past.set(p.body, new Set());
      // Not quite on it, it closes in once it is off.
      const w = this.wheelAt(g);
      const near = this.nearest(this.wireTracks(), w, REACH, () => true);
      if (!near) continue;
      this.hold(g, near.track, near.s);
      g.ride!.off = sideOf(near.track, near.s, near.at, w);
    }
    world.on('pre-solve', (c: Contact) => {
      if (this.isPassing(c.getFixtureA().getBody(), c.getFixtureB().getBody())) c.setEnabled(false);
    });
    // Also when something else takes a line off the board, or apart.
    world.on('remove-joint', (j) => {
      for (const g of this.gondolas) if (g.ride?.joint === j) g.ride = null;
    });
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(old: Zip, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const h of old.hung) {
      const [post, line] = [twin(h.post), twin(h.line)];
      if (post && line && !this.hung.some((o) => o.line === line && dist(o.at, h.at) < 0.05)) this.hang(post, line, h.at);
    }
    for (const was of old.gondolas) {
      const g = this.gondolas.find((q) => q.body === twin(was.body));
      if (!g) continue;
      this.letGo(g);
      g.run = was.run;
      for (const b of old.past.get(was.body)!) if (twin(b)) this.past.get(g.body)!.add(twin(b)!);
      g.left = (was.left && twin(was.left)) ?? null;
      if (was.ride) this.takeHold(g);
    }
  }

  // --------------------------------------------------------------- drawing

  /** Something has been drawn: hang it on the hooks it passes, and gondolas on it. */
  addDrawn(shape: DrawnShape): void {
    const { world, gears } = this.board;
    const [track] = this.tracksOf(shape);
    if (!track) return;
    if (!shape.rope && !gears?.mountedOn(shape.body)) {
      for (const { hook, at } of this.caught(track.points)) {
        const { body } = shape;
        const { x, y } = body.getLocalPoint(new Vec2(...at));
        const mass = body.getMass();
        const inertia = body.getInertia() + mass * (x * x + y * y);
        this.hang(hook, body, at, HOOK_FRICTION * 10 * weightIn(world) * Math.sqrt(mass * inertia));
      }
    }
    for (const g of this.gondolas) {
      const on = g.ride && this.trackOf(g.ride);
      if (on) this.passAhead(g, on);
      else this.takeHold(g);
    }
  }

  private hang(post: Body, line: Body, at: Vec, torque = 0.1 * weightIn(this.board.world)): void {
    this.board.world.createJoint(new Hanger({ enableMotor: true, motorSpeed: 0, maxMotorTorque: torque, collideConnected: true }, post, line, new Vec2(...at)));
  }

  /** Lines on hooks: whose hook, and where. Looked up every time, as what is left of a burnt line gets joints of its own. */
  get hung(): Array<{ at: Vec; line: Body; post: Body }> {
    return this.wires.flatMap(({ body: post }) =>
      jointsOn(post).flatMap((joint) => {
        const line = joint.getBodyB();
        const { x, y } = joint.getAnchorA();
        return joint instanceof Hanger && line.isActive() ? [{ at: [x, y] as Vec, line, post }] : [];
      }),
    );
  }

  /** The hooks that this line passes, and where. Hooks in one place are one hook. */
  private caught(line: Vec[]): Array<{ hook: Body; from: Vec; at: Vec }> {
    const all: Array<{ hook: Body; from: Vec; at: Vec }> = [];
    if (pathLength(line) < LEAST) return all;
    for (const { body, ends } of this.wires) {
      for (const from of ends) {
        const at = nearestOnPath(from, line);
        if (dist(at, from) <= HOOK_REACH && !all.some((o) => dist(o.from, from) < 2 * HOOK_R)) all.push({ hook: body, from, at });
      }
    }
    return all;
  }

  /** What the line being drawn would stay on, and which wheels it would take, for the painter. */
  preview(line: Vec[], roping: boolean): { hooks: Vec[]; wheels: Vec[] } {
    if (pathLength(line) < LEAST) return { hooks: [], wheels: [] };
    // A rope has knots of its own.
    const hooks = roping ? [] : this.caught(line).map((h) => h.from);
    const wheels = this.gondolas.filter((g) => !g.ride && !outside(line, this.wheelAt(g)) && dist(nearestOnPath(this.wheelAt(g), line), this.wheelAt(g)) <= REACH).map((g) => this.wheelAt(g));
    return { hooks, wheels };
  }

  // ----------------------------------------------------------- simulation

  wheelAt(g: Gondola): Vec {
    const { x, y } = g.body.getWorldPoint(new Vec2(...g.wheel));
    return [x, y];
  }

  /** Does the one pass in front of the other just now? Then they don't touch. */
  isPassing(a: Body, b: Body): boolean {
    for (const { def, body } of this.gondolas) {
      const past = this.past.get(body)!;
      if (!past.size) continue;
      if (past.has(b) && (a === body || isAboard(def, body, a))) return true;
      if (past.has(a) && (b === body || isAboard(def, body, b))) return true;
    }
    return false;
  }

  /** Ahead of a physics step: where the wheel of each is, and which way it can go from there. */
  before(dt: number): void {
    for (const g of this.gondolas) {
      const { ride, body } = g;
      if (!body.isActive() || (ride && !ride.on.isActive())) {
        this.letGo(g);
        continue;
      }
      if (!body.isAwake() && !(ride?.on.isDynamic() && ride.on.isAwake())) {
        // Something may have been drawn to it, or its line be gone, while it was asleep.
        if (!ride || this.trackOf(ride)) continue;
      }
      if (ride) this.roll(g, ride, dt);
      else {
        const left = g.left && this.trackWith(g.left);
        if (!left || dist(nearestOnPath(this.wheelAt(g), left.points), this.wheelAt(g)) > CLEAR) g.left = null;
        this.takeHold(g);
      }
    }
  }

  /** After a physics step. */
  after(dt: number): void {
    for (const g of this.gondolas) {
      const past = this.past.get(g.body)!;
      if (past.size && !g.ride) {
        // It is clear of what it hung from once the two no longer overlap.
        const near = new Set<Body>();
        for (let e = g.body.getContactList(); e; e = e.next ?? null) if (e.other && e.contact.isTouching()) near.add(e.other);
        for (const b of past) if (!near.has(b)) past.delete(b);
      }
      if (!g.ride || !g.body.isAwake()) continue;
      const now = (g.ride.speed = g.ride.joint.speed());
      const from = Math.floor(g.run / WHIRR_EVERY);
      g.run += Math.abs(now) * dt;
      if (Math.floor(g.run / WHIRR_EVERY) > from) this.count.whirrs++;
      // It takes a step or two to come to a stop.
      if (g.ride.joint.room !== null && g.ride.lately > CLUNK && Math.abs(now) < CLUNK / 4) {
        this.count.clunks++;
        g.ride.lately = 0;
      } else g.ride.lately = Math.max(Math.abs(now), g.ride.lately * 0.8);
    }
  }

  private roll(g: Gondola, ride: Ride, dt: number): void {
    const line = this.trackOf(ride);
    if (!line) return this.letGo(g);
    const w = this.wheelAt(g);
    let track = line;
    let { s } = ride;
    if (ride.gap) {
      const { x, y } = ride.gap.body.getWorldPoint(new Vec2(...ride.gap.at));
      track = longer(line, [x, y], ride.gap.end, ride.gap.body);
    }
    s = along(track, w, s);
    if (ride.gap) {
      // Well on its way, so that is behind it.
      const lead = track.length - line.length;
      if (ride.gap.end ? s < line.length - EASE : s > lead + EASE) {
        if (!ride.gap.end) s -= lead;
        ride.gap = null;
        track = line;
      }
    }
    const over = beyond(track, w, s);
    const side = s < track.length / 2 ? -1 : 1;
    ride.joint.room = null;
    if (track.ring) {
      if (over > 0) s = side < 0 ? track.length : 0;
    } else {
      const stops = ride.stop === side || (track.post !== undefined && side < 0);
      if (over > 0.005 || (stops && (side < 0 ? s : track.length - s) < STOP + 0.1)) {
        const next = this.next(track, w, side, ride);
        if (next?.how === 'on' || (next?.how === 'back' && !stops)) {
          if (over <= 0.005) return this.settle(g, ride, track, s, dt);
          return this.goOn(g, ride, next, w);
        }
        // Between two lines that both go up from here, it can't go anywhere.
        if (next && !stops) ride.stop = side;
        else if (!stops) {
          g.left = ride.on;
          return this.letGo(g);
        }
        ride.joint.side = side;
        ride.joint.room = Math.max(0, (side < 0 ? s : track.length - s) - (track.post && side < 0 ? STOP : 0));
      }
    }
    this.settle(g, ride, track, s, dt);
  }

  /** Put the joint where the wheel is by now, and see how much holds it back. */
  private settle(g: Gondola, ride: Ride, track: Track, s: number, dt: number): void {
    const { at, dir, owner } = onTrack(track, s);
    ride.off -= Math.sign(ride.off) * Math.min(Math.abs(ride.off), CLOSE_IN * dt);
    if (owner !== ride.on) this.moveTo(g, ride, owner);
    ride.s = s;
    ride.joint.aim([at[0] - dir[1] * ride.off, at[1] + dir[0] * ride.off], dir);
    this.passAhead(g, track);

    ride.load += (ride.joint.load - ride.load) * 0.3;
    const v = ride.joint.speed();
    const ink = track.ink;
    ride.joint.grip = ink === 'honey' ? STUCK : ride.load * (ROLL + (AIR * v * v) / paceIn(this.board.world) ** 2) * (ink === 'ice' ? ON_ICE : 1);
    // The air takes the swing out of it, or it would go on for minutes.
    const turn = g.body.getAngularVelocity();
    if (g.body.isAwake() && turn) {
      const arm = g.body.getMass() * (g.wheel[1] - g.body.getLocalCenter().y) ** 2 + g.body.getInertia();
      const drag = (SWING + (IDLE_SWING - SWING) * Math.max(0, 1 - Math.abs(turn) / 0.8)) * paceIn(this.board.world);
      g.body.applyAngularImpulse(-turn * arm * drag * dt, false);
    }
  }

  /** It doesn't bump into the line it is on, nor into one that meets the end of that: it would be in its own way where that is steep. */
  private passAhead(g: Gondola, track: Track): void {
    const past = this.past.get(g.body)!;
    if (track.shape) for (const b of bodiesOf(track.shape)) past.add(b);
    if (track.ring) return;
    for (const end of [track.points[0], track.points[track.points.length - 1]]) {
      for (const t of this.tracks(end)) if (t.shape && t.shape !== track.shape && dist(nearestOnPath(end, t.points), end) <= REACH) for (const b of bodiesOf(t.shape)) past.add(b);
    }
  }

  /**
   * The line to go on with at the end of this one, the nearest first. `on` if it leads on from there, `back` if it goes back down, and `up` if it
   * goes back up, which is no way to go but keeps it from falling off.
   */
  private next(track: Track, w: Vec, side: 1 | -1, ride: Ride): (Near & { how: 'on' | 'back' | 'up' }) | null {
    const { dir } = onTrack(track, side < 0 ? 0 : track.length);
    const out: Vec = [dir[0] * side, dir[1] * side];
    const others = this.tracks(w).filter((t) => !t.owners.includes(ride.on));
    const way = ({ track: t, s, at, gap }: Near): 'on' | 'back' | 'up' | null => {
      if (s > 1e-6 && s < t.length - 1e-6) return 'on';
      const end = s > 0 ? -1 : 1;
      const { dir: along } = onTrack(t, s);
      const inwards: Vec = [along[0] * end, along[1] * end];
      const ahead = gap < 0.05 ? 1 : ((at[0] - w[0]) * out[0] + (at[1] - w[1]) * out[1]) / gap;
      if (inwards[0] * out[0] + inwards[1] * out[1] > -0.3) return ahead > 0.2 ? 'on' : null;
      const pull = fallAt(this.board.world, at[0], at[1]);
      return (pull.x * inwards[0] + pull.y * inwards[1]) * (turnOf(ride.joint.getBodyB()) || 1) > 0 ? 'back' : 'up';
    };
    for (const how of ['on', 'back', 'up'] as const) {
      const near = this.nearest(others, w, REACH, (n) => way(n) === how);
      if (near) return { ...near, how };
    }
    return null;
  }

  private goOn(g: Gondola, ride: Ride, { track, s, at, gap, how }: Near & { how: string }, w: Vec): void {
    const { load, speed } = ride;
    const end = s > 0;
    const owner = onTrack(track, s).owner;
    const between = gap > 1e-3 && (s < 1e-6 || s > track.length - 1e-6);
    this.letGo(g);
    this.hold(g, between ? longer(track, w, end, owner) : track, between ? (end ? track.length + gap : 0) : s);
    const { x, y } = owner.getLocalPoint(new Vec2(...w));
    // One that goes back starts with a bump against its end.
    Object.assign(g.ride!, { load, speed, stop: how === 'back' ? (end ? 1 : -1) : null, gap: between ? { at: [x, y], body: owner, end } : null, off: between ? 0 : sideOf(track, s, at, w) });
  }

  /** Off its line: is there one within reach? */
  private takeHold(g: Gondola): void {
    const w = this.wheelAt(g);
    const near = this.nearest(this.tracks(w), w, REACH, ({ track }) => !outside(track.points, w) && !(g.left && track.owners.includes(g.left)));
    if (!near) return;
    this.hold(g, near.track, near.s);
    g.ride!.off = sideOf(near.track, near.s, near.at, w);
    this.count.clips++;
  }

  private hold(g: Gondola, track: Track, s: number): void {
    const { at, dir, owner } = onTrack(track, s);
    const joint = new Trolley(owner, g.body, g.wheel);
    joint.aim(at, dir);
    this.board.world.createJoint(joint);
    g.ride = { joint, on: owner, s, off: 0, gap: null, stop: null, load: g.body.getMass() * 10 * weightIn(this.board.world), speed: 0, lately: 0 };
    g.left = null;
    this.passAhead(g, track);
    g.body.setAwake(true);
    owner.setAwake(true);
  }

  /** The next link of the same rope. It pulls on that as it did on the last one. */
  private moveTo(g: Gondola, ride: Ride, owner: Body): void {
    const joint = new Trolley(owner, g.body, g.wheel, ride.joint);
    const { joint: old } = ride;
    ride.joint = joint;
    ride.on = owner;
    this.board.world.destroyJoint(old);
    this.board.world.createJoint(joint);
  }

  private letGo(g: Gondola): void {
    if (!g.ride) return;
    const { joint, on } = g.ride;
    g.ride = null;
    this.board.world.destroyJoint(joint);
    g.body.setAwake(true);
    on.setAwake(true);
  }

  // ---------------------------------------------------------------- tracks

  private wireTracks(): Track[] {
    return this.wires.map(({ body, ends }) => ({ points: ends, owners: [body], length: dist(...ends), post: body, ring: false }));
  }

  private trackOf(ride: Ride): Track | null {
    return this.trackWith(ride.on);
  }

  private trackWith(body: Body): Track | null {
    const wire = this.wires.findIndex((w) => w.body === body);
    if (wire >= 0) return this.wireTracks()[wire];
    const shape = this.board.drawn.find((d) => !d.gone && bodiesOf(d).includes(body));
    return shape ? (this.tracksOf(shape).find((t) => t.owners.includes(body)) ?? null) : null;
  }

  /** All there is to run along, or only what comes anywhere near to this spot. */
  private tracks(near?: Vec): Track[] {
    const all = this.wireTracks();
    for (const d of this.board.drawn) if (!d.gone && !(near && isFar(d, near))) all.push(...this.tracksOf(d));
    return all;
  }

  /** A shape as lines to run along: one, unless it has burnt in two. */
  private tracksOf(shape: DrawnShape): Track[] {
    const lines: Array<{ points: Vec[]; owners: Body[] }> = [];
    if (shape.rope) {
      for (const rope of shape.ropes ?? [shape.rope]) {
        const points: Vec[] = [];
        rope.links.forEach(({ body }, i) => {
          const [a, b] = spanOf(rope, i);
          points.push(onBoard(body, a));
          if (i === rope.links.length - 1) points.push(onBoard(body, b));
        });
        lines.push({ points, owners: rope.links.map((l) => l.body) });
      }
    } else {
      const parts = this.board.fires?.fuseOf(shape)?.parts.map((p) => ({ body: p.body, points: outline(p.bits) })) ?? [shape];
      for (const { body, points } of parts) if (body.isActive() && points.length > 1) lines.push({ points: points.map((p) => onBoard(body, p)), owners: points.slice(1).map(() => body) });
    }
    return lines.flatMap(({ points, owners }) => {
      const length = pathLength(points);
      return length < LEAST ? [] : [{ points, owners, length, ink: shape.ink, shape, ring: length > 1 && dist(points[0], points[points.length - 1]) < 0.2 }];
    });
  }

  private nearest(tracks: Track[], w: Vec, reach: number, fits: (near: Near) => boolean): Near | null {
    let best: Near | null = null;
    for (const track of tracks) {
      const s = along(track, w);
      const at = spotAt(track, s);
      const near = { track, s, at, gap: dist(at, w) };
      if (near.gap <= (best?.gap ?? reach) && near.gap !== best?.gap && fits(near)) best = near;
    }
    return best;
  }

  // -------------------------------------------------------------- for show

  /** The line that a gondola hangs from, how far along it, and which way it will go: 1 towards its end, -1 back, 0 nowhere. */
  outlook(g: Gondola): { at: Vec; dir: Vec; way: number } | null {
    const track = g.ride && this.trackOf(g.ride);
    if (!track) return null;
    const { at, dir } = onTrack(track, Math.min(track.length, Math.max(0, g.ride!.s)));
    const pull = fallAt(this.board.world, at[0], at[1]);
    const turn = turnOf(g.body) || 1;
    const down = ((pull.x * dir[0] + pull.y * dir[1]) * turn) / (Math.hypot(pull.x, pull.y) || 1);
    return { at, dir, way: Math.abs(down) <= ROLL * 1.05 ? 0 : Math.sign(down) };
  }
}

interface Near {
  track: Track;
  s: number;
  at: Vec;
  gap: number;
}

// ------------------------------------------------------------------ helpers

/** Is the middle of this in the tub? */
function isAboard({ shape }: PieceDef, tub: Body, it: Body): boolean {
  if (shape.kind !== 'cup' || !it.isDynamic()) return false;
  const { x, y } = tub.getLocalPoint(it.getWorldCenter());
  return Math.abs(x) < shape.w / 2 && Math.abs(y) < shape.h / 2;
}

function onBoard(body: Body, [x, y]: Vec): Vec {
  const p = body.getWorldPoint(new Vec2(x, y));
  return [p.x, p.y];
}

const spans = new WeakMap<Vec[], number>();

/** Is all of a solid shape too far away to matter? */
function isFar(d: DrawnShape, w: Vec): boolean {
  if (d.links) return false;
  let far = spans.get(d.points);
  if (far === undefined) spans.set(d.points, (far = Math.max(...d.points.map((p) => Math.hypot(...p)))));
  const { x, y } = d.body.getPosition();
  return Math.hypot(x - w[0], y - w[1]) > far + REACH;
}

/** A line with a bit more of it, before its start or after its end. */
const longer = (t: Track, at: Vec, end: boolean, body: Body): Track => ({
  ...t,
  points: end ? [...t.points, at] : [at, ...t.points],
  owners: end ? [...t.owners, body] : [body, ...t.owners],
  length: t.length + dist(at, end ? t.points[t.points.length - 1] : t.points[0]),
  // That bit has no stop at its end.
  post: undefined,
  ring: false,
});

/** How far along a line the spot nearest to w is. With `from`, only close to there: a line can cross itself. */
function along({ points }: Track, w: Vec, from?: number): number {
  let best = Infinity;
  let found = from ?? 0;
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const len = dist(a, b);
    if (len > 1e-9 && (from === undefined || (s < from + REACH && s + len > from - REACH))) {
      let t = ((w[0] - a[0]) * (b[0] - a[0]) + (w[1] - a[1]) * (b[1] - a[1])) / (len * len);
      t = Math.min(1, Math.max(0, t));
      if (from !== undefined) t = Math.min((from + REACH - s) / len, Math.max((from - REACH - s) / len, t));
      const d = dist(lerp(a, b, t), w);
      if (d < best - 1e-9) [best, found] = [d, s + t * len];
    }
    s += len;
  }
  return found;
}

function stretchAt({ points }: Track, s: number): { i: number; t: number } {
  for (let i = 1; i < points.length; i++) {
    const len = dist(points[i - 1], points[i]);
    if (s <= len || i === points.length - 1) return { i: i - 1, t: len ? s / len : 0 };
    s -= len;
  }
  return { i: 0, t: 0 };
}

/** Past either end, a line goes straight on. */
function spotAt(track: Track, s: number): Vec {
  const { i, t } = stretchAt(track, s);
  return lerp(track.points[i], track.points[i + 1], t);
}

/** A spot on a line, which way the line goes there and whose it is. Corners are cut a little. */
function onTrack(track: Track, s: number): { at: Vec; dir: Vec; owner: Body } {
  const [a, b] = [spotAt(track, s - EASE), spotAt(track, s + EASE)];
  let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  let long = Math.hypot(dx, dy);
  const owner = track.owners[stretchAt(track, s).i];
  const at = spotAt(track, s);
  if (long < EASE / 2) {
    // A hairpin, which is no way to go by.
    const { i } = stretchAt(track, s);
    [dx, dy] = [track.points[i + 1][0] - track.points[i][0], track.points[i + 1][1] - track.points[i][1]];
    long = Math.hypot(dx, dy) || 1;
    return { at, dir: [dx / long, dy / long], owner };
  }
  return { at: lerp(at, lerp(a, b, 0.5), 0.5), dir: [dx / long, dy / long], owner };
}

/** How far past the nearer end w is, seen along the line. Less than 0 if it isn't. */
function beyond(track: Track, w: Vec, s: number): number {
  const n = track.points.length;
  const start = s < track.length / 2;
  const [end, before] = start ? [track.points[0], track.points[1]] : [track.points[n - 1], track.points[n - 2]];
  const long = dist(end, before) || 1;
  if (start ? s > 1e-6 : s < track.length - 1e-6) return -Math.min(s, track.length - s);
  return ((w[0] - end[0]) * (end[0] - before[0]) + (w[1] - end[1]) * (end[1] - before[1])) / long;
}

/** Is w past one of the ends of a line? */
function outside(points: Vec[], w: Vec): boolean {
  const n = points.length;
  const past = (end: Vec, before: Vec) => dist(nearestOnPath(w, points), end) < 1e-6 && (w[0] - end[0]) * (end[0] - before[0]) + (w[1] - end[1]) * (end[1] - before[1]) > 0.1 * dist(end, before);
  return n < 2 || past(points[0], points[1]) || past(points[n - 1], points[n - 2]);
}

/** How far to the left of a line w is. */
function sideOf(track: Track, s: number, at: Vec, w: Vec): number {
  const { dir } = onTrack(track, s);
  return (w[1] - at[1]) * dir[0] - (w[0] - at[0]) * dir[1];
}

// -------------------------------------------------------------------- joint

/** What the solver keeps on a body while it works. It isn't in planck's types. */
interface Moving {
  m_invMass: number;
  m_invI: number;
  m_sweep: { localCenter: Vec2 };
  c_position: { c: Vec2; a: number };
  c_velocity: { v: Vec2; w: number };
}
const moving = (b: Body) => b as unknown as Moving;
/** How far off the line it may be (m) before the solver has to do something about it, and how much of that it does at once. */
const SLOP = 0.005;
const MOST_AT_ONCE = 0.2;

/**
 * Keeps a spot on body B on a line that is fixed to body A, and slows it down along that. Of planck's own, the wheel joint does the first half,
 * and the prismatic joint does both but keeps B from turning.
 */
export class Trolley extends Joint {
  static readonly TYPE = 'trolley-joint';
  /** The most it can be slowed down with (N). */
  grip = 0;
  /** How far there is to go until the stop, if there is one near, and whether that is ahead (1) or behind (-1), as the line goes. */
  room: number | null = null;
  side: 1 | -1 = -1;

  private readonly localB: Vec2;
  private localA = new Vec2();
  /** Along the line, in the frame of A. */
  private localDir = new Vec2(1, 0);
  /** What it has done in the latest step (N s): across the line, along it, and at the stop. */
  private across = 0;
  private drag = 0;
  private halt = 0;
  private dt = 1 / 60;
  // Worked out at the start of each step.
  private n: Row = { x: 0, y: 1, a: 0, b: 0, m: 0 };
  private t: Row = { x: 1, y: 0, a: 0, b: 0, m: 0 };

  constructor(a: Body, b: Body, wheel: Vec, was?: Trolley) {
    super({ collideConnected: true }, a, b);
    (this as unknown as { m_type: string }).m_type = Trolley.TYPE;
    this.localB = new Vec2(...wheel);
    if (was) [this.grip, this.room, this.side, this.across, this.drag, this.halt, this.dt] = [was.grip, was.room, was.side, was.across, was.drag, was.halt, was.dt];
  }

  /** Where the line is, on the board, and which way it goes. */
  aim(at: Vec, dir: Vec): void {
    const a = this.getBodyA();
    this.localA = Vec2.clone(a.getLocalPoint(new Vec2(...at)));
    this.localDir = Vec2.clone(a.getLocalVector(new Vec2(...dir)));
  }

  /** What hangs on it (N). */
  get load(): number {
    return Math.abs(this.across) / this.dt;
  }

  /** How fast B goes along the line (m/s). */
  speed(): number {
    const at = this.getAnchorB();
    const [a, b] = [this.getBodyA().getLinearVelocityFromWorldPoint(at), this.getBodyB().getLinearVelocityFromWorldPoint(at)];
    const dir = this.getBodyA().getWorldVector(this.localDir);
    return (b.x - a.x) * dir.x + (b.y - a.y) * dir.y;
  }

  override _reset(): void {}

  override getAnchorA(): Vec2 {
    return this.getBodyA().getWorldPoint(this.localA);
  }

  override getAnchorB(): Vec2 {
    return this.getBodyB().getWorldPoint(this.localB);
  }

  override getReactionForce(perSecond: number): Vec2 {
    const { n, t } = this;
    const along = this.drag + this.halt;
    return new Vec2((n.x * this.across + t.x * along) * perSecond, (n.y * this.across + t.y * along) * perSecond);
  }

  override getReactionTorque(): number {
    return 0;
  }

  override initVelocityConstraints({ dt, dtRatio }: TimeStep): void {
    const [a, b] = [moving(this.getBodyA()), moving(this.getBodyB())];
    this.lay(a, b);
    this.across *= dtRatio;
    this.drag *= dtRatio;
    this.halt = this.room === null || this.halt * this.side > 0 ? 0 : this.halt * dtRatio;
    this.dt = dt;
    push(a, b, this.n, this.across);
    push(a, b, this.t, this.drag + this.halt);
  }

  override solveVelocityConstraints({ dt }: TimeStep): void {
    const [a, b] = [moving(this.getBodyA()), moving(this.getBodyB())];
    const { n, t } = this;
    const most = this.grip * dt;
    const drag = Math.min(most, Math.max(-most, this.drag - t.m * rate(a, b, t)));
    push(a, b, t, drag - this.drag);
    this.drag = drag;
    if (this.room !== null) {
      // It can only push it away from there.
      const halt = -this.side * Math.max(0, -this.side * this.halt - t.m * (this.room / dt - this.side * rate(a, b, t)));
      push(a, b, t, halt - this.halt);
      this.halt = halt;
    }
    const by = -n.m * rate(a, b, n);
    push(a, b, n, by);
    this.across += by;
  }

  override solvePositionConstraints(): boolean {
    const [a, b] = [moving(this.getBodyA()), moving(this.getBodyB())];
    const off = this.lay(a, b);
    const { n } = this;
    const by = -n.m * Math.min(MOST_AT_ONCE, Math.max(-MOST_AT_ONCE, off));
    a.c_position.c.x -= a.m_invMass * by * n.x;
    a.c_position.c.y -= a.m_invMass * by * n.y;
    a.c_position.a -= a.m_invI * by * n.a;
    b.c_position.c.x += b.m_invMass * by * n.x;
    b.c_position.c.y += b.m_invMass * by * n.y;
    b.c_position.a += b.m_invI * by * n.b;
    return Math.abs(off) <= SLOP;
  }

  /** Work out the arms for where the two are, and how far off the line it is. */
  private lay(a: Moving, b: Moving): number {
    const [ca, sa] = [Math.cos(a.c_position.a), Math.sin(a.c_position.a)];
    const [cb, sb] = [Math.cos(b.c_position.a), Math.sin(b.c_position.a)];
    const [ax, ay] = [this.localA.x - a.m_sweep.localCenter.x, this.localA.y - a.m_sweep.localCenter.y];
    const [bx, by] = [this.localB.x - b.m_sweep.localCenter.x, this.localB.y - b.m_sweep.localCenter.y];
    const [rbx, rby] = [cb * bx - sb * by, sb * bx + cb * by];
    const dx = b.c_position.c.x + rbx - a.c_position.c.x - (ca * ax - sa * ay);
    const dy = b.c_position.c.y + rby - a.c_position.c.y - (sa * ax + ca * ay);
    // As seen from A, all of this happens where the wheel is.
    const [rax, ray] = [ca * ax - sa * ay + dx, sa * ax + ca * ay + dy];
    const { x, y } = this.localDir;
    const [tx, ty] = [ca * x - sa * y, sa * x + ca * y];
    const row = (nx: number, ny: number): Row => {
      const [armA, armB] = [rax * ny - ray * nx, rbx * ny - rby * nx];
      const k = a.m_invMass + b.m_invMass + a.m_invI * armA * armA + b.m_invI * armB * armB;
      return { x: nx, y: ny, a: armA, b: armB, m: k > 0 ? 1 / k : 0 };
    };
    this.t = row(tx, ty);
    this.n = row(-ty, tx);
    return -dx * ty + dy * tx;
  }
}

/** One direction that it works in: that, the arms of both bodies, and the mass it feels. */
interface Row {
  x: number;
  y: number;
  a: number;
  b: number;
  m: number;
}

const rate = (a: Moving, b: Moving, r: Row): number => {
  const [p, q] = [a.c_velocity, b.c_velocity];
  return (q.v.x - p.v.x) * r.x + (q.v.y - p.v.y) * r.y + q.w * r.b - p.w * r.a;
};

function push(a: Moving, b: Moving, r: Row, by: number): void {
  a.c_velocity.v.x -= a.m_invMass * by * r.x;
  a.c_velocity.v.y -= a.m_invMass * by * r.y;
  a.c_velocity.w -= a.m_invI * by * r.a;
  b.c_velocity.v.x += b.m_invMass * by * r.x;
  b.c_velocity.v.y += b.m_invMass * by * r.y;
  b.c_velocity.w += b.m_invI * by * r.b;
}

/** Is this joint only the wheel of a gondola on its line? That holds neither of them in its place. */
export const isTrolley = (j: Joint): boolean => j.getType() === Trolley.TYPE;

/** What a screen reader is told about them. */
export function describeZip({ gondolas, wires }: Zip): string {
  const parts: string[] = [];
  if (wires.length) parts.push(`${wires.length === 1 ? 'A wire runs' : `${wires.length} wires run`} across the board, with a hook at either end that a line can hang on.`);
  if (gondolas.length) parts.push(`${gondolas.length === 1 ? 'A gondola hangs from a wheel, which runs' : `${gondolas.length} gondolas hang from wheels, which run`} downhill along ${wires.length ? 'a wire or ' : ''}a drawn line, and on to the next one if that is close.`);
  return parts.join(' ');
}

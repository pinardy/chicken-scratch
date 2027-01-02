import type { Body, Vec2 } from 'planck';
import type { DrawnShape, Game, Pin } from './engine';
import { dist, pathLength } from './geometry';
import { isMill } from './mills';
import type { Part } from './parts';
import { bodiesOf } from './stroke';
import type { Vec } from './types';

/**
 * Motor ink. The engine makes a Motors only on levels that offer it (or have a line of it from the start), and calls `before` ahead of
 * every physics step and `after` behind it.
 *
 * The rules, so that a player can plan around them:
 *  - What is drawn with it turns about its own middle, half a turn a second, from the moment things move and for as long as they do.
 *    Only a dot doesn't: it is too small for a motor.
 *  - It turns the way it was drawn. A loop goes round as the pen did. Anything else rolls the way the pen went: drawn from left to
 *    right it turns clockwise, like a wheel that is off to the right, and from right to left the other way. Drawn straight down it goes
 *    clockwise, and straight up the other way.
 *  - It falls and can be pushed about like any line. All that it gets is the turning, so it gets anywhere only by what it pushes off from: a loop
 *    drives off along the floor, a stick goes end over end and so up steps where a wheel gets stuck, and both hang in the air as badly as ever.
 *    On a pin it stays and bats about. In water a loop floats and paddles along, slowly, the same way as it would on the ground.
 *  - It is only so strong: at its tip it lifts as much as two hens weigh, whatever its size. What is too heavy holds it up, and it goes on once that is out of
 *    the way. It is as strong on the moon, where that lifts eight.
 *  - It never turns faster than that either. Downhill a loop holds itself back.
 *  - It has tyres: a better grip than plain ink, so that it gets up a slope of some thirty degrees.
 *  - Cut in two, each half is a motor, and turns the same way. What is held by a whistle stands still, and goes on after.
 *  - On a hub (gears.ts) it is a wheel that drives itself, and whatever meshes with it.
 *  - The board is settled once nothing but motors still turns (`idle`), and everything stays where it is. A wheel that pushes against a wall is no reason to wait.
 */

/** How fast it turns (rad/s). A loop a metre across does 1.6 m/s. */
export const PACE = Math.PI;
/** What it lifts at its tip (N): eight metres of line, or two hens. */
export const PUSH = 8 * 0.16 * 10;

/** A line whose ends come this close together, as a share of its length, and that goes this far round its middle is a loop. */
const GAP = 0.25;
const ROUND = (4 / 3) * Math.PI;
/** Steeper than this, sideways over up, and it is drawn up or down and not to one side. */
const UPRIGHT = 0.15;

/** As for mills: everything else is at rest once none of it has moved (m) or turned (rad) further than this for this long (s). */
const REST_DRIFT = 0.01;
const REST_TURN = 0.03;
const REST_TIME = 1;
/** A wheel that drives against a wall hops up it and slips, over and over. As long as it gets no further than this (m), it is at rest as well. */
const ROAM = 0.2;
/** Below this share of its speed, for this long (s), something holds it up. What is held up quivers, so its speed is an average over about this long (s). */
const STUCK_SPEED = 0.15;
const AVERAGE = 0.15;
const STUCK_TIME = 0.4;

/** Which way a line turns: 1 counter-clockwise, -1 clockwise, 0 for a dot. Goes by where it was drawn, or the line in its own frame, which is as it was drawn. */
export function wayOf(line: Vec[]): number {
  if (line.length < 2 || pathLength(line) < 0.1) return 0;
  const [a, b] = [line[0], line[line.length - 1]];
  if (dist(a, b) < GAP * pathLength(line)) {
    const swept = sweep(line, middleOf(line));
    if (Math.abs(swept) >= ROUND) return Math.sign(swept);
  }
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  if (Math.abs(dx) >= UPRIGHT * Math.abs(dy)) return dx >= 0 ? -1 : 1;
  return dy < 0 ? -1 : 1;
}

/** How to draw a line so that it turns as this one does, in words. */
export function drawnWay(line: Vec[]): string {
  const [a, b] = [line[0], line[line.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  if (dist(a, b) < GAP * pathLength(line)) return 'the way the arrow goes';
  return Math.abs(dx) >= UPRIGHT * Math.abs(dy) ? `from ${dx >= 0 ? 'left to right' : 'right to left'}` : dy < 0 ? 'from the top down' : 'from the bottom up';
}

/** Where a line balances, which is what it turns about. */
export function middleOf(line: Vec[]): Vec {
  let [x, y, all] = [0, 0, 0];
  for (let i = 1; i < line.length; i++) {
    const long = dist(line[i - 1], line[i]);
    x += ((line[i - 1][0] + line[i][0]) / 2) * long;
    y += ((line[i - 1][1] + line[i][1]) / 2) * long;
    all += long;
  }
  return all ? [x / all, y / all] : line[0];
}

/** How far a line goes round a spot (rad), counter-clockwise. */
function sweep(line: Vec[], [x, y]: Vec): number {
  let sum = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay, bx, by] = [line[i - 1][0] - x, line[i - 1][1] - y, line[i][0] - x, line[i][1] - y];
    sum += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
  }
  return sum;
}

type Insides = { m_p?: Vec2; m_vertices?: Vec2[] };

/** How far the line a body is made of gets from its middle, read off its shapes, so that it is right for what has been cut or burnt too. */
function reachOf(body: Body): number {
  const c = body.getLocalCenter();
  let far = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const s = f.getShape() as unknown as Insides;
    for (const p of s.m_vertices ?? (s.m_p ? [s.m_p] : [])) far = Math.max(far, Math.hypot(p.x - c.x, p.y - c.y));
  }
  return far;
}

/** One body of motor ink: a whole line, or what fire, scissors or a knife have left of one. */
export interface Motor {
  shape: DrawnShape;
  body: Body;
  /** 1 counter-clockwise, -1 clockwise. */
  way: number;
  /** How far it reaches from its middle (m), and how strong that makes it (Nm). */
  reach: number;
  torque: number;
  /** What it weighed when that was worked out, to tell when it has lost some of its line. */
  mass: number;
  /** How fast it has been turning lately, the way it means to (rad/s), and for how long something has been holding it up (s). */
  pace: number;
  held: number;
  /** How far it has turned, in half turns. */
  turned: number;
}

export class Motors implements Part {
  /** How often one of them came round by half a turn, and how often one got stuck, for the sounds. */
  readonly count = { motorPutts: 0, motorStalls: 0 };

  private readonly known = new WeakMap<Body, Motor>();
  /** Those that are on the board now. Filled anew at every step. */
  private readonly list: Motor[] = [];
  /** Where everything was when it last got anywhere, and how long ago that is. */
  private from = new Map<Body, { x: number; y: number; a: number }>();
  private rested = 0;
  private on = false;

  constructor(protected readonly game: Game) {}

  /** Every motor that is on the board now, for the step and for the painter. */
  motors(into: Motor[] = []): Motor[] {
    into.length = 0;
    for (const shape of this.game.drawn) {
      if (shape.ink !== 'motor' || shape.gone) continue;
      for (const body of bodiesOf(shape)) {
        const m = body.isActive() && this.motorOf(shape, body);
        if (m && m.way) into.push(m);
      }
    }
    return into;
  }

  private motorOf(shape: DrawnShape, body: Body): Motor {
    let m = this.known.get(body);
    // A reflection turns the other way, as it does in a mirror. A copy on another small board is no reflection.
    if (!m) this.known.set(body, (m = { shape, body, way: shape.twin && this.game.mirror ? -wayOf(shape.twin.points) : wayOf(shape.points), reach: 0, torque: 0, mass: 0, pace: 0, held: 0, turned: 0 }));
    if (m.mass !== body.getMass()) {
      m.mass = body.getMass();
      m.reach = reachOf(body);
      m.torque = PUSH * m.reach;
    }
    return m;
  }

  /** Whether anything is turning now. Then there is something to see, however still the rest is. */
  get turning(): boolean {
    return this.on && this.list.some(({ body, pace }) => body.isActive() && pace > STUCK_SPEED * PACE);
  }

  isStuck(m: Motor): boolean {
    return m.held >= STUCK_TIME;
  }

  /** True while nothing has got anywhere for a while, but for motors, and mills, that turn where they are. What touches one never falls asleep. */
  get idle(): boolean {
    return this.list.length > 0 && this.rested >= REST_TIME;
  }

  before(dt: number, running: boolean): void {
    this.on = running;
    for (const { body, way, torque } of this.motors(this.list)) {
      if (body.isSleepingAllowed() === running) body.setSleepingAllowed(!running);
      // Held by a whistle, or by ice.
      if (!running || !body.isDynamic()) continue;
      const lacks = way * PACE - body.getAngularVelocity();
      const inertia = body.getInertia() - body.getMass() * body.getLocalCenter().lengthSquared();
      body.applyTorque(Math.max(-torque, Math.min(torque, (lacks * inertia) / dt)), true);
    }
  }

  after(dt: number, running: boolean): void {
    if (!running || !this.list.length) return;
    for (const m of this.list) {
      const spin = m.body.getAngularVelocity() * m.way;
      const was = this.isStuck(m);
      m.pace += (spin - m.pace) * Math.min(1, dt / AVERAGE);
      m.held = m.pace < STUCK_SPEED * PACE && m.body.isDynamic() ? m.held + dt : 0;
      if (this.isStuck(m) && !was) this.count.motorStalls++;
      const half = Math.floor(m.turned);
      m.turned += Math.max(0, spin * dt) / Math.PI;
      if (Math.floor(m.turned) !== half) this.count.motorPutts++;
    }
    this.watch(dt);
  }

  private watch(dt: number): void {
    const { game, list, from } = this;
    const motors = new Map(list.map((m) => [m.body, m]));
    const pinned = new Set(game.pins.map((p: Pin) => p.joint.getBodyB()));
    const geared = this.geared();
    let strayed = false;
    const look = (b: Body) => {
      if (strayed || !b.isDynamic() || !b.isActive() || !b.isAwake() || geared.has(b) || (motors.has(b) && pinned.has(b))) return;
      const was = from.get(b);
      const { x, y } = b.getPosition();
      strayed = !was || Math.hypot(x - was.x, y - was.y) > (motors.has(b) ? ROAM : REST_DRIFT) || (!motors.has(b) && Math.abs(b.getAngle() - was.a) > REST_TURN);
    };
    const all = [...game.pieces.filter((p) => !isMill(p.def)), ...game.drawn.flatMap((d) => (d.gone ? [] : bodiesOf(d).map((body) => ({ body })))), ...(game.silos?.grains ?? [])];
    for (const { body } of all) look(body);
    this.rested = strayed ? 0 : this.rested + dt;
    if (strayed) this.from = new Map(all.map(({ body }) => [body, { x: body.getPosition().x, y: body.getPosition().y, a: body.getAngle() }]));
  }

  /** What turns on a hub because of a motor: that of the hub, or one of these on the same wheel or on one that meshes with it. */
  private geared(): Set<Body> {
    const out = new Set<Body>();
    const { gears } = this.game;
    if (!gears) return out;
    for (const { body } of this.list) {
      const m = gears.mountedOn(body);
      const seen = new Set(m ? [m] : []);
      for (const x of seen) {
        out.add(x.body);
        for (const y of x.meshed) seen.add(y.with);
      }
    }
    for (const h of gears.hubs) if (h.on && gears.isKeptGoing(h.on.body)) out.add(h.on.body);
    return out;
  }

  /** Scissors, a knife or fire have cut this off that. It goes on turning the same way. */
  parted(from: Body, bit: Body): void {
    const shape = this.game.drawn.find((d) => d.ink === 'motor' && bodiesOf(d).includes(from));
    if (shape) this.known.set(bit, { ...this.motorOf(shape, from), body: bit, mass: 0, pace: 0, held: 0, turned: 0 });
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Motors;
    Object.assign(this.count, old.count);
    for (const m of old.motors()) {
      const body = twin(m.body);
      const shape = body && this.game.drawn.find((d) => bodiesOf(d).includes(body));
      if (body && shape) this.known.set(body, { ...m, shape, body, mass: 0 });
    }
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return false;
  }

  /** What is held up shows which way it would go. */
  get notch(): string | number {
    return this.list.reduce((n, m) => n + Number(this.isStuck(m)), 0);
  }
}

/** What a screen reader is told about it. */
export const describeMotors = (): string =>
  'Motor ink turns about its own middle once things move: clockwise if you draw it from left to right, counter-clockwise from right to left, and a loop the way you go round. A loop drives off like a wheel, and a stick goes end over end.';

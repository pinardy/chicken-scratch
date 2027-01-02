import { AABB, Distance, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import { dist, lerp, segmentHitsRect } from './geometry';
import { EARTH, weightIn } from './moon';
import { isMudGrip } from './mud';
import { pullAt } from './planets';
import { turnOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Buttons and the gates they open. The engine calls `before` and `after` around every physics step;
 * levels without a button or a gate never create a Gates.
 *
 * A button feels how hard things press on its top face, which for anything at rest is its weight and the
 * weight of whatever is stacked on it. A gate is moved by hand, not by forces: it slides at a steady speed,
 * carries what stands on it, and stops short of anything else that is in its way until that has gone.
 */

/** What a metre of drawn line weighs (N): its thickness times gravity. */
const METRE = 0.16 * EARTH;
export const DEFAULT_LOAD = 1;
/**
 * A button feels the average push over this many steps. That is the true weight even of a lumpy wheel, which
 * rolls by in a string of little hops. No one step counts for more than a few times the load, so a single
 * knock, however hard, is never enough.
 */
const READINGS = 24;
const HARDEST = 5;
/** Shares of the load at which it goes down and comes up again. In between it stays as it is. */
const DOWN_AT = 0.97;
const UP_AT = 0.85;
/** Only what presses down on the top face counts, not what leans on the sides. Cosine of the steepest angle. */
const ON_TOP = 0.7;
/** How long the cap takes to go down or come up, and the gauge to follow the weight (s). */
const CAP_TIME = 0.12;
const GAUGE_TIME = 0.1;

const GATE_SPEED = 2.2;
/** How sharply a gate starts and stops (m/s^2). Gentle enough for a bale to ride on one without slipping. */
const GATE_PULL = 4.5;
/** A gate stops this far from what is in its way (m), and needs this much room before it goes on. */
const CLEAR = 0.02;
const CLEAR_AGAIN = 0.06;
/** A gate that is moved all at once looks for what is in its way every so many metres. */
const CHECK = 0.1;
/** Something is in the way if the gate would push it more than about 15 degrees off to the side. */
const IN_THE_WAY = 0.25;
/** Going up at least this steeply, a gate lifts what is on top of it. */
const LIFTS = 0.5;

export interface Button {
  def: PieceDef;
  body: Body;
  load: number;
  gate: Gate | null;
  /** The sign it shares with what it opens. A belt gives its buttons theirs (belts.ts). */
  sign: number | null;
  /** Metres of line resting on it, knocks left out. */
  weight: number;
  down: boolean;
  /** For the painter: how far down the cap is, and how full the gauge, both 0..1. */
  sunk: number;
  gauge: number;
  /** Unit vector out of its top face. */
  readonly up: Vec;
  readonly recent: number[];
}

export interface Gate {
  def: PieceDef;
  body: Body;
  /** Its place among the level's gates. It decides which sign the gate and its buttons carry. */
  sign: number;
  from: Vec;
  to: Vec;
  /** How far it has to go, and the unit vector along the way. */
  length: number;
  dir: Vec;
  /** Metres from its own place, and how fast it is moving away from it. */
  out: number;
  speed: number;
  open: boolean;
  /** Something is in its way. */
  waiting: boolean;
  buttons: Button[];
  /** It can be opened by power as well (circuits.ts), and has none. */
  off?: boolean;
  /** A hub winds it up (gears.ts): how far it has come by that, in metres. */
  wound?: number;
  /** Its lever is over (levers.ts): then it is open when it would be shut, and the other way round. */
  flipped?: boolean;
}

/** All that is stuck together with a body, itself included. Null if some of that can't move. */
type Clump = (body: Body) => Body[] | null;
const ALONE: Clump = (body) => [body];

/** Buttons and gates are painted by render/gates.ts instead of the usual piece painters. */
export function isGatePiece(def: PieceDef): boolean {
  return Boolean(def.button || def.gate);
}

export class Gates {
  readonly buttons: Button[] = [];
  readonly gates: Gate[] = [];
  /** How often each of these has happened, for the sounds. */
  readonly count = { press: 0, release: 0, open: 0, close: 0, shut: 0 };
  private readonly foxes: Set<Body>;
  /** What stands still for a while, as firm as a wall (whistle.ts). */
  still: ReadonlySet<Body> | null = null;

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body; prev: { x: number; y: number } }>,
  ) {
    this.foxes = new Set(pieces.filter((p) => p.def.shape.kind === 'fox').map((p) => p.body));
    for (const { def, body } of pieces) {
      if (!def.gate) continue;
      const from: Vec = [def.x, def.y];
      const { to } = def.gate;
      const length = dist(from, to);
      const dir: Vec = length > 0 ? [(to[0] - from[0]) / length, (to[1] - from[1]) / length] : [0, 0];
      this.gates.push({ def, body, sign: this.gates.length, from, to, length, dir, out: 0, speed: 0, open: false, waiting: false, buttons: [], ...(def.wired && { off: true }) });
    }
    for (const { def, body } of pieces) {
      if (!def.button) continue;
      const gate = this.gates.find((g) => g.def.id === def.button!.opens) ?? null;
      const v = body.getWorldVector(new Vec2(0, 1));
      const b: Button = {
        def, body, load: def.button.load ?? DEFAULT_LOAD, gate, sign: gate?.sign ?? null, weight: 0, down: false, sunk: 0, gauge: 0, up: [v.x, v.y], recent: [],
      };
      this.buttons.push(b);
      gate?.buttons.push(b);
      // What starts out with enough on it starts out pressed, and its gate open, instead of opening it at once.
      let mass = 0;
      for (const other of this.stackOn(body, b.up)) mass += other.getMass();
      this.feel(b, (mass * EARTH) / METRE);
      b.sunk = b.down ? 1 : 0;
      b.gauge = Math.min(1, b.weight / b.load);
    }
    for (const g of this.gates) {
      if (!g.buttons.some((b) => b.down)) continue;
      g.open = true;
      g.out = g.length;
      g.body.setPosition(new Vec2(g.to[0], g.to[1]));
      const piece = pieces.find((p) => p.body === g.body)!;
      [piece.prev.x, piece.prev.y] = g.to;
    }
  }

  /** What a metre of line weighs here. On a board that is tipped, how hard it presses on something level: a button feels no difference. */
  private metreAt({ body }: Button): number {
    const { x, y } = body.getPosition();
    const planet = pullAt(this.world, x, y);
    return METRE * ((planet ? Math.hypot(planet.x, planet.y) : -this.world.getGravity().y) / EARTH);
  }

  /** True while a gate is on its way or a button has yet to make up its mind. */
  get busy(): boolean {
    return (
      this.gates.some((g) => g.speed !== 0 || (!g.waiting && g.out !== goalOf(g))) ||
      this.buttons.some((b) => b.recent.some((r) => r !== b.recent[0]) || b.sunk !== (b.down ? 1 : 0) || b.gauge !== fullness(b))
    );
  }

  /** Ahead of a physics step: set the gates moving. `tied` says what is tied to a gate, and so goes along. */
  before(dt: number, tied: (gate: Body, body: Body) => boolean = () => false, clump: Clump = ALONE): void {
    for (const g of this.gates) this.slide(g, dt, tied, clump);
  }

  /**
   * After a physics step: read the buttons and tell the gates. Pushes are per round of solving, so if the step
   * was made in several, `round` is how long each of them was. `stuck` is how hard what sticks to a button bears down (N).
   */
  after(dt: number, round = dt, stuck?: (button: Body, up: Vec) => number): void {
    for (const b of this.buttons) {
      const was = b.down;
      this.feel(b, stuck ? Math.max(0, this.press(b, round) + stuck(b.body, b.up) / this.metreAt(b)) : this.press(b, round));
      if (b.down !== was) this.count[b.down ? 'press' : 'release']++;
      b.sunk = towards(b.sunk, b.down ? 1 : 0, dt / CAP_TIME);
      const full = fullness(b);
      b.gauge = Math.abs(full - b.gauge) < 0.004 ? full : b.gauge + ((full - b.gauge) * dt) / GAUGE_TIME;
    }
    for (const g of this.gates) {
      const open = isOpened(g);
      if (open === g.open) continue;
      g.open = open;
      g.waiting = false;
      this.count[open ? 'open' : 'close']++;
    }
  }

  /** Before anything moves, a gate whose lever was flipped is at its other end at once. Not if somebody is on it or in its way, or something is tied to it: that one goes when it all starts. */
  jump(g: Gate, piece: { prev: { x: number; y: number } }): void {
    const open = isOpened(g);
    if (open === g.open || g.body.getJointList()) return;
    const way = open ? 1 : -1;
    const loose = (dir: Vec, room: number) => [...this.inTheWay(g.body, dir, room)].some((b) => b.isDynamic() || this.foxes.has(b));
    for (let far = Math.min(CHECK, g.length); ; far = Math.min(far + CHECK, g.length)) {
      if (loose([g.dir[0] * way, g.dir[1] * way], far)) return;
      if (far === g.length) break;
    }
    if (loose([0, 1], CLEAR_AGAIN) || loose([0, -1], CLEAR_AGAIN)) return;
    g.open = open;
    g.out = goalOf(g);
    [piece.prev.x, piece.prev.y] = this.placeOf(g);
    g.body.setPosition(new Vec2(piece.prev.x, piece.prev.y));
  }

  // -------------------------------------------------------------- buttons

  /** How hard its top face is being pressed at this moment, in metres of line. */
  private press(b: Button, dt: number): number {
    let sum = 0;
    // Things asleep on it aren't pushed about any more, but their contacts still hold the last push.
    for (let e = b.body.getContactList(); e; e = e.next ?? null) {
      if (!e.contact.isTouching()) continue;
      const m = e.contact.getWorldManifold(null);
      if (!m) continue;
      const side = e.contact.getFixtureA().getBody() === b.body ? 1 : -1;
      const along = side * (m.normal.x * b.up[0] + m.normal.y * b.up[1]);
      if (along < ON_TOP) continue;
      const { points, pointCount } = e.contact.getManifold();
      for (let i = 0; i < pointCount; i++) sum += points[i].normalImpulse * along;
    }
    return sum / dt / this.metreAt(b);
  }

  private feel(b: Button, reading: number): void {
    b.recent.push(Math.min(reading, HARDEST * b.load));
    // The first one stands in for all those before it.
    while (b.recent.length <= READINGS) b.recent.push(b.recent[0]);
    b.recent.shift();
    b.weight = b.recent.reduce((sum, x) => sum + x, 0) / READINGS;
    if (b.weight >= b.load * DOWN_AT) b.down = true;
    else if (b.weight < b.load * UP_AT && !b.def.button!.stays) b.down = false;
  }

  /** Everything resting on a body, one thing on top of another. Only used before anything has moved. */
  private stackOn(body: Body, up: Vec, found: Set<Body> = new Set()): Set<Body> {
    for (const other of this.inTheWay(body, up, CLEAR_AGAIN)) {
      if (!other.isDynamic() || found.has(other)) continue;
      found.add(other);
      this.stackOn(other, up, found);
    }
    return found;
  }

  // ---------------------------------------------------------------- gates

  private slide(g: Gate, dt: number, tied: (gate: Body, body: Body) => boolean, clump: Clump): void {
    const left = goalOf(g) - g.out;
    const pull = GATE_PULL * weightIn(this.world);
    // Fast enough to be steady, slow enough to stop in time.
    const wish = Math.sign(left) * Math.min(GATE_SPEED, Math.sqrt(2 * pull * Math.abs(left)));
    const speed = towards(g.speed, wish, pull * dt);
    let step = speed * dt;
    if (step * left > 0 && Math.abs(step) > Math.abs(left)) step = left;
    const way = Math.sign(step);
    const room = Math.abs(step) + (g.waiting ? CLEAR_AGAIN : CLEAR);
    const load = clump(g.body);
    const seen = new Set(load);
    g.waiting =
      step !== 0 && (!load || load.some((b) => this.blocked(b, [g.dir[0] * way, g.dir[1] * way], room, (o) => tied(g.body, o), clump, seen)));
    if (g.waiting) step = 0;
    const arrived = step === left && step !== 0;
    g.out = arrived ? goalOf(g) : g.out + step;
    // Rolling back from halfway has a moment of standing still in it, and that is not an arrival.
    g.speed = arrived || step === 0 ? 0 : speed;
    if (arrived && !goalOf(g)) this.count.shut++;
    // Set by where it should end up, so that it can't creep off its track over time.
    const p = g.body.getPosition();
    const [x, y] = this.placeOf(g);
    const still = Math.abs(x - p.x) + Math.abs(y - p.y) < 1e-9;
    g.body.setLinearVelocity(still ? new Vec2(0, 0) : new Vec2((x - p.x) / dt, (y - p.y) / dt));
  }

  /** Where a gate belongs right now. */
  private placeOf(g: Gate): Vec {
    return g.length > 0 ? lerp(g.from, g.to, g.out / g.length) : g.from;
  }

  /** Whether a gate has to wait. It may lift things, but only if there is room for them above. Where things fall up, that is pushing them down. */
  blocked(body: Body, dir: Vec, room: number, tied: (b: Body) => boolean, clump: Clump, seen: Set<Body>): boolean {
    for (const other of this.inTheWay(body, dir, room)) {
      if (seen.has(other)) continue;
      seen.add(other);
      // The gate itself slides past everything that is nailed down, unless it's a fox. What it is carrying can't.
      if (!other.isDynamic()) {
        if (body.isDynamic() || this.foxes.has(other) || this.still?.has(other)) return true;
        continue;
      }
      // What is tied to the gate goes along whichever way it goes, unless it would be squeezed against something.
      const load = clump(other);
      if (!load || (!tied(other) && (dir[1] * turnOf(other) < LIFTS || isHeld(other)))) return true;
      for (const b of load) seen.add(b);
      if (load.some((b) => this.blocked(b, dir, room, tied, clump, seen))) return true;
    }
    return false;
  }

  /** What a body would run into if it went `room` metres along `dir`. */
  private inTheWay(body: Body, dir: Vec, room: number): Set<Body> {
    const found = new Set<Body>();
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const mine = f;
      const box = new AABB();
      mine.getShape().computeAABB(box, body.getTransform(), 0);
      box.lowerBound.x += Math.min(0, dir[0] * room) - CLEAR;
      box.lowerBound.y += Math.min(0, dir[1] * room) - CLEAR;
      box.upperBound.x += Math.max(0, dir[0] * room) + CLEAR;
      box.upperBound.y += Math.max(0, dir[1] * room) + CLEAR;
      this.world.queryAABB(box, (other) => {
        const b = other.getBody();
        if (b === body || other.isSensor() || !b.isActive() || found.has(b)) return true;
        // Things that a level sets down on one another touch exactly, so there is no telling which way until one backs off.
        const now = gapBetween(mine, other, [0, 0]) ?? gapBetween(mine, other, [-dir[0] * CLEAR, -dir[1] * CLEAR]);
        if (!now || now.away[0] * dir[0] + now.away[1] * dir[1] < IN_THE_WAY) return true;
        const then = gapBetween(mine, other, [dir[0] * room, dir[1] * room]);
        if (!then || then.gap <= 0) found.add(b);
        return true;
      });
    }
    return found;
  }
}

/** What a screen reader is told about them. */
export function describeGates({ gates }: Gates): string {
  const wired = gates.filter((g) => g.buttons.length);
  if (wired.length === 0) return '';
  const loads = wired.flatMap((g) => g.buttons.map((b) => b.load));
  const [least, most] = [Math.min(...loads), Math.max(...loads)];
  const what = wired.length === 1 && loads.length === 1 ? 'A button opens a gate' : 'Buttons open gates with the same sign';
  return `${what}. Pressing one takes the weight of ${least === most ? least : `${least} to ${most}`} metres of line.`;
}

/** How far out it should be. */
const goalOf = (g: Gate): number => (g.open ? g.length : (g.wound ?? 0));

/** Held open by power, whatever its buttons say. */
const isPowered = (g: Gate): boolean => Boolean(g.def.wired) && !g.off;

/** Whether it should be open, going by its buttons, its power and its lever. */
const isOpened = (g: Gate): boolean => (isPowered(g) || g.buttons.some((b) => b.down)) !== Boolean(g.flipped);

const fullness = (b: Button): number => (b.down ? 1 : Math.min(1, b.weight / b.load));

const towards = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** Pinned to the board, by its own pivot or by the player: there is no lifting it. */
export function isHeld(body: Body): boolean {
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) return true;
  return false;
}

/**
 * How far apart two fixtures are once the first has moved by `shift`, and the unit vector from it to the
 * other. Null if they are deep inside each other, when neither means anything.
 */
function gapBetween(a: Fixture, b: Fixture, shift: Vec): { gap: number; away: Vec } | null {
  const input = new Distance.Input();
  const output = new Distance.Output();
  const cache = new Distance.Cache();
  cache.count = 0;
  input.proxyA.set(a.getShape(), 0);
  input.proxyB.set(b.getShape(), 0);
  input.transformA.set(a.getBody().getTransform());
  input.transformA.p.x += shift[0];
  input.transformA.p.y += shift[1];
  input.transformB.set(b.getBody().getTransform());
  // Measured between the hearts of the shapes (for a ball, its middle), so that it works for things that touch.
  input.useRadii = false;
  Distance(output, cache, input);
  const { distance, pointA, pointB } = output;
  if (distance < 1e-6) return null;
  return {
    gap: distance - a.getShape().getRadius() - b.getShape().getRadius(),
    away: [(pointB.x - pointA.x) / distance, (pointB.y - pointA.y) / distance],
  };
}

/**
 * Cut a finished line short where it would run through a gate that has moved since it was drawn: things on
 * the board can be pushed aside by a new line, but a gate can't. `half` is half the thickness of the line.
 * Null if it can't even begin.
 */
export function cutAtGates(line: Vec[], gates: ReadonlyArray<Pick<Gate, 'def' | 'body'>>, half: number): Vec[] | null {
  const hits = (a: Vec, b: Vec) => gates.some((g) => crosses(g, a, b, half));
  if (hits(line[0], line[0])) return null;
  for (let i = 1; i < line.length; i++) {
    if (!hits(line[i - 1], line[i])) continue;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 6; k++) {
      const mid = (lo + hi) / 2;
      if (hits(line[i - 1], lerp(line[i - 1], line[i], mid))) hi = mid;
      else lo = mid;
    }
    return [...line.slice(0, i), ...(lo > 0 ? [lerp(line[i - 1], line[i], lo)] : [])];
  }
  return line;
}

function crosses({ def, body }: Pick<Gate, 'def' | 'body'>, a: Vec, b: Vec, half: number): boolean {
  if (def.shape.kind !== 'box') return false;
  const { w, h } = def.shape;
  const [p, q] = [a, b].map(([x, y]) => body.getLocalPoint(new Vec2(x, y)));
  return segmentHitsRect([p.x, p.y], [q.x, q.y], { x: -w / 2 - half, y: -h / 2 - half, w: w + 2 * half, h: h + 2 * half });
}

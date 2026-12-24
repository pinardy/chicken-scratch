import { AABB, BoxShape, CircleShape, RevoluteJoint, Vec2, World } from 'planck';
import type { Body, Fixture, Joint } from 'planck';
import { BonusTracker } from './bonus';
import { buildPiece } from './buildPiece';
import { Crates } from './crates';
import { Eggs } from './eggs';
import { Gates, cutAtGates, isGatePiece } from './gates';
import { centroid, clampToBoard, dist, lerp, nearestOnPath, pathLength, segmentHitsRect, simplify, turnAngle } from './geometry';
import { InkPot } from './inkPot';
import { INK_CHOICES, springOf } from './inks';
import { Magnets } from './magnets';
import { Pond } from './pond';
import { MAX_ROPE, SUBSTEPS, Ropes, middleOf, type Rope } from './rope';
import {
  BOARD_H,
  BOARD_W,
  DRAWN,
  type Cond,
  type InkChoice,
  type LevelDef,
  type PieceDef,
  type Result,
  type Status,
  type Vec,
  type ZoneDef,
} from './types';
import { Yard, isYardPiece } from './yard';

/** Thickness of a drawn line, in metres. Mass of a drawn shape is proportional to its length. */
export const STROKE_W = 0.16;
export const DOT_R = 0.13;
const HALF = STROKE_W / 2;
/** The least ink any shape uses, and what a dot costs: the length of line that weighs the same, about 0.33 m. */
export const DOT_INK = (Math.PI * DOT_R ** 2) / STROKE_W;
const inkCost = (line: Vec[]) => Math.max(DOT_INK, pathLength(line));
/** Pointer samples closer than this to the previous one are ignored. */
const MIN_STEP = 0.1;
/** A rope begun on a gate has its first point right on the edge of it, give or take this much. */
const KNOT_SLACK = 0.02;
/** Hard cap on the ink in one shape, so a stroke can't grow without bound. */
const MAX_INK = 70;
/** Simplification tolerance for drawn lines (metres). About a pixel on a phone. */
const SIMPLIFY_EPS = 0.035;
/** Joints that bend less than this don't need a rounding circle; the two boxes already overlap. */
const SHARP_TURN = 22 * (Math.PI / 180);
/** At most this many physics steps per rendered frame, so a slow frame can't snowball. */
const MAX_STEPS_PER_FRAME = 4;
const STEP = 1 / 60;
/** A tap this close to the middle of a drawn line still counts as a tap on it (metres). */
export const PIN_REACH = 0.45;
/**
 * Drag in a pin, as a fraction of the shape's weight times its size. Scaled so that small and large
 * shapes swing alike: enough to bring a pendulum to rest, too little to hold one up at an angle.
 */
const PIN_FRICTION = 0.03;
const PIN_DAMPING = 0.2;
const DRAWN_DAMPING = 0.05;
/** A floating shape is let go once all of it is this far above the top of the board. */
const DRIFT_MARGIN = 1;
const DEG = Math.PI / 180;

export interface Pose {
  x: number;
  y: number;
  a: number;
}

export interface DrawnShape {
  body: Body;
  /** Polyline in the body's local frame. A single point means a dot. */
  points: Vec[];
  /** What it was drawn with. */
  ink: InkChoice;
  /** Pose before the latest physics step, for smooth rendering between steps. */
  prev: Pose;
  /**
   * Rope only: the bodies it is made of, end to end. `body` is one of them. Use `bodiesOf` wherever every
   * part of a shape matters.
   */
  links?: Body[];
  /** Rope only: its links in detail, and what its ends are tied to. */
  rope?: Rope;
  /** Floated off the top of the board. It still counts as a shape used, but takes no further part. */
  gone?: boolean;
}

/** Everything a drawn shape is made of. */
export const bodiesOf = (d: DrawnShape): Body[] => d.links ?? [d.body];

/** A pin the player has put through a drawn shape. The shape turns around it. */
export interface Pin {
  /** Where it is stuck in the board. */
  at: Vec;
  shape: DrawnShape;
  joint: Joint;
}

/** What a tap would act on: a spot on a drawn shape, or the pin already there. */
export interface PinAim {
  shape: DrawnShape;
  /** The spot in the shape's local frame, so it stays right if the shape moves before the finger lifts. */
  local: Vec;
  /** Rope only: the link that spot is on, whose frame `local` is in. */
  link?: Body;
  pin?: Pin;
}

/** `denied`: there is a shape there, but it can't be pinned. `missed`: nothing there to pin. */
export type PinResult = 'pinned' | 'unpinned' | 'denied' | 'missed';

export interface PieceInstance {
  def: PieceDef;
  body: Body;
  prev: Pose;
}

/**
 * One attempt at one level. Pure simulation: no DOM, no timers.
 * The UI feeds it pointer positions and frame deltas; tests feed it scripted strokes.
 *
 * The board stays frozen until the first shape is drawn, so the player always
 * gets to study the setup before anything moves. On levels with pins it stays frozen
 * until start() is called, so shapes can be pinned before they fall.
 */
export class Game {
  readonly level: LevelDef;
  readonly world: World;
  readonly pieces: PieceInstance[] = [];
  readonly drawn: DrawnShape[] = [];
  readonly pins: Pin[] = [];
  /** What the player can draw with here. More than one on levels with a choice. */
  readonly inks: readonly InkChoice[];
  readonly zones = new Map<string, ZoneDef>();

  status: Status = 'ready';
  /** Seconds of simulation since the first shape landed (or, with pins, since the player let go). */
  time = 0;
  /** How long the win conditions have currently been true. */
  held = 0;
  /** Stroke being drawn right now, in world coordinates. */
  stroke: Vec[] | null = null;
  /** The ink of that stroke. Picking another one meanwhile only counts from the next stroke on. */
  strokeInk: InkChoice;
  /** True while the pointer is somewhere the line can't follow. */
  strokeBlocked = false;

  /** 0..1: how far the current frame sits between the last two physics steps. */
  alpha = 1;
  /** Seconds the board has been completely still while an attempt is running. */
  settledFor = 0;
  /** Where the pointer is while the line is blocked, so the UI can show the gap. */
  blockedAt: Vec | null = null;

  /** Fans, trampolines and foxes, on levels that have them. */
  readonly yard: Yard | null;
  /** The water, on levels that have some. */
  readonly pond: Pond | null;
  /** Breakable pieces, on levels that have them. */
  readonly eggs: Eggs | null;
  /** Magnets, on levels that have them. */
  readonly magnets: Magnets | null;
  /** Things that can be smashed out of the way, on levels that have them. */
  readonly crates: Crates | null;
  /** Buttons and gates, on levels that have them. */
  readonly gates: Gates | null;
  /** Rope ink, on levels that offer it. */
  readonly ropes: Ropes | null;
  /** Watches the extra challenge, on levels that have one. */
  readonly bonus: BonusTracker | null;

  private readonly byId = new Map<string, Body>();
  /** Only on levels with an `inkLimit`. */
  protected readonly pot: InkPot | null;
  private picked: InkChoice;
  protected ink = 0;
  private acc = 0;

  constructor(level: LevelDef) {
    this.level = level;
    this.world = new World({ gravity: new Vec2(0, -10) });
    this.buildBounds();
    for (const def of level.pieces) this.addPiece(def);
    for (const z of level.zones ?? []) this.zones.set(z.id, z);
    this.pot = level.inkLimit === undefined ? null : new InkPot(level.inkLimit, DOT_INK, (path) => simplify(path, SIMPLIFY_EPS));
    this.inks = level.inks?.length ? level.inks : [level.ink ?? 'normal'];
    this.picked = this.strokeInk = this.inks[0];
    this.softenLandings();
    this.yard = level.pieces.some(isYardPiece) ? new Yard(this.world, this.pieces) : null;
    this.pond = level.water?.length ? new Pond(this.world, level.water, this.pieces) : null;
    this.eggs = level.pieces.some((p) => p.fragile !== undefined) ? new Eggs(this.world, this.pieces) : null;
    this.magnets = level.pieces.some((p) => p.magnet) ? new Magnets(this.world, this.pieces) : null;
    this.crates = level.pieces.some((p) => p.breaks !== undefined) ? new Crates(this.world, this.pieces) : null;
    this.gates = level.pieces.some(isGatePiece) ? new Gates(this.world, this.pieces) : null;
    const foxes = new Set(this.pieces.filter((p) => p.def.shape.kind === 'fox').map((p) => p.body));
    this.ropes = this.inks.includes('rope')
      ? new Ropes(this.world, (body, at) => !foxes.has(body) && !this.inNoDraw(at), (at) => this.pointClear(at))
      : null;
    this.bonus = level.bonus ? new BonusTracker(level.bonus) : null;
  }

  // ---------------------------------------------------------------- setup

  private buildBounds(): void {
    const mk = (id: string, hw: number, hh: number, cx: number, cy: number) => {
      const b = this.world.createBody({ type: 'static', position: new Vec2(cx, cy) });
      b.createFixture({ shape: new BoxShape(hw, hh), friction: 0.6 });
      this.byId.set(id, b);
    };
    mk('floor', BOARD_W, 1, BOARD_W / 2, -1);
    mk('leftWall', 1, 40, -1, 38);
    mk('rightWall', 1, 40, BOARD_W + 1, 38);
  }

  private addPiece(def: PieceDef): void {
    const { body, zone } = buildPiece(this.world, this.byId.get('floor')!, def);
    if (zone) this.zones.set(zone.id, zone);
    this.byId.set(def.id, body);
    this.pieces.push({ def, body, prev: poseOf(body) });
  }

  /** Bouncy shapes don't spring off everything they meet (see springOf), so contacts are sorted out as they begin. */
  private softenLandings(): void {
    if (!this.inks.includes('bouncy')) return;
    this.world.on('begin-contact', (contact) => {
      const a = contact.getFixtureA().getBody();
      const b = contact.getFixtureB().getBody();
      const da = this.drawn.find((d) => bodiesOf(d).includes(a));
      const db = this.drawn.find((d) => bodiesOf(d).includes(b));
      const spring = springOf(a, da?.ink, b, db?.ink);
      if (spring !== undefined) contact.setRestitution(spring);
    });
  }

  // ----------------------------------------------------------------- inks

  /** The ink the next stroke will be drawn with. Inks the level doesn't offer are ignored. */
  get inkPick(): InkChoice {
    return this.picked;
  }

  set inkPick(ink: InkChoice) {
    if (this.inks.includes(ink)) this.picked = ink;
  }

  // -------------------------------------------------------------- drawing

  /** Metres of ink still in the pot, counting the line in progress as used. Infinite without an `inkLimit`. */
  get inkLeft(): number {
    return this.pot?.left ?? Infinity;
  }

  /** True once there is too little ink left to draw anything more. Never true without an `inkLimit`. */
  get inkOut(): boolean {
    return this.pot?.dry ?? false;
  }

  /** Start a line at p. Returns false if p is inside something or in a no-draw area, or the ink has run out. */
  beginStroke(p: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost') return false;
    const q = clampToBoard(p, HALF);
    const roped = this.picked === 'rope' ? this.ropes : null;
    // A rope can be started right on top of what it is to be tied to.
    if (!(roped ? !this.inNoDraw(q) && roped.begin(q) : this.pointClear(q))) return false;
    if (this.pot && !this.pot.begin()) return false;
    this.stroke = [q];
    this.strokeInk = this.picked;
    this.ink = 0;
    this.strokeBlocked = false;
    return true;
  }

  /** Extend the current line towards p. Lines can't pass through objects or no-draw areas. */
  extendStroke(p: Vec): void {
    if (!this.stroke) return;
    const wanted = clampToBoard(p, HALF);
    if (this.roping?.waiting) {
      const start = this.roping.leave(wanted);
      if (!start) return;
      this.stroke = start;
    }
    const s = this.stroke;
    this.roping?.follow(s);
    const last = s[s.length - 1];
    if (dist(last, wanted) < MIN_STEP) return;
    // If the pot runs dry on the way there, the line goes exactly as far as the ink does.
    const paid = this.pot?.reach(s, wanted) ?? 1;
    const q = paid < 1 ? lerp(last, wanted, paid) : wanted;
    const d = dist(last, q);
    if (this.ink + d > (this.roping ? MAX_ROPE : MAX_INK)) {
      this.strokeBlocked = true;
      this.blockedAt = q;
      return;
    }
    if (this.segmentClear(last, q)) {
      if (d > 0) s.push(q);
      this.ink += d;
      this.pot?.charge(s);
      this.strokeBlocked = paid < 1;
      this.blockedAt = paid < 1 ? wanted : null;
      return;
    }
    // Blocked: creep as close to the obstacle as we safely can.
    this.strokeBlocked = true;
    this.blockedAt = q;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) / 2;
      if (this.segmentClear(last, lerp(last, q, mid))) lo = mid;
      else hi = mid;
    }
    if (lo * d >= MIN_STEP) {
      s.push(lerp(last, q, lo));
      this.ink += lo * d;
      this.pot?.charge(s);
    }
  }

  /** Give up on the line in progress. Its ink goes back in the pot. */
  cancelStroke(): void {
    this.roping?.cancel();
    this.stroke = null;
    this.pot?.refund();
    this.strokeBlocked = false;
    this.blockedAt = null;
  }

  /** Finish the line and turn it into a solid shape. The first shape starts the clock. */
  endStroke(): boolean {
    const { roping } = this;
    const drawn = roping?.waiting ? null : this.stroke; // A rope that never left the piece it was begun on is no rope at all.
    // A gate may have slid across the line while it was being drawn. A rope may touch one: it can be tied to it.
    const raw = drawn && this.gates ? cutAtGates(drawn, this.gates.gates, roping ? -KNOT_SLACK : HALF) : drawn;
    this.stroke = null;
    this.strokeBlocked = false;
    this.blockedAt = null;
    if (!raw || raw.length === 0 || this.status === 'won' || this.status === 'lost') {
      this.pot?.refund();
      return false;
    }
    if (raw !== drawn) this.pot?.recharge(raw);
    this.pot?.commit();

    const ink = this.strokeInk;
    const { damping, gravityScale, friction, restitution } = INK_CHOICES[ink];
    const pts = simplify(raw, SIMPLIFY_EPS);
    const isDot = pts.length < 2 || pathLength(pts) < MIN_STEP;
    if (roping && !isDot) {
      const rope = roping.make(pts, HALF, { friction, restitution });
      const links = rope.links.map((l) => l.body);
      const { body, at } = middleOf(rope);
      // Links overlap at the bends, so each is given a bit less of an outline to float by.
      for (const { body: link, a, b } of rope.links) this.pond?.addDrawn(link, [lerp(a, b, 0.3), lerp(a, b, 0.7)], HALF, ink);
      this.drawn.push({ body, points: pts.map(([x, y]) => [x - at[0], y - at[1]]), ink, prev: poseOf(body), links, rope });
      return this.landed(pts, ink);
    }
    // A rope begun on a piece has its first point right on the edge of it.
    const c: Vec = isDot ? pts[roping ? pts.length - 1 : 0] : centroid(pts);
    const body = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(c[0], c[1]),
      angularDamping: DRAWN_DAMPING,
      linearDamping: damping,
      gravityScale,
    });
    const mat = { friction, restitution };
    let local: Vec[];
    if (isDot) {
      local = [[0, 0]];
      body.createFixture({ shape: new CircleShape(DOT_R), density: 1, ...mat });
    } else {
      local = pts.map(([x, y]) => [x - c[0], y - c[1]] as Vec);
      const segments: Fixture[] = [];
      for (let i = 0; i < local.length; i++) {
        const a = local[i];
        // Round the ends and the sharp corners so lines slide over edges instead of snagging.
        // Gentle bends are skipped: every fixture costs collision work on every step.
        const isEnd = i === 0 || i === local.length - 1;
        if (isEnd || turnAngle(local[i - 1], a, local[i + 1]) > SHARP_TURN) {
          body.createFixture({ shape: new CircleShape(new Vec2(a[0], a[1]), HALF), density: 0, ...mat });
        }
        if (i === local.length - 1) break;
        const b = local[i + 1];
        const len = dist(a, b);
        if (len < 1e-4) continue;
        // Created weightless on purpose: giving each fixture density here would make the
        // engine recompute the whole body's mass after every one (quadratic in line length).
        segments.push(
          body.createFixture({
            shape: new BoxShape(
              len / 2,
              HALF,
              new Vec2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
              Math.atan2(b[1] - a[1], b[0] - a[0]),
            ),
            density: 0,
            ...mat,
          }),
        );
      }
      for (const f of segments) f.setDensity(1);
      body.resetMassData();
    }
    this.pond?.addDrawn(body, local, isDot ? DOT_R : HALF, ink);
    this.drawn.push({ body, points: local, ink, prev: poseOf(body) });
    return this.landed(pts, ink);
  }

  /** There is a new shape on the board. */
  private landed(line: Vec[], ink: InkChoice): true {
    this.bonus?.drew(line, inkCost(line), ink);
    this.settledFor = 0;
    if (this.status === 'ready' && !this.level.pins) this.status = 'running';
    return true;
  }

  /** Rope, if that is what the line in progress is. */
  private get roping(): Ropes | null {
    return this.stroke && this.strokeInk === 'rope' ? this.ropes : null;
  }

  /** Where the two ends of the rope being drawn would be tied on, for the painter. */
  get knots(): [Vec | null, Vec | null] {
    return this.roping?.preview(this.stroke!) ?? [null, null];
  }

  /** Convenience for tests and replays: draw a whole polyline in one go. Returns false if any part was blocked. */
  drawShape(points: Vec[]): boolean {
    if (!this.beginStroke(points[0])) return false;
    let clean = true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const n = Math.max(1, Math.ceil(dist(a, b) / 0.12));
      for (let k = 1; k <= n; k++) {
        this.extendStroke(lerp(a, b, k / n));
        if (this.strokeBlocked) clean = false;
      }
    }
    return this.endStroke() && clean;
  }

  private pointClear(p: Vec): boolean {
    if (this.inNoDraw(p)) return false;
    let clear = true;
    const probes: Vec[] = [p, [p[0] + HALF, p[1]], [p[0] - HALF, p[1]], [p[0], p[1] + HALF], [p[0], p[1] - HALF]];
    this.world.queryAABB(
      new AABB(new Vec2(p[0] - HALF, p[1] - HALF), new Vec2(p[0] + HALF, p[1] + HALF)),
      (f: Fixture) => {
        if (f.isSensor()) return true;
        for (const q of probes) {
          if (f.testPoint(new Vec2(q[0], q[1]))) {
            clear = false;
            return false;
          }
        }
        return true;
      },
    );
    return clear;
  }

  private segmentClear(a: Vec, b: Vec): boolean {
    for (const r of this.level.noDraw ?? []) if (segmentHitsRect(a, b, r)) return false;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return true;
    const ux = dx / len;
    const uy = dy / len;
    // Three parallel rays cover the full width of the line; they overshoot by half a width.
    for (const off of [0, HALF, -HALF]) {
      const ox = -uy * off;
      const oy = ux * off;
      const p1 = new Vec2(a[0] + ox, a[1] + oy);
      const p2 = new Vec2(b[0] + ox + ux * HALF, b[1] + oy + uy * HALF);
      let hit = false;
      this.world.rayCast(p1, p2, (f: Fixture) => {
        if (f.isSensor()) return -1;
        hit = true;
        return 0;
      });
      if (hit) return false;
    }
    return this.pointClear(b);
  }

  private inNoDraw(p: Vec): boolean {
    return (this.level.noDraw ?? []).some(
      (r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h,
    );
  }

  // ----------------------------------------------------------------- pins

  get pinsLeft(): number {
    return (this.level.pins ?? 0) - this.pins.length;
  }

  /** On levels with pins: let go of everything drawn so far and start the clock. */
  start(): boolean {
    if (!this.level.pins || this.status !== 'ready' || this.drawn.length === 0) return false;
    this.status = 'running';
    return true;
  }

  /** Find the drawn shape a tap at p is meant for, if there is one within reach. */
  aimPin(p: Vec, reach = PIN_REACH): PinAim | null {
    if (!this.level.pins || this.status === 'won' || this.status === 'lost') return null;
    let aim: PinAim | null = null;
    let nearest = reach;
    for (const shape of this.drawn) {
      if (shape.gone) continue;
      if (shape.rope) {
        for (const { body: link, a, b } of shape.rope.links) {
          const l = link.getLocalPoint(new Vec2(p[0], p[1]));
          const local = nearestOnPath([l.x, l.y], [a, b]);
          const d = dist([l.x, l.y], local);
          if (d >= nearest) continue;
          nearest = d;
          aim = { shape, link, local, pin: this.pinNear(shape, p, reach) };
        }
        continue;
      }
      const l = shape.body.getLocalPoint(new Vec2(p[0], p[1]));
      const tap: Vec = [l.x, l.y];
      const local = nearestOnPath(tap, shape.points);
      const d = dist(tap, local);
      if (d > nearest) continue;
      nearest = d;
      aim = { shape, local, pin: this.pinNear(shape, p, reach) };
    }
    return aim;
  }

  private pinNear(shape: DrawnShape, p: Vec, reach: number): Pin | undefined {
    return this.pins
      .filter((q) => q.shape === shape && dist(q.at, p) <= reach)
      .sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
  }

  /** Pin the shape at the aimed spot, or take out the pin that is already there. */
  togglePin({ shape, local, pin, link }: PinAim): PinResult {
    const body = link ?? shape.body;
    if (!this.drawn.includes(shape) || this.status === 'won' || this.status === 'lost') return 'missed';
    if (pin) {
      const i = this.pins.indexOf(pin);
      if (i < 0) return 'missed';
      this.pins.splice(i, 1);
      this.world.destroyJoint(pin.joint);
      if (!link && !this.pins.some((q) => q.shape === shape)) body.setAngularDamping(DRAWN_DAMPING);
    } else {
      const w = body.getWorldPoint(new Vec2(local[0], local[1]));
      const at: Vec = [w.x, w.y];
      // Chicken wire keeps pins out as well as lines, even once a shape has slid behind it.
      if (this.pinsLeft <= 0 || this.inNoDraw(at)) return 'denied';
      const mass = body.getMass();
      const arm = dist([body.getLocalCenter().x, body.getLocalCenter().y], local);
      const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * arm * arm;
      const joint = new RevoluteJoint(
        {
          enableMotor: true,
          motorSpeed: 0,
          maxMotorTorque: PIN_FRICTION * 10 * Math.sqrt(mass * inertia),
          // The other end of the joint is the floor, which the shape must still be able to land on.
          collideConnected: true,
        },
        this.byId.get('floor')!,
        body,
        w,
      );
      this.world.createJoint(joint);
      if (!link) body.setAngularDamping(PIN_DAMPING);
      this.pins.push({ at, shape, joint });
      this.bonus?.pinned();
    }
    body.setAwake(true);
    this.settledFor = 0;
    return pin ? 'unpinned' : 'pinned';
  }

  /** Tap at p: aim and toggle in one go. */
  tapPin(p: Vec, reach?: number): PinResult {
    const aim = this.aimPin(p, reach);
    return aim ? this.togglePin(aim) : 'missed';
  }

  // ----------------------------------------------------------- simulation

  /** Advance by real elapsed seconds, in fixed physics steps. */
  advance(dt: number): void {
    this.acc += Math.min(dt, 0.1);
    let steps = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (steps++ < MAX_STEPS_PER_FRAME) this.step();
    }
    this.alpha = this.acc / STEP;
  }

  /** Exactly one fixed physics step (1/60 s). */
  step(): void {
    if (this.status === 'ready') return;
    for (const p of this.pieces) if (!p.body.isStatic()) copyPose(p.body, p.prev);
    for (const d of this.drawn) copyPose(d.body, d.prev);
    this.gates?.before(STEP, (gate, body) => Boolean(this.ropes?.hangsFrom(body, gate)));
    this.yard?.before(STEP, this.status === 'running', !this.isMoving());
    this.pond?.before(STEP, !this.isMoving());
    this.magnets?.before(STEP);
    this.eggs?.before(STEP);
    this.crates?.before(STEP);
    this.ropes?.before(STEP);
    if (this.ropes) this.ropes.step(STEP);
    else this.world.step(STEP, 8, 3);
    if (this.stroke && this.stroke.length > 1) this.roping?.follow(this.stroke);
    this.yard?.after();
    this.gates?.after(STEP, this.ropes ? STEP / SUBSTEPS : STEP);
    // Crates break before eggs, so that a spill never lands on one that has gone, and not after: it may lie on one.
    if (!this.eggs?.spill) this.crates?.after();
    this.eggs?.after(STEP, this.status === 'running');
    this.releaseDrifters();
    if (this.status !== 'running') return;
    this.time += STEP;
    this.settledFor = this.isMoving() ? 0 : this.settledFor + STEP;
    this.bonus?.step(this);

    if (this.yard?.caught || this.eggs?.spill || this.level.lose?.some((c) => this.check(c))) {
      this.status = 'lost';
      return;
    }
    if (this.level.win.every((c) => this.check(c))) {
      this.held += STEP;
      if (this.held >= this.level.hold) this.status = 'won';
    } else {
      this.held = 0;
    }
  }

  /**
   * There is no ceiling, so a loose balloon would climb for ever and the board would never settle.
   * Once it is well out of sight it is switched off where it is: no contacts, no cost, no return.
   */
  private releaseDrifters(): void {
    for (const d of this.drawn) {
      if (d.gone || INK_CHOICES[d.ink].gravityScale > 0 || d.body.getPosition().y < BOARD_H) continue;
      let low = Infinity;
      for (let f = d.body.getFixtureList(); f; f = f.getNext()) low = Math.min(low, f.getAABB(0).lowerBound.y);
      if (low < BOARD_H + DRIFT_MARGIN) continue;
      d.gone = true;
      d.body.setActive(false);
      d.body.setAwake(false);
    }
  }

  /** True while anything on the board is still in motion. */
  isMoving(): boolean {
    // Static bodies (fixed pieces, stars) always report awake, so only dynamic ones count.
    // Nor do smashed crates: wind letting go of one wakes it, and off the board nothing sends it back to sleep.
    for (const p of this.pieces) if (p.body.isDynamic() && p.body.isAwake() && p.body.isActive()) return true;
    for (const d of this.drawn) if (bodiesOf(d).some((b) => b.isAwake())) return true;
    return this.gates?.busy ?? false;
  }

  /** Where to draw a body this frame: blended between its last two physics poses. */
  pose(item: { body: Body; prev: Pose }, out: Pose): Pose {
    const p = item.body.getPosition();
    const a = item.body.getAngle();
    const t = this.alpha;
    out.x = item.prev.x + (p.x - item.prev.x) * t;
    out.y = item.prev.y + (p.y - item.prev.y) * t;
    out.a = item.prev.a + (a - item.prev.a) * t;
    return out;
  }

  /** Why the attempt ended. A level's own `lost` line is about its own `lose` rules, so with both, the fox and the egg speak for themselves. */
  get lostMessage(): string {
    const { lost, lose } = this.level;
    const bird = this.yard?.caught;
    if (bird && (!lost || lose?.length)) return `The fox got the ${bird.skin === 'chick' ? 'chick' : 'hen'}.`;
    const broken = this.eggs?.spill?.egg.def;
    if (broken && (!lost || lose?.length)) return broken.skin === 'egg' ? 'The egg cracked.' : 'That was fragile, and it broke.';
    return lost ?? 'That attempt is over.';
  }

  /** Seconds still to go on the current hold. */
  get holdRemaining(): number {
    return Math.max(0, this.level.hold - this.held);
  }

  /** 0..1, how close the current hold is to counting as a win. */
  get holdProgress(): number {
    if (this.status === 'won') return 1;
    return this.level.hold > 0 ? Math.min(1, this.held / this.level.hold) : 0;
  }

  /** True once the level is won with its extra challenge met. */
  get bonusMet(): boolean {
    return this.status === 'won' && (this.bonus?.met ?? false);
  }

  /** Metres of ink spent so far, the line in progress included. */
  get inkSpent(): number {
    return (this.bonus?.ink ?? 0) + (this.stroke ? inkCost(simplify(this.stroke, SIMPLIFY_EPS)) : 0);
  }

  result(): Result {
    const underTime = this.time <= this.level.par.time;
    const underShapes = this.drawn.length <= this.level.par.shapes;
    return {
      time: this.time,
      shapes: this.drawn.length,
      underTime,
      underShapes,
      stars: (1 + (underTime ? 1 : 0) + (underShapes ? 1 : 0)) as 1 | 2 | 3,
      bonus: this.bonusMet,
    };
  }

  body(id: string): Body | undefined {
    return this.byId.get(id);
  }

  // ---------------------------------------------------------------- goals

  private targets(t: string): Body[] {
    if (t === DRAWN) return this.drawn.filter((d) => !d.gone).flatMap(bodiesOf);
    const b = this.byId.get(t);
    if (!b) throw new Error(`Level ${this.level.id}: unknown piece "${t}"`);
    // A smashed crate touches nothing and is nowhere, so nothing but `broken` is true of it.
    return this.crates?.isBroken(b) ? [] : [b];
  }

  check(c: Cond): boolean {
    switch (c.type) {
      case 'not':
        return !this.check(c.cond);
      case 'touch': {
        const others = new Set(this.targets(c.b));
        return this.targets(c.a).some((body) => {
          for (let e = body.getContactList(); e; e = e.next ?? null) {
            if (e.other && others.has(e.other) && e.contact.isTouching()) return true;
          }
          // A knot counts as touching, whichever way round the two were named.
          return Boolean(this.ropes) && [...others].some((o) => this.ropes!.tied(body, o) || this.ropes!.tied(o, body));
        });
      }
      case 'inZone': {
        const z = this.zones.get(c.zone);
        if (!z) throw new Error(`Level ${this.level.id}: unknown zone "${c.zone}"`);
        const frame = z.on ? this.byId.get(z.on) : undefined;
        return this.targets(c.a).some((body) => {
          const w = body.getWorldCenter();
          const p = frame ? frame.getLocalPoint(w) : w;
          return Math.abs(p.x - z.x) <= z.w / 2 && Math.abs(p.y - z.y) <= z.h / 2;
        });
      }
      case 'above':
        return this.targets(c.a).some((b) => b.getWorldCenter().y > c.y);
      case 'below':
        return this.targets(c.a).some((b) => b.getWorldCenter().y < c.y);
      case 'tilted': {
        const [body] = this.targets(c.a);
        if (!body) return false;
        const a = body.getAngle() / DEG;
        const norm = ((((a + 180) % 360) + 360) % 360) - 180;
        return Math.abs(norm) >= c.min;
      }
      case 'broken': {
        const body = this.byId.get(c.a);
        return Boolean(body && this.crates?.isBroken(body));
      }
    }
  }
}

// ------------------------------------------------------------------ helpers

function poseOf(body: Body): Pose {
  const p = body.getPosition();
  return { x: p.x, y: p.y, a: body.getAngle() };
}

function copyPose(body: Body, out: Pose): void {
  const p = body.getPosition();
  out.x = p.x;
  out.y = p.y;
  out.a = body.getAngle();
}

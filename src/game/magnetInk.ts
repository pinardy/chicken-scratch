import { Distance, DistanceInput, DistanceOutput, SimplexCache, Vec2 } from 'planck';
import type { Body, Contact, Fixture } from 'planck';
import type { DrawnShape, Game } from './engine';
import { fieldAt } from './magnets';
import { paceIn } from './moon';
import type { Part } from './parts';
import { DOT_INK, HALF, bodiesOf } from './stroke';
import type { PieceDef } from './types';

/**
 * Magnet ink. The engine makes a MagnetInk only on levels that offer it (or have a line of it from the start), and calls `before` ahead
 * of every physics step.
 *
 * The rules, so that a player can plan around them:
 *  - What is drawn with it pulls iron: weights, cannonballs, buckets and keys, which is what a magnet moves. Nothing else, not even
 *    another line of magnet ink, and a magnet of the level takes no notice of the ink either.
 *  - The pull is a magnet's (magnets.ts): it works on each kilo of iron, and fades in the same way, from all of it at the line to half of
 *    it halfway out and nothing at REACH. Nothing shields it.
 *  - It comes from the nearest point of the line, and is measured to the middle of the iron. So a long line pulls along all its length.
 *  - More ink pulls harder: PER_METRE for every metre of line, but never more than MOST. Gravity is 10, so a metre of line all but holds
 *    a cannonball up, two lift one from 2 m away, and three or more from 2.4 m. A dot hardly pulls at all. Half a line pulls half as hard.
 *  - The line is pulled to the iron just as hard as the iron to the line. Ink is light and iron is heavy, so a loose line flies to a
 *    weight and clamps on, while a key jumps up to a long line. Iron that can't move (nailed down, or held by a whistle) pulls the line
 *    all the same, and a line that can't move (pinned twice, held) is a magnet where it was put.
 *  - Iron in the field is slowed against the line, as it is by a magnet, so that it comes to rest on it instead of swinging for ever.
 *  - Where the two meet, the pull is only as strong as it takes to keep them together (`landing`). They never press on each other, so a
 *    clamped line doesn't tremble, and what is held against a load hangs a few millimetres off.
 *  - Iron doesn't spring off ink, and a line that is pulled hard against anything doesn't spring off that (`onPress`).
 *  - All the pulls on one thing together never throw it about harder than HARDEST, however much ink and iron is in one place.
 *  - What is pulled and hasn't got anywhere for a second and a half is at rest (`rest`), as with ropes, and a board at rest costs nothing.
 */

/** How far from the line the pull gets (m). */
export const REACH = 4;
/** What a metre of line pulls with at the line (m/s^2), and the most that any line does. */
export const PER_METRE = 10;
export const MOST = 30;

/** As for magnets: how much of its speed against the line iron loses each second in the field, and the friction that stops it for good. */
const DRAG = 1.6;
const STICK = 0.3;
const STOP_SPEED = 0.03;
/** What sleeps is woken when the pull on it has changed by this much (m/s^2) since it dropped off. */
const WAKES = 0.25;

/** Closer than this (m), the pull is looked at again so that it lands softly. Nothing gets that far in one step. */
const NEAR = 0.4;
/** The share of the gap that the pull may close in one step then. All of it, and the two would swing about each other. */
const CLOSES = 0.25;
/** And it leaves this much of a gap (m), or the two would touch and part and touch again, and never come to rest. */
const REST = 0.003;

/** A line that is pulled harder than this (m/s^2) lies dead against whatever it touches. */
const PRESSED = 15;

/**
 * Nothing is thrown about by ink harder than this (m/s^2), however much iron and ink there is in one place. With more, a line that
 * weighs next to nothing would be through what it lies on before the next step.
 */
const HARDEST = 100;
/** How many numbers a line and a piece of iron take up in the list of pairs. */
const PAIR = 9;
/** As for ropes: moving no further than this (m), and turning no further (rad), for this long (s) is lying still. */
const REST_DRIFT = 0.015;
const REST_TURN = 0.03;
const REST_TIME = 1.5;

/** Iron and ink that meet slower than this (m/s) don't clank, and the same two not again within so many seconds. */
const CLANK_MIN = 0.8;
const CLANK_GAP = 0.6;

/** What a magnet moves, fixed or loose. */
export const isIron = (def: PieceDef): boolean => Boolean(def.metal || def.key);

/** How hard a line of so many metres pulls at the line (m/s^2). */
export const pullOf = (metres: number): number => Math.min(MOST, PER_METRE * metres);

/** How far out that still beats a fall of `gravity` (m), or 0 if it never does. */
export function liftsTo(pull: number, gravity: number): number {
  if (pull * fieldAt(0.4, REACH) <= gravity) return 0;
  let lo = 0.4;
  let hi = REACH;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (pull * fieldAt(mid, REACH) > gravity) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** How much of every pull on something is left, if all of them together may move it no harder than HARDEST. */
const eased = (x: number, y: number, mass: number): number => {
  const net = Math.hypot(x, y);
  return net > HARDEST * mass ? (HARDEST * mass) / net : 1;
};

/** One body of magnet ink: a whole line, or what fire, scissors or a knife have left of one. */
export interface InkField {
  shape: DrawnShape;
  body: Body;
  /** Its line in its own frame, four numbers a stretch: from x, y to x, y. A dot is one stretch of no length. */
  segs: number[];
  /** Metres of ink, and what they pull with at the line. */
  length: number;
  pull: number;
  /** How far any of it is from the body's own middle. */
  far: number;
  /** What its outline was read off, to tell when it has changed. */
  head: Fixture | null;
  count: number;
  /** All the pulls on it in this step together (N), and how much of each is left once that is no more than HARDEST. */
  netX: number;
  netY: number;
  eased: number;
}

/** A piece of iron, and how far any of it is from its middle. */
interface Lump {
  far: number;
  head: Fixture | null;
}

interface Iron {
  body: Body;
  /** What it weighs, or would if it could move. */
  mass: number;
  far: number;
  /** All the pulls on it in this step together (N), and how much of each is left once that is no more than HARDEST. */
  netX: number;
  netY: number;
  eased: number;
}

/** The pull on something, summed up over a step, and what it was when the thing last moved. */
interface Felt {
  x: number;
  y: number;
  wasX: number;
  wasY: number;
}

type Insides = { m_type: string; m_p?: Vec2; m_vertices?: Vec2[] };

/** The line a drawn body is made of, read off its shapes: every stretch of it is a box. That way it is right for what has been cut, burnt or resized too. */
function outline(body: Body): { segs: number[]; length: number; far: number; count: number } {
  const segs: number[] = [];
  const dots: number[] = [];
  let count = 0;
  let length = 0;
  let far = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    count++;
    const s = f.getShape() as unknown as Insides;
    const v = s.m_vertices;
    if (v && v.length === 4) {
      // A box has its far end first and its near end last, however short it is (stroke.ts, and planck's own way of making one).
      const ax = (v[2].x + v[3].x) / 2;
      const ay = (v[2].y + v[3].y) / 2;
      const bx = (v[0].x + v[1].x) / 2;
      const by = (v[0].y + v[1].y) / 2;
      segs.push(ax, ay, bx, by);
      length += Math.hypot(bx - ax, by - ay);
      far = Math.max(far, Math.hypot(ax, ay), Math.hypot(bx, by));
    } else if (s.m_p) dots.push(s.m_p.x, s.m_p.y, s.m_p.x, s.m_p.y);
  }
  // The circles of a line only round off its corners. Alone, one is a dot.
  if (segs.length) return { segs, length, far, count };
  for (let i = 0; i < dots.length; i += 4) far = Math.max(far, Math.hypot(dots[i], dots[i + 1]));
  return { segs: dots.slice(0, 4), length: DOT_INK, far, count };
}

export class MagnetInk implements Part {
  /** How often iron and ink have clanked together, for the sound, and how hard they did last (0..1). */
  readonly count = { inkClanks: 0 };
  clankSize = 0;

  private readonly fieldOf = new WeakMap<Body, InkField>();
  private readonly felt = new WeakMap<Body, Felt>();
  private readonly weights = new WeakMap<Body, number>();
  /** What there was to pull and to be pulled at the last step, so that something going away is noticed on a board that sleeps. */
  private sig = -1;
  private time = 0;
  private readonly clanked = new WeakMap<Body, number>();
  /** The contacts that have lost their spring: for good (true), as iron on ink, or for as long as the line is pulled against something. */
  private readonly dead = new WeakMap<Contact, boolean>();
  /** Lists that are filled anew at every step. */
  private readonly lines: InkField[] = [];
  private readonly iron: Iron[] = [];
  private readonly scratch = new Vec2(0, 0);
  private readonly spot = new Vec2(0, 0);
  /** Every line with every piece of iron in its reach, PAIR numbers each: which two, the pull, the drag, where on the line, and the turn. */
  private readonly pairs: number[] = [];
  /** What lies in a field and hasn't got anywhere, and for how long. */
  private readonly idle = { time: 0, from: new Map<Body, [number, number, number]>() };
  private readonly lumps = new WeakMap<Body, Lump>();
  /** For measuring the gap between a piece of iron and a stretch of line. */
  private readonly probe = { input: new DistanceInput(), output: new DistanceOutput(), cache: new SimplexCache(), ends: [new Vec2(0, 0), new Vec2(0, 0)] };

  constructor(protected readonly game: Game) {
    game.world.on('begin-contact', (c) => this.onContact(c));
    game.world.on('pre-solve', (c) => this.onPress(c));
  }

  /** Every body of magnet ink that is on the board now, with its line. For the step, and for the painter. */
  fields(into: InkField[] = []): InkField[] {
    into.length = 0;
    for (const shape of this.game.drawn) {
      if (shape.ink !== 'magnet' || shape.gone) continue;
      for (const body of bodiesOf(shape)) {
        if (!body.isActive()) continue;
        let field = this.fieldOf.get(body);
        let count = 0;
        if (field) for (let f = body.getFixtureList(); f; f = f.getNext()) count++;
        if (!field || field.head !== body.getFixtureList() || field.count !== count) {
          const o = outline(body);
          field = { shape, body, ...o, pull: pullOf(o.length), head: body.getFixtureList(), netX: 0, netY: 0, eased: 1 };
          this.fieldOf.set(body, field);
        }
        into.push(field);
      }
    }
    return into;
  }

  /** Whether that body is magnet ink that is on the board. */
  isInk(body: Body): boolean {
    const field = this.fieldOf.get(body);
    return Boolean(field && !field.shape.gone);
  }

  before(dt: number, _running: boolean): void {
    this.time += dt;
    const { lines, iron } = this;
    this.fields(lines);
    iron.length = 0;
    let stirs = false;
    for (const { def, body } of this.game.pieces) {
      if (!isIron(def) || !body.isActive()) continue;
      let mass = body.getMass();
      if (mass > 0) this.weights.set(body, mass);
      else mass = this.weights.get(body) ?? this.weigh(body);
      iron.push({ body, mass, far: this.farOf(body), netX: 0, netY: 0, eased: 1 });
      if (!body.isStatic() && body.isAwake()) stirs = true;
    }
    for (const { body } of lines) if (!body.isStatic() && body.isAwake()) stirs = true;
    // A board that sleeps costs nothing, unless something has come or gone since it fell asleep.
    const sig = lines.length * 4096 + iron.length;
    if (!stirs && sig === this.sig) return;
    this.sig = sig;
    for (const { body } of lines) this.feltBy(body).x = this.feltBy(body).y = 0;
    for (const { body } of iron) this.feltBy(body).x = this.feltBy(body).y = 0;
    const at = this.scratch;
    const { pairs, spot } = this;
    pairs.length = 0;
    for (const line of lines) line.netX = line.netY = 0;
    for (let l = 0; l < lines.length; l++) {
      const line = lines[l];
      const lb = line.body;
      const { segs } = line;
      for (let k = 0; k < iron.length; k++) {
        const lump = iron[k];
        const { body: ib, mass, far } = lump;
        const c = ib.getWorldCenter();
        const local = lb.getLocalPoint(c);
        const lx = local.x;
        const ly = local.y;
        if (Math.hypot(lx, ly) >= line.far + REACH) continue;
        // The nearest point of the line, in the line's own frame.
        let best = Infinity;
        let qx = 0;
        let qy = 0;
        let stretch = 0;
        for (let i = 0; i < segs.length; i += 4) {
          const ax = segs[i];
          const ay = segs[i + 1];
          const ex = segs[i + 2] - ax;
          const ey = segs[i + 3] - ay;
          const len2 = ex * ex + ey * ey;
          const t = len2 > 0 ? Math.max(0, Math.min(1, ((lx - ax) * ex + (ly - ay) * ey) / len2)) : 0;
          const px = ax + ex * t;
          const py = ay + ey * t;
          const d2 = (lx - px) * (lx - px) + (ly - py) * (ly - py);
          if (d2 < best) [best, qx, qy, stretch] = [d2, px, py, i];
        }
        const d = Math.sqrt(best);
        const share = fieldAt(d, REACH);
        if (share === 0 || d < 1e-6) continue;
        at.set(qx, qy);
        const p = lb.getWorldPoint(at);
        const px = p.x;
        const py = p.y;
        const loose = ib.isDynamic();
        const free = lb.isDynamic();
        if (!loose && !free) continue;
        const nx = (px - c.x) / d;
        const ny = (py - c.y) / d;
        let f = mass * line.pull * share;
        // Slowed against each other, by what the lighter of the two can be slowed by.
        const vi = ib.getLinearVelocity();
        const vix = vi.x;
        const viy = vi.y;
        const vl = lb.getLinearVelocityFromWorldPoint(p);
        const rx = vix - vl.x;
        const ry = viy - vl.y;
        const drag = Math.sqrt(Math.min(1, share)) * DRAG + STICK / Math.max(Math.hypot(rx, ry), STOP_SPEED);
        const ml = lb.getMass();
        const both = loose && free ? (mass * ml) / (mass + ml) : loose ? mass : ml;
        if (d - far - HALF < NEAR) f = Math.min(f, this.landing(ib, line, stretch, loose ? mass : 0, nx, ny, px, py, (vl.x - vix) * nx + (vl.y - viy) * ny, dt));
        const spin = ib.getAngularVelocity() - lb.getAngularVelocity();
        const ii = ib.getInertia();
        const il = lb.getInertia();
        const turn = -spin * drag * (loose && free ? (ii * il) / (ii + il) : loose ? ii : il);
        pairs.push(l, k, nx * f, ny * f, -rx * drag * both, -ry * drag * both, px, py, turn);
        if (free) {
          line.netX -= nx * f;
          line.netY -= ny * f;
        }
        if (loose) {
          lump.netX += nx * f;
          lump.netY += ny * f;
        }
      }
    }
    // However much iron and ink there is in one place, nothing is thrown about harder than HARDEST: each pull on it gives way alike.
    for (const line of lines) line.eased = eased(line.netX, line.netY, line.body.getMass());
    for (const lump of iron) lump.eased = eased(lump.netX, lump.netY, lump.mass);
    for (let i = 0; i < pairs.length; i += PAIR) {
      const lb = lines[pairs[i]].body;
      const ib = iron[pairs[i + 1]].body;
      const ease = Math.min(lb.isDynamic() ? lines[pairs[i]].eased : 1, ib.isDynamic() ? iron[pairs[i + 1]].eased : 1);
      const fx = pairs[i + 2] * ease + pairs[i + 4];
      const fy = pairs[i + 3] * ease + pairs[i + 5];
      const turn = pairs[i + 8];
      if (ib.isDynamic()) {
        const felt = this.feltBy(ib);
        felt.x += fx;
        felt.y += fy;
        // Through the middle, so that a bucket stays upright. What sleeps takes no notice.
        at.set(fx, fy);
        ib.applyForce(at, ib.getWorldCenter(), false);
        ib.applyTorque(turn, false);
      }
      if (lb.isDynamic()) {
        const felt = this.feltBy(lb);
        felt.x -= fx;
        felt.y -= fy;
        at.set(-fx, -fy);
        spot.set(pairs[i + 6], pairs[i + 7]);
        lb.applyForce(at, spot, false);
        lb.applyTorque(-turn, false);
      }
    }
    this.settle();
    this.rest(dt);
  }

  after(_dt: number, _running: boolean): void {}

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return false;
  }

  get notch(): string | number {
    return '';
  }

  /**
   * Under a strong pull the odd line never stops trembling between what pulls it and what it lies on, too little to see but enough to keep
   * the whole board awake. So, as with a rope, all that is pulled is at rest once none of it has got anywhere for a while.
   */
  private rest(dt: number): void {
    const { idle } = this;
    let strayed = false;
    let stirs = false;
    for (const list of [this.lines, this.iron]) {
      for (const { body } of list) {
        if (!body.isDynamic() || !body.isAwake()) continue;
        const felt = this.feltBy(body);
        if (felt.x === 0 && felt.y === 0) continue;
        stirs = true;
        const from = idle.from.get(body);
        const { x, y } = body.getPosition();
        if (!from || Math.hypot(x - from[0], y - from[1]) > REST_DRIFT || Math.abs(body.getAngle() - from[2]) > REST_TURN) strayed = true;
      }
    }
    if (!stirs) {
      idle.time = 0;
      if (idle.from.size) idle.from.clear();
    } else if (strayed) {
      idle.time = 0;
      idle.from.clear();
      for (const list of [this.lines, this.iron]) for (const { body } of list) if (body.isDynamic()) idle.from.set(body, [body.getPosition().x, body.getPosition().y, body.getAngle()]);
    } else if ((idle.time += dt) >= REST_TIME / paceIn(this.game.world)) {
      idle.time = 0;
      for (const list of [this.lines, this.iron]) {
        for (const { body } of list) {
          const felt = this.feltBy(body);
          if (!body.isDynamic() || (felt.x === 0 && felt.y === 0)) continue;
          [felt.wasX, felt.wasY] = [felt.x, felt.y];
          body.setAwake(false);
        }
      }
    }
  }

  /** Whoever moves remembers the pull it is under. Whoever sleeps is woken once that is no longer what it fell asleep with. */
  private settle(): void {
    for (const list of [this.lines, this.iron]) {
      for (const { body } of list) {
        if (!body.isDynamic()) continue;
        const felt = this.feltBy(body);
        if (body.isAwake()) [felt.wasX, felt.wasY] = [felt.x, felt.y];
        else if (Math.hypot(felt.x - felt.wasX, felt.y - felt.wasY) > WAKES * body.getMass()) body.setAwake(true);
      }
    }
  }

  /**
   * The most that two which are about to meet may be pulled together with: what closes a quarter of the gap in this step, and stops them
   * parting. Without it a line would be thrown at the iron it lies against sixty times a second, and the two would rattle for ever. With
   * it, a load pulls them apart until the pull holds it, which is a gap of four times what the load falls in one step: a centimetre for a
   * weight that hangs. `parting` is how fast they move apart along the pull, and `mass` that of the iron, or 0 if it can't move.
   */
  private landing(ib: Body, line: InkField, stretch: number, mass: number, nx: number, ny: number, px: number, py: number, parting: number, dt: number): number {
    const lb = line.body;
    let gap = Infinity;
    for (let e = ib.getContactList(); e; e = e.next ?? null) if (e.other === lb && e.contact.isTouching()) gap = 0;
    if (gap > 0) {
      const { input, output, cache, ends } = this.probe;
      const { segs } = line;
      ends[0].set(segs[stretch], segs[stretch + 1]);
      ends[1].set(segs[stretch + 2], segs[stretch + 3]);
      input.proxyB.setVertices(ends, 2, HALF);
      input.transformA.set(ib.getTransform());
      input.transformB.set(lb.getTransform());
      input.useRadii = true;
      for (let f = ib.getFixtureList(); f; f = f.getNext()) {
        if (f.isSensor()) continue;
        input.proxyA.set(f.getShape(), 0);
        cache.count = 0;
        Distance(output, cache, input);
        gap = Math.min(gap, output.distance);
      }
    }
    // How readily the two give way to the pull: the iron as a whole, the line also by turning. Guessing too much does no harm, too little does.
    let gives = mass > 0 ? 1 / mass : 0;
    if (lb.isDynamic()) {
      const com = lb.getWorldCenter();
      const local = lb.getLocalCenter();
      const ml = lb.getMass();
      const inertia = lb.getInertia() - ml * (local.x * local.x + local.y * local.y);
      // A pin lets it turn and no more, and two hold it fast.
      let pins = 0;
      let pin: Vec2 | null = null;
      for (let j = lb.getJointList(); j; j = j.next ?? null) {
        const { joint } = j;
        if (joint?.getType() !== 'revolute-joint' || !j.other?.isStatic()) continue;
        pins++;
        pin = joint.getBodyA() === lb ? joint.getAnchorA() : joint.getAnchorB();
      }
      if (pins === 1 && pin) {
        const arm = (px - pin.x) * ny - (py - pin.y) * nx;
        gives += (arm * arm) / (inertia + ml * ((com.x - pin.x) ** 2 + (com.y - pin.y) ** 2));
      } else if (!pins) {
        const arm = (px - com.x) * ny - (py - com.y) * nx;
        gives += 1 / ml + (inertia > 0 ? (arm * arm) / inertia : 0);
      }
    }
    return gives > 0 ? Math.max(0, (CLOSES * (gap - REST)) / dt + parting) / (gives * dt) : Infinity;
  }

  /** How far any of a piece of iron is from its middle. */
  private farOf(body: Body): number {
    let lump = this.lumps.get(body);
    if (lump && lump.head === body.getFixtureList()) return lump.far;
    const c = body.getLocalCenter();
    let far = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const s = f.getShape() as unknown as Insides & { m_radius: number };
      if (s.m_vertices) for (const v of s.m_vertices) far = Math.max(far, Math.hypot(v.x - c.x, v.y - c.y));
      else if (s.m_p) far = Math.max(far, Math.hypot(s.m_p.x - c.x, s.m_p.y - c.y) + s.m_radius);
    }
    this.lumps.set(body, (lump = { far, head: body.getFixtureList() }));
    return far;
  }

  private feltBy(body: Body): Felt {
    let felt = this.felt.get(body);
    if (!felt) this.felt.set(body, (felt = { x: 0, y: 0, wasX: 0, wasY: 0 }));
    return felt;
  }

  /** What iron weighs that has never been loose. */
  private weigh(body: Body): number {
    let mass = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const data = { mass: 0, center: new Vec2(0, 0), I: 0 };
      f.getMassData(data);
      mass += data.mass;
    }
    this.weights.set(body, mass);
    return mass;
  }

  /**
   * A line that is pulled hard against something doesn't spring off it. It is so light that the pull throws it at what it lies on faster
   * than things bounce at, sixty times a second, and with the least spring in either it would hop there for ever.
   */
  private onPress(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const inkA = this.fieldOf.has(a);
    const inkB = this.fieldOf.has(b);
    if (!inkA && !inkB) return;
    if ((inkA && this.pressed(a)) || (inkB && this.pressed(b))) {
      if (!this.dead.has(contact)) this.dead.set(contact, false);
      contact.setRestitution(0);
    } else if (this.dead.get(contact) === false) {
      // Let go, it springs as it did.
      this.dead.delete(contact);
      contact.resetRestitution();
    }
  }

  private pressed(line: Body): boolean {
    const felt = this.felt.get(line);
    return felt !== undefined && Math.hypot(felt.x, felt.y) > PRESSED * line.getMass();
  }

  private onContact(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const line = this.fieldOf.has(a) ? a : this.fieldOf.has(b) ? b : null;
    if (!line) return;
    const other = line === a ? b : a;
    const def = this.game.pieces.find((p) => p.body === other)?.def;
    if (!def || !isIron(def)) return;
    // Iron doesn't spring off a magnet.
    contact.setRestitution(0);
    this.dead.set(contact, true);
    const va = a.getLinearVelocity();
    const vb = b.getLinearVelocity();
    const speed = Math.hypot(va.x - vb.x, va.y - vb.y);
    if (speed < CLANK_MIN || this.time - (this.clanked.get(other) ?? -Infinity) < CLANK_GAP) return;
    this.clanked.set(other, this.time);
    this.count.inkClanks++;
    this.clankSize = Math.min(1, speed / 7);
  }
}

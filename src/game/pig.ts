import { AABB, BoxShape, PolygonShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Contact, World } from 'planck';
import { facing, pigParts } from './animals';
import type { DrawnShape } from './engine';
import { DEG } from './geometry';
import { weightIn } from './moon';
import { isMudGrip } from './mud';
import { STROKE_W } from './stroke';
import type { Cond, PieceDef, Vec } from './types';

/**
 * The pig. The engine calls `before` and `after` around every physics step; levels without a pig never create a Pigs at all.
 *
 * The rules, so that a player can plan around them:
 *  - He smells all the corn there is, and goes for the nearest that he can walk to. If there is none he can get to, he goes for the one that
 *    he gets closest to, under it if it hangs too high, and waits there for as long as it takes.
 *  - He walks up slopes and steps no higher than his knee, and over a line that lies flat. Whatever stands higher is in his way, and so is a
 *    gap that he couldn't step across, or a drop deeper than his knee. He never jumps.
 *  - He is polite: he stops short of anything in his way that weighs as much as TWIG metres of line, birds included, and never pushes it. So
 *    a fence only has to stand up by itself. What is lighter he walks into, and mostly over.
 *  - Corn that his snout gets to is gone half a second later, and then he chews for a moment before he goes on.
 *  - He is as solid as a shelf, always stays on his feet, and has a hollow back: what lies there rides along. He hurts nobody.
 *  - He walks on his own four feet. On ice and in the air he goes wherever he is taken. Water he walks through, however deep it is.
 *
 * As with the chicks (followers.ts), the legs are the friction under his feet, which works like a belt. Which way is up for him isn't left to the
 * engine: he turns to the slope that he stands on, and nothing can tip him over.
 */

/** Anything lighter than this many metres of line he pushes along. */
export const TWIG = 1.5;
const TWIG_MASS = TWIG * STROKE_W;
const MOST_TWIG = 1;
/** Shares of his length: how high he lifts his feet, how high up he needs room, and how wide a gap he steps across. */
export const KNEE = 0.15;
const TALL = 0.57;
const STRIDE = 0.3;
/** Where his front feet and his snout are, from his middle, and how far down his soles are. */
const FOOT = 0.22;
const TOE = 0.34;
const NOSE = 0.5;
const SOLE = 0.3;
/** The steepest he walks, as a gradient. */
const STEEPEST = Math.tan(38 * DEG);

/** How often he looks where he can go (steps), and how fine his idea of the ground is (m). */
const LOOK = 6;
const GRAIN = 0.1;
/** He stops this far short of things (m), and has arrived when he is this close to where he wants to be. */
const SHORT = 0.06;
/** What the engine keeps things apart by, and a bit. */
const SKIN = 0.03;
const NEAR = 0.03;
/** Another corn has to be nearer by this much (m) before he changes his mind. */
const FICKLE = 0.4;

/** How sharply he sets off and stops (m/s^2): gently enough for a hen on his back. */
const PULL = 2;
const BRAKE = 2.5;
const CREEP = 0.15;
/** How long he takes to turn round (s), to bite, and to chew. */
export const TURN = 0.25;
export const BITE = 0.5;
const CHEW = 0.7;
/** He is used up after so many turns without a bite, so that every attempt comes to an end. */
const MOST_TURNS = 12;
/** Getting less far than this (m) in this time (s) he is stuck, and gives up until something changes. That often at the most. */
const STUCK = 0.03;
const STUCK_TIME = 0.6;
const MOST_TRIES = 8;

/** How fast he turns to a slope (rad/s), and the steepest he stands. */
const LEANS = 3;
const SPOTS = 4;
const MOST_TILT = 34 * DEG;
/** See LEAN in followers.ts. */
const LEAN = 2.2;
const STEEPEST_STEP = 62 * DEG;
const LEAST_TWIG = 35 * DEG;
/** His weight goes by this share of the square around him. */
const FULLNESS = 0.36;

export interface Pig {
  def: PieceDef;
  body: Body;
  w: number;
  dir: 1 | -1;
  /** How fast he wants to go, in m/s. */
  pace: number;
  /** His feet are on something. */
  stands: boolean;
  /** Metres walked, for his step. */
  walked: number;
  /** The corn he has his mind on, whether he can get there, and where he wants his snout to be. */
  corn: PieceDef | null;
  able: boolean;
  to: number;
  /** Seconds left of turning round, how long he has been biting, and seconds left of chewing. */
  turning: number;
  biting: number;
  chewing: number;
  turns: number;
  tries: number;
  /** Where he was a while ago, and when. */
  mark: { x: number; at: number };
  /** What it looked like when he gave up. */
  stuck: string | null;
}

interface Corn {
  def: PieceDef;
  body: Body;
  readonly r: number;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly level: { win: Cond[]; free?: boolean };
}

/** What there is to one side of him. */
interface Way {
  /** How far his snout can get, and all the corn on the way there, with where his snout meets it. */
  end: number;
  corn: Array<{ corn: Corn; at: number }>;
}

/** (Re)build him for the way he is facing. */
export function shapePig(body: Body, def: PieceDef, dir: 1 | -1 = facing(def)): void {
  if (def.shape.kind !== 'pig') return;
  const { w } = def.shape;
  for (let f = body.getFixtureList(); f; ) {
    const next = f.getNext();
    body.destroyFixture(f);
    f = next;
  }
  for (const pts of pigParts(w, dir)) {
    body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), friction: def.friction ?? 0.6, restitution: def.bounce ?? 0 });
  }
  body.setFixedRotation(true);
  const mass = (def.density ?? 1) * FULLNESS * w * w;
  body.setMassData({ mass, center: new Vec2(0, -0.08 * w), I: mass * w * w * 0.12 });
}

export class Pigs {
  readonly pigs: Pig[] = [];
  /** For the sounds: how often one has set off for some corn, taken a bite, and swallowed. */
  readonly count = { oinks: 0, bites: 0, meals: 0 };
  /** Corn that a goal is about, and that a pig has eaten. */
  robbed: PieceDef | null = null;

  private readonly corn: Corn[] = [];
  private readonly eaten = new Set<Body>();
  /** What the goals want to be touched. */
  private readonly wanted: Set<string>;
  private readonly weight: number;
  /** Physics steps, and seconds. */
  private steps = 0;
  private time = 0;
  /** How many things there were when they last looked round. */
  private there = -1;
  private readonly borrowed = new Map<Contact, { speed: number; friction: number }>();

  constructor(private readonly board: Board) {
    const { world, pieces, level } = board;
    this.weight = weightIn(world);
    this.wanted = new Set(level.win.flatMap((c) => (c.type === 'not' || c.type === 'eaten' || c.type === 'popped' ? [] : 'b' in c ? [c.a, c.b] : [c.a])));
    for (const { def, body } of pieces) {
      if (def.shape.kind === 'star') this.corn.push({ def, body, r: def.shape.r });
      if (def.shape.kind !== 'pig') continue;
      this.pigs.push({
        def, body, w: def.shape.w, dir: facing(def), pace: 0, stands: true, walked: 0, corn: null, able: false, to: def.x, turning: 0,
        biting: 0, chewing: 0, turns: 0, tries: 0, mark: { x: def.x, at: 0 }, stuck: null,
      });
    }
    world.on('pre-solve', (c) => this.tread(c));
    world.on('post-solve', (c) => this.giveBack(c));
    world.on('end-contact', (c) => this.borrowed.delete(c));
  }

  /** Popcorn is corn to him (popcorn.ts). It can be on the move, and get bigger. */
  smell({ def, body }: { def: PieceDef; body: Body }): void {
    this.corn.push({ def, body, get r() { return body.getFixtureList()!.getShape().getRadius(); } });
  }

  isEaten(body: Body): boolean {
    return this.eaten.has(body);
  }

  /** How much of it is left, 0..1. For the painter. */
  leftOf(body: Body): number {
    if (this.eaten.has(body)) return 0;
    const bites = this.pigs.filter((p) => p.biting && this.corn.some((c) => c.body === body && c.def === p.corn));
    return bites.length ? 1 - Math.max(...bites.map((p) => p.biting)) / BITE : 1;
  }

  /** True while one of them is up to something, also if nothing moves just now. */
  get busy(): boolean {
    return this.pigs.some((p) => p.turning || p.biting || p.chewing || p.pace);
  }

  /** Ahead of a physics step: make up their minds. Once the attempt is over they stop where they are. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    const look = this.steps++ % LOOK === 0 && this.stirs();
    for (const p of this.pigs) {
      if (!p.body.isActive()) continue;
      p.stands = !p.body.isAwake() ? p.stands : isOnFeet(p);
      this.tilt(p, dt);
      if (!running) {
        p.pace = p.turning = p.biting = p.chewing = 0;
        continue;
      }
      if (p.chewing) p.chewing = Math.max(0, p.chewing - dt);
      this.munch(p, dt);
      if (look && !p.biting && !p.turning) this.think(p);
      this.go(p, dt);
    }
  }

  /** Has anything moved, come or gone since he last looked round? If not, there is nothing new to think about. */
  private stirs(): boolean {
    let there = 0;
    let awake = false;
    for (let b = this.board.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isActive()) continue;
      there++;
      awake ||= b.isAwake() && !b.isStatic();
    }
    const is = awake || there !== this.there || this.busy;
    this.there = there;
    return is;
  }

  after(dt: number): void {
    for (const p of this.pigs) if (p.stands && p.pace) p.walked += Math.abs(p.body.getLinearVelocity().x) * dt;
  }

  // --------------------------------------------------------------- walking

  private go(p: Pig, dt: number): void {
    const was = p.pace;
    let wish = 0;
    const room = (p.to - this.snout(p)) * p.dir;
    if (p.turning) {
      p.turning = Math.max(0, p.turning - dt);
      if (!p.turning) {
        p.dir = p.dir === 1 ? -1 : 1;
        shapePig(p.body, p.def, p.dir);
        p.body.setAwake(true);
        this.think(p);
      }
    } else if (p.corn && !p.biting && !p.chewing && p.stuck === null && (p.turns < MOST_TURNS || this.board.level.free) && room > NEAR) {
      wish = Math.min(p.def.trots ?? 1.2, Math.max(CREEP, Math.sqrt(2 * BRAKE * this.weight * room)));
    }
    if (p.stands) p.pace = wish > was ? Math.min(wish, was + PULL * this.weight * dt) : Math.max(wish, was - 2 * BRAKE * dt);
    else p.pace = 0;
    if (!p.pace) {
      p.mark = { x: p.body.getPosition().x, at: this.time };
      return;
    }
    p.body.setAwake(true);
    const { x } = p.body.getPosition();
    if (Math.abs(x - p.mark.x) > STUCK) p.mark = { x, at: this.time };
    else if (this.time - p.mark.at > STUCK_TIME) {
      p.stuck = this.around(p);
      p.tries++;
      p.pace = 0;
    }
  }

  private snout({ body, dir, w }: Pig): number {
    return body.getPosition().x + dir * NOSE * w;
  }

  /** What he touches and where that is, near enough: something to go by in telling whether anything has changed. */
  private around(p: Pig): string {
    const spot = (b: Body) => `${Math.round(b.getPosition().x * 12)},${Math.round(b.getPosition().y * 12)},${Math.round(b.getAngle() * 6)}`;
    const all = [`${p.corn?.id} ${p.dir} ${Math.round(p.to * 6)}`, spot(p.body)];
    for (let e = p.body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching() && e.other!.isDynamic()) all.push(spot(e.other!));
    return all.sort().join(' ');
  }

  /** Turn him to the ground that he stands on. */
  private tilt({ body, w }: Pig, dt: number): void {
    const a = body.getAngle();
    if (!body.isAwake() || !body.isDynamic()) return;
    // How he would come to rest there: on the two highest spots with his middle in between.
    const spots: Vec[] = [];
    for (let i = -SPOTS; i <= SPOTS; i++) {
      const x = (i / SPOTS) * TOE * w;
      const top = body.getWorldPoint(new Vec2(x, (KNEE - SOLE) * w));
      const y = this.ground(body, top.x, top.y, 2 * KNEE * w);
      if (y !== null) spots.push([top.x - body.getPosition().x, y]);
    }
    let wants = 0;
    let high = -Infinity;
    for (const l of spots) {
      for (const r of spots) {
        if (l[0] > 0 || r[0] <= 0) continue;
        const slope = (r[1] - l[1]) / (r[0] - l[0]);
        const mid = l[1] - slope * l[0];
        if (mid > high + 1e-4) [high, wants] = [mid, Math.atan(slope)];
      }
    }
    const off = Math.max(-MOST_TILT, Math.min(MOST_TILT, wants)) - a;
    const turn = Math.abs(off) < 0.01 ? 0 : Math.max(-LEANS, Math.min(LEANS, off / (4 * dt)));
    if (turn !== body.getAngularVelocity()) body.setAngularVelocity(turn);
  }

  /** How high the ground is there, looking down from y at the most so far. */
  private ground(me: Body, x: number, y: number, far: number, twigs = true): number | null {
    let found: number | null = null;
    this.board.world.rayCast(new Vec2(x, y), new Vec2(x, y - far), (f, point, _n, fraction) => {
      if (f.isSensor() || f.getBody() === me || (!twigs && this.isTwig(f.getBody()))) return -1;
      found = point.y;
      return fraction;
    });
    return found;
  }

  /** The ground under his feet gets to work like a belt. As for the chicks. */
  private tread(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const pa = this.pigs.find((p) => p.body === a);
    const pb = this.pigs.find((p) => p.body === b);
    if (!pa && !pb) return;
    const manifold = contact.getWorldManifold(null);
    if (!manifold) return;
    const n = manifold.normal;
    // Points from A to B, so up is towards whoever stands on the other.
    const p = n.y > 0 ? pb : pa;
    const slope = Math.atan2(Math.abs(n.x), Math.abs(n.y));
    if (!p || (!p.pace && slope < 0.1)) return;
    const twig = this.isTwig(p === pa ? b : a);
    // Nothing that light gets him off his feet by going under his chin.
    if (twig && p.body.getLocalPoint(manifold.points[0]).y > (KNEE - SOLE) * p.w) {
      contact.setEnabled(false);
      return;
    }
    // Up the side of a twig is no way to go. He walks into it instead.
    const slips = twig && slope > LEAST_TWIG;
    const was = this.borrowed.get(contact) ?? { speed: contact.getTangentSpeed(), friction: contact.getFriction() };
    this.borrowed.set(contact, was);
    if (slips) {
      contact.setFriction(0);
      return;
    }
    if (slope > STEEPEST_STEP) return;
    contact.setFriction(was.friction * (1 + LEAN * Math.tan(slope)));
    if (p.pace) contact.setTangentSpeed(was.speed + p.dir * p.pace);
  }

  private giveBack(contact: Contact): void {
    const was = this.borrowed.get(contact);
    if (!was) return;
    contact.setFriction(was.friction);
    contact.setTangentSpeed(was.speed);
    this.borrowed.delete(contact);
  }

  // -------------------------------------------------------------- deciding

  /** Before anything moves: where he would go as things are now, whether there is corn at the end of it, and where his snout is. */
  plan(p: Pig): { from: number; to: number; able: boolean } | null {
    const was = { ...p };
    this.think(p);
    const { corn, to, able, turning } = p;
    Object.assign(p, was);
    const dir = turning ? -p.dir : p.dir;
    const from = p.body.getPosition().x + dir * NOSE * p.w;
    return corn && (to - from) * dir > 0.3 ? { from, to, able } : null;
  }

  /** Which corn he wants, and how near he gets to it. */
  private think(p: Pig): void {
    if (!p.stands || (p.turns >= MOST_TURNS && !this.board.level.free)) return;
    const all = this.corn.filter((c) => !this.eaten.has(c.body) && c.body.isActive());
    const { x } = p.body.getPosition();
    const had = p.corn;
    p.corn = null;
    if (!all.length) return;
    const ways = { 1: this.scout(p, 1, all), [-1]: this.scout(p, -1, all) } as Record<1 | -1, Way>;
    let best = Infinity;
    let dir: 1 | -1 = p.dir;
    const likes = (corn: Corn) => (corn.def === had ? FICKLE : 0);
    for (const d of [p.dir, -p.dir as 1 | -1]) {
      for (const { corn, at } of ways[d].corn) {
        const far = Math.max(0, (at - x) * d - NOSE * p.w) + (d === p.dir ? 0 : 0.01) - likes(corn);
        if (far < best) [best, p.corn, p.able, p.to, dir] = [far, corn.def, true, at, d];
      }
    }
    if (!p.corn) {
      p.able = false;
      for (const corn of all) {
        const cx = corn.body.getPosition().x;
        // Right above him, there is nothing in turning round.
        const d = Math.abs(cx - x) < 0.3 * p.w ? p.dir : cx < x ? -1 : 1;
        // Right under it, or as near as that.
        const under = cx + d * NOSE * p.w;
        const to = d === 1 ? Math.min(ways[1].end, under) : Math.max(ways[-1].end, under);
        // How near he would get, and only then how far it is.
        const far = Math.max(0, (cx - to) * d) + 0.01 * Math.abs(cx - x) - likes(corn);
        if (far < best) [best, p.corn, p.to, dir] = [far, corn.def, to, d];
      }
    }
    if (dir !== p.dir) {
      if ((p.to - x) * dir - NOSE * p.w <= NEAR && !p.able && had === p.corn) return;
      p.turning = TURN;
      p.turns++;
    }
    if (p.stuck !== null && p.tries < MOST_TRIES && p.stuck !== this.around(p)) p.stuck = null;
    // So that he can be heard once he goes, and not while his plan is looked at.
    if (p.corn !== had && p.able && this.time) this.count.oinks++;
  }

  /** Go along the ground in his mind, as far as he gets that way. */
  private scout(p: Pig, dir: 1 | -1, all: Corn[]): Way {
    const { w, body } = p;
    const at = body.getPosition().x;
    const foot = body.getWorldPoint(new Vec2(dir * FOOT * w, -SOLE * w));
    const nose = at + dir * NOSE * w;
    const knee = KNEE * w;
    const way: Way = { end: nose, corn: [] };
    const found = new Set<Corn>();
    // From the top of a twig he gets down, however high it is.
    let y = this.ground(body, foot.x, foot.y + SKIN, MOST_TWIG, false) ?? foot.y;
    if (foot.y - y < knee) y = foot.y;
    const heights = [y];
    let gap = 0;
    // What he stands over already.
    const smell = (from: number, to: number) => {
      for (const c of all) {
        if (found.has(c)) continue;
        const q = c.body.getPosition();
        const dx = Math.max(Math.min(from, to) - q.x, 0, q.x - Math.max(from, to));
        const dy = Math.max(y - q.y, 0, q.y - (y + TALL * w));
        if (dx * dx + dy * dy > c.r * c.r) continue;
        found.add(c);
        // In front of him his snout gets to the edge of it. What he stands over is for him to turn to.
        const edge = q.x - dir * Math.sqrt(c.r * c.r - dy * dy) * 0.6;
        way.corn.push({ corn: c, at: dir === 1 ? Math.max(nose, edge) : Math.min(nose, edge) });
      }
    };
    smell(at, nose);
    for (let n = foot.x; Math.abs(n - at) < 12; n += dir * GRAIN) {
      const next = n + dir * GRAIN;
      const ahead = (next - nose) * dir > 0;
      if (ahead && this.isBlocked(body, n, next, y + knee + SKIN, y + TALL * w)) {
        way.end = dir === 1 ? Math.max(nose, n - SHORT) : Math.min(nose, n + SHORT);
        return way;
      }
      const mid = (n + next) / 2;
      // A twig is no step, but it may do for a bridge.
      const g = this.ground(body, mid, y + knee, 2 * knee + SKIN, false) ?? this.ground(body, mid, y + knee, 2 * knee + SKIN);
      if (g === null) {
        gap += GRAIN;
        if (gap > STRIDE * w) {
          // His front feet stay on the edge.
          const edge = n - dir * (gap - GRAIN) + dir * (NOSE - FOOT - 0.03) * w;
          way.end = (edge - nose) * dir > 0 ? edge : nose;
          way.corn = way.corn.filter((c) => (c.at - way.end) * dir <= 0);
          return way;
        }
      } else {
        gap = 0;
        y = g;
      }
      heights.push(y);
      const back = heights[Math.max(0, heights.length - 6)];
      if (y - back > Math.max(knee, 5 * GRAIN * STEEPEST)) {
        way.end = dir === 1 ? Math.max(nose, n - 5 * GRAIN) : Math.min(nose, n + 5 * GRAIN);
        return way;
      }
      if (ahead) smell(n, next);
      way.end = next;
    }
    return way;
  }

  /** Is there anything between those two that he won't walk into? */
  private isBlocked(me: Body, x0: number, x1: number, y0: number, y1: number): boolean {
    const mid = new Vec2((x0 + x1) / 2, (y0 + y1) / 2);
    const shape = new BoxShape(Math.abs(x1 - x0) / 2, (y1 - y0) / 2, mid);
    const box = new AABB(new Vec2(Math.min(x0, x1), y0), new Vec2(Math.max(x0, x1), y1));
    let blocked = false;
    this.board.world.queryAABB(box, (f) => {
      const b = f.getBody();
      if (b === me || f.isSensor() || !b.isActive() || !testOverlap(shape, 0, f.getShape(), 0, AT_ORIGIN, b.getTransform())) return true;
      if (this.isTwig(b)) return true;
      blocked = true;
      return false;
    });
    return blocked;
  }

  /** Loose, and light enough to be pushed along. */
  private isTwig(b: Body): boolean {
    if (!b.isDynamic()) return false;
    const { honey, drawn } = this.board;
    const rope = drawn.find((d) => d.rope && d.links?.includes(b));
    if (rope) return !rope.links!.some(isHeld);
    const all = honey ? honey.clump(b) : [b];
    return all !== null && !all.some((x) => isHeld(x) || this.isPropped(x)) && all.reduce((sum, x) => sum + x.getMass(), 0) < TWIG_MASS;
  }

  /** Does it touch anything loose and heavy, which would be pushed along with it? */
  private isPropped(b: Body): boolean {
    for (let e = b.getContactList(); e; e = e.next ?? null) {
      if (e.contact.isTouching() && e.other!.isDynamic() && e.other!.getMass() >= TWIG_MASS && !this.pigs.some((p) => p.body === e.other)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- eating

  private munch(p: Pig, dt: number): void {
    const corn = !p.turning && !p.chewing && this.corn.find((c) => !this.eaten.has(c.body) && c.body.isActive() && this.reaches(p, c));
    if (!corn) {
      p.biting = 0;
      return;
    }
    if (!p.biting) this.count.bites++;
    p.corn = corn.def;
    p.able = true;
    p.stuck = null;
    p.biting += dt;
    if (p.biting < BITE) return;
    this.eaten.add(corn.body);
    corn.body.setActive(false);
    if (this.wanted.has(corn.def.id)) this.robbed ??= corn.def;
    this.count.meals++;
    Object.assign(p, { biting: 0, chewing: CHEW, corn: null, turns: 0 });
  }

  /** Is it at his snout? He gets at what is before his feet as well. */
  private reaches({ body, w, dir }: Pig, { body: corn, r }: Corn): boolean {
    const { x, y } = body.getLocalPoint(corn.getPosition());
    const along = x * dir;
    const dx = Math.max(0.15 * w - along, 0, along - (NOSE * w + 0.02));
    const dy = Math.max(-SOLE * w - y, 0, y - (TALL - SOLE) * w);
    return dx * dx + dy * dy < r * r;
  }

  /** For free play: go on from another board on which the same pigs stand. */
  adopt(old: Pigs, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    this.time = old.time;
    for (const p of this.pigs) {
      const was = old.pigs.find((o) => twin(o.body) === p.body);
      if (!was) continue;
      const { pace, stands, walked, biting, chewing, turning, dir } = was;
      const corn = old.corn.find((c) => c.def === was.corn);
      const now = corn && heir(corn.body);
      Object.assign(p, { pace, stands, walked, chewing, corn: this.corn.find((c) => c.body === now)?.def ?? null, mark: { x: p.body.getPosition().x, at: this.time } });
      if (p.corn) Object.assign(p, { biting, turning, able: was.able, to: was.to });
      if (dir !== p.dir) shapePig(p.body, p.def, (p.dir = dir));
    }
  }
}

const AT_ORIGIN = Transform.identity();

/** Tied to something that can't move, other than by mud. */
function isHeld(body: Body): boolean {
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) return true;
  return false;
}

/** Whether there is anything under him to push off from. */
function isOnFeet({ body }: Pig): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    // What lets him through, such as a one-way platform, holds nobody up.
    if (!e.contact.isTouching() || !e.contact.isEnabled()) continue;
    const n = e.contact.getWorldManifold(null)?.normal;
    // Points from A to B.
    if (n && n.y * (e.contact.getFixtureA().getBody() === body ? -1 : 1) > 0.45) return true;
  }
  return false;
}

/** What a screen reader is told about them. */
export function describePigs({ pigs }: Pigs): string {
  const [who, does] = pigs.length === 1 ? ['A pig', 'trots to the nearest corn he can walk to and eats it. He'] : [`${pigs.length} pigs`, 'trot to the nearest corn they can walk to and eat it. They'];
  return `${who} ${does} won\u2019t climb over anything higher than a knee, nor push away anything heavier than ${TWIG} metres of line.`;
}

import { PolygonShape, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { DrawnShape } from './engine';
import { FLIGHT } from './foxes';
import type { Oneways } from './oneway';
import type { Snow } from './snow';
import { STROKE_W } from './stroke';
import type { PieceDef, Vec } from './types';
import type { Fox, Yard } from './yard';

/**
 * Geysers. The engine calls `before` and `after` around every physics step; levels without one never create a Geysers at all.
 *
 * The rules, so that a player can plan around them:
 *  - They keep time from the start of the attempt, whatever else goes on: the first jet comes after `first` seconds, and from then on one
 *    starts every `every` seconds. For a second before that it gurgles and steams.
 *  - The jet is as wide as the hole, goes straight out of it, wherever that points, and is there for `lasts` seconds. Whatever it gets hold of it carries
 *    along until that is `high` metres away from the vent, and holds it there for as long as it lasts. How heavy that is makes no
 *    difference, and nor does gravity, up to a limit: a load of more than `holdsDown` keeps it in.
 *  - It stops at the first thing in its way, and what is behind that stays dry. A lid takes the push, and whoever sits on it rides up with it.
 *    It goes through one-way platforms the way that they let things through.
 *  - It is water: it puts out any fire that it reaches. And it is hot: it melts ice and snow and warms eggs, as a fire does, and no fox stays for more.
 *    Birds don't mind, and it is soft enough for eggs.
 */

/** How far the hole goes to each side, as a share of the width, and how deep the hollow in it is. */
const RIM = 0.45;
const HOLLOW = 0.08;
/** The jet is felt along rays this far apart (m). */
const RAY_GAP = 0.1;
/** They start this far below the bottom of the hollow (m), so that nothing lies too low for them. */
const BELOW = 0.03;

/** How hard it pushes, for every metre that it is wide: so much for every m/s that a thing is slower than the water is there... */
const DRAG = 9;
/** ...but no more than this for one that goes this high (m). The higher it goes, the stronger it is, and none is weaker than that. */
const PUSH = 26;
const PUSH_AT = 5;
/** What drifts across it is slowed down by so much, for every m/s and metre. */
const ACROSS = 1.3;
/** It pushes up whatever side of a thing hangs lower as if that were this many m/s slower for every metre. That keeps lids level. */
const LEVELS = 80;
/** And it takes the swing out of them, at this rate (1/s). */
const STEADIES = 6;
/** What covers this share of it gets the whole push. Narrower things get less. */
const COVERS = 1 / 3;

/** There is always this long between two jets (steps). */
const LULL = 30;
/** All in steps as well: how long before a jet there are signs of it, how long it takes to get all the way up, and to come down again. */
const SIGNS = 60;
const RISE = 12;
export const EBB = 40;
/** Once it has moved things about this often and nobody has drawn anything since, it is all the same from there on. */
const SAME = 10;
/** Whether there is anything over a vent is looked up this often (steps). */
const LOOK = 12;
/** The dial on it moves on this often (steps). */
const TICK = 15;

export interface Vent {
  def: PieceDef;
  body: Body;
  /** In steps: from one jet to the next, from the start to the first, how long each is there, and how long it has been. */
  every: number;
  first: number;
  lasts: number;
  age: number;
  high: number;
  /** Half the width of the jet, and how far down in the vent it comes from. */
  half: number;
  root: number;
  /** Unit vector the jet goes along. */
  dir: Vec;
  /** Where each ray leaves the vent, and how far the water got along it when it last flowed. */
  from: Vec[];
  free: number[];
  /** Which of those have hit something. */
  met: boolean[];
  /** Something that can move is over it. */
  loaded: boolean;
  /** How many of its jets have got hold of something since the last shape was drawn, and whether this one has yet. */
  moved: number;
  moving: boolean;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly yard: Yard | null;
  readonly snow: Snow | null;
  readonly oneways: Oneways | null;
}

interface Hit {
  fixture: Fixture;
  ray: number;
  at: Vec2;
  /** How squarely it was hit, 0..1. */
  facing: number;
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1.2, h: 0.4 });

/** How far the hole goes to each side, and where its rim and its deepest spot are, in the frame of the vent. */
export function mouthOf(def: PieceDef): { rim: number; top: number; dip: number } {
  const { w, h } = sizeOf(def);
  return { rim: RIM * w, top: h / 2, dip: h / 2 - Math.min(HOLLOW * w, h / 2) };
}

/** The solid parts of the cone, in its own frame. Physics and paint both use these. */
export function coneParts(def: PieceDef): Vec[][] {
  const { w } = sizeOf(def);
  const { rim, top, dip } = mouthOf(def);
  const left: Vec[] = [[0, -top], [0, dip], [-rim, top], [-w / 2, -top]];
  return [left, left.map(([x, y]): Vec => [-x, y]).reverse()];
}

export function shapeCone(body: Body, def: PieceDef, mat: { friction: number; restitution: number; density: number }): void {
  for (const pts of coneParts(def)) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
}

/** When its jets come and go, in seconds. There is always half a second between them. */
export function beatOf({ every, first = every, lasts }: NonNullable<PieceDef['geyser']>): { every: number; first: number; lasts: number } {
  return { every, first, lasts: Math.min(lasts, every - LULL / 60) };
}

/** How hard it pushes at the most, all across. */
const strengthOf = (def: PieceDef): number => 2 * mouthOf(def).rim * PUSH * Math.max(1, def.geyser!.high / PUSH_AT);
/** What it takes to keep it in, in metres of plain line. `gravity` as a positive number. */
export const holdsDown = (def: PieceDef, gravity: number): number => strengthOf(def) / (STROKE_W * gravity);

const inSteps = (s: number): number => Math.max(1, Math.round(s * 60));

export class Geysers {
  readonly vents: Vent[] = [];
  /** Foxes who have run off because of it, for the painter. */
  readonly runaways: Fox[] = [];
  /** How often each of these has happened, for the sounds: signs of a jet, a jet, and a fox who got wet feet. */
  readonly count = { rumbles: 0, spouts: 0, scalded: 0 };
  /** Physics steps, which run on after the attempt is over. */
  private steps = 0;
  private shapes = 0;
  private over = false;
  /** What the water has got to in this step, what can move and what can't. */
  private readonly wet = new Set<Body>();

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (!def.geyser) continue;
      const { every, first, lasts } = beatOf(def.geyser);
      const { rim, top, dip } = mouthOf(def);
      const up = body.getWorldVector(new Vec2(0, 1));
      const rays = Math.max(3, Math.round((2 * rim) / RAY_GAP));
      const from = Array.from({ length: rays }, (_, i): Vec => {
        const p = body.getWorldPoint(new Vec2(-rim + ((i + 0.5) * 2 * rim) / rays, top));
        return [p.x, p.y];
      });
      this.vents.push({
        def, body, every: inSteps(every), first: inSteps(first), lasts: inSteps(lasts), age: 0, high: def.geyser.high, half: rim, root: top - dip + BELOW, dir: [up.x, up.y],
        from, free: from.map(() => 0), met: from.map(() => false), loaded: false, moved: 0, moving: false,
      });
    }
  }

  // --------------------------------------------------------------- asking

  /** Steps to go until the next jet starts, and how many there are between two. */
  wait({ age, first, every }: Vent): { left: number; of: number } {
    return { left: age < first ? first - age : every - ((age - first) % every), of: every };
  }

  /** Steps since the last jet started. */
  since({ age, first, every }: Vent): number {
    return age < first ? Infinity : (age - first) % every;
  }

  isOn(v: Vent): boolean {
    return this.since(v) < v.lasts;
  }

  /** How far along the signs of the next one are, 0..1. */
  signs(v: Vent): number {
    const { left } = this.wait(v);
    // The less time there is in between, the less warning.
    const long = Math.min(SIGNS, Math.round((v.age < v.first ? v.first : v.every - v.lasts) * 0.6));
    return this.over || this.isOn(v) || left > long ? 0 : 1 - left / (long + 1);
  }

  /** Is there a jet that has got to this in this step? For anything on the board, fixed or not. */
  wets(body: Body): boolean {
    return this.wet.has(body);
  }

  /** Is this spot in a jet, or no more than `slack` metres away from the water? */
  reaches([x, y]: Vec, slack = 0): boolean {
    return this.vents.some((v) => {
      if (!this.isOn(v)) return false;
      const [dx, dy] = v.dir;
      const n = v.from.length;
      const [ox, oy] = [x - (v.from[0][0] + v.from[n - 1][0]) / 2, y - (v.from[0][1] + v.from[n - 1][1]) / 2];
      const across = ox * dy - oy * dx;
      const far = ox * dx + oy * dy;
      if (Math.abs(across) > v.half + slack) return false;
      const ray = Math.min(n - 1, Math.max(0, Math.floor(((across + v.half) / (2 * v.half)) * n)));
      return far >= -slack && far <= v.free[ray] + slack;
    });
  }

  /** True while there is water in the air or on its way, so that it has to be painted. */
  get showing(): boolean {
    return this.vents.some((v) => this.since(v) < v.lasts + EBB || this.signs(v) > 0);
  }

  /** A number that changes whenever the dials look different. */
  get notch(): number {
    return this.vents.reduce((sum, v) => sum + Math.ceil(v.age / TICK), 0);
  }

  /**
   * True while a jet has hold of something or the next one will, or a fox can be seen running: the board has not settled yet. Once the attempt is
   * over, it has when the last of the water is down.
   */
  get busy(): boolean {
    return this.runaways.some((f) => f.scare!.since < FLIGHT) || this.vents.some((v) => (this.over ? this.flows(v) : (v.loaded || v.moving) && v.moved < SAME));
  }

  /** Is there water in the air, from start to last drop? */
  private flows(v: Vent): boolean {
    return this.since(v) < Math.min(v.lasts + EBB, v.every - 1);
  }

  /** They have moved the same things about for so long that nothing new will come of it. */
  get stale(): boolean {
    return this.vents.some((v) => v.moved >= SAME);
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step: push whatever is in the water. */
  before(dt: number): void {
    this.wet.clear();
    if (!this.vents.some((v) => this.isOn(v))) return;
    const { world, snow, yard } = this.board;
    const g = world.getGravity().length();
    for (const v of this.vents) {
      if (!this.isOn(v)) continue;
      const hits = this.cast(v, v.high * Math.min(1, (this.since(v) + 1) / RISE));
      const byBody = new Map<Body, Hit[]>();
      for (const h of hits) {
        const body = h.fixture.getBody();
        this.wet.add(body);
        if (!body.isDynamic()) continue;
        byBody.set(body, [...(byBody.get(body) ?? []), h]);
      }
      for (const [body, all] of byBody) {
        snow?.heat(body);
        this.push(v, body, all, g, dt);
      }
    }
    for (const f of yard?.foxes ?? []) if (this.wet.has(f.body) && !f.scare?.fled) this.chase(f);
  }

  /** Follow the water along its rays, and note what it hits. */
  private cast(v: Vent, far: number): Hit[] {
    const [dx, dy] = v.dir;
    const { oneways, world } = this.board;
    const hits: Hit[] = [];
    v.from.forEach(([x, y], ray) => {
      let hit: Hit | null = null;
      let near = 1;
      const [a, b] = [new Vec2(x - dx * v.root, y - dy * v.root), new Vec2(x + dx * far, y + dy * far)];
      world.rayCast(a, b, (fixture, at, normal, fraction) => {
        if (fixture.isSensor() || fixture.getBody() === v.body || oneways?.isOpenTo(fixture.getBody(), v.dir)) return -1;
        near = fraction;
        hit = { fixture, ray, at: at.clone(), facing: Math.max(0, -(normal.x * dx + normal.y * dy)) };
        return fraction;
      });
      v.free[ray] = Math.max(0, near * (far + v.root) - v.root);
      v.met[ray] = hit !== null;
      if (hit) hits.push(hit);
    });
    return hits;
  }

  /**
   * The water is as fast as a stone thrown up from the vent that gets exactly `high` metres away, and gives what is in it that speed. So it
   * gets as far, whatever it weighs and whatever pulls at it, and if the jet stops it goes on by itself.
   */
  private push(v: Vent, body: Body, hits: Hit[], g: number, dt: number): void {
    const [dx, dy] = v.dir;
    const wide = (2 * v.half) / v.from.length;
    const mass = body.getMass();
    if (!mass) return;
    const c = body.getWorldCenter();
    // Balls are pushed through the middle, so that it doesn't spin them.
    const round = hits[0].fixture.getType() === 'circle' && !body.getFixtureList()!.getNext();
    const least = Math.min(...hits.map((h) => v.free[h.ray]));
    const mean = hits.reduce((sum, h) => sum + v.free[h.ray], 0) / hits.length;
    const spin = body.getInertia() - mass * body.getLocalCenter().lengthSquared();
    const turns = !round && !body.isFixedRotation() && spin > 0;
    let give = 0;
    let cover = 0;
    const pushes = hits.map(({ at, facing, ray }) => {
      const share = DRAG * wide * facing;
      const far = round ? least : v.free[ray];
      const p = round ? c : at;
      const vel = body.getLinearVelocityFromWorldPoint(p);
      const arm = (p.x - c.x) * dy - (p.y - c.y) * dx;
      // How much faster it gets there for every bit of push. Light things would shoot past the water otherwise.
      give += share * (1 / mass + (turns ? (arm * arm) / spin : 0));
      cover += facing / v.from.length;
      const speed = Math.sqrt(2 * g * Math.max(0, v.high - far)) + (round ? 0 : LEVELS * (mean - far));
      return { p, force: share * Math.max(0, speed - (vel.x * dx + vel.y * dy)) };
    });
    const soft = 1 / (1 + give * dt);
    const all = pushes.reduce((sum, { force }) => sum + force * soft, 0);
    const { x, y } = body.getLinearVelocity();
    // As a whole it never gets faster than the water, however it spins.
    const spare = (mass * Math.max(0, Math.sqrt(2 * g * Math.max(0, v.high - least)) - (x * dx + y * dy))) / dt;
    const most = Math.min(spare, strengthOf(v.def) * Math.min(1, cover / COVERS));
    const scale = soft * Math.min(1, most / Math.max(all, 1e-9));
    for (const { p, force } of pushes) body.applyForce(new Vec2(dx * force * scale, dy * force * scale), p, true);
    const slip = x * dy - y * dx;
    const brake = (ACROSS * wide * hits.length) / (1 + (ACROSS * wide * hits.length * dt) / mass);
    body.applyForceToCenter(new Vec2(-dy * slip * brake, dx * slip * brake), true);
    if (turns) body.applyTorque(-body.getAngularVelocity() * spin * STEADIES * Math.min(1, cover), true);
    v.moving = true;
  }

  /** He has had enough of it. The same way out as from high water (flood.ts). */
  private chase(f: Fox): void {
    if (f.scare) Object.assign(f.scare, { fled: true, since: 0 });
    else {
      f.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
      this.runaways.push(f);
    }
    this.count.scalded++;
  }

  /** After a physics step. Once the attempt is over (`running` is false) a jet that is there runs its time, and no other comes. */
  after(dt: number, running: boolean): void {
    this.steps++;
    this.over = !running;
    for (const f of this.runaways) {
      if (f.body.isActive()) {
        for (let e = f.body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
        f.body.setActive(false);
      }
      f.scare!.since += dt;
    }
    const drawn = this.board.drawn.length;
    for (const v of this.vents) {
      if (drawn !== this.shapes) v.moved = 0;
      const was = this.isOn(v);
      const before = this.signs(v);
      if (running || this.flows(v)) v.age++;
      const on = this.isOn(v);
      if (on && !was) this.count.spouts++;
      if (was && !on) {
        if (v.moving) v.moved++;
        v.moving = false;
      }
      if (!before && this.signs(v)) this.count.rumbles++;
      if (running && !on && this.steps % LOOK === 0) v.loaded = this.isUnder(v);
    }
    this.shapes = drawn;
  }

  /** Whether the next jet will get hold of anything, going by where things are now. */
  private isUnder(v: Vent): boolean {
    const { free, met } = v;
    // What the painter goes by stays as the last jet left it.
    [v.free, v.met] = [[...free], [...met]];
    const found = this.cast(v, v.high).some(({ fixture }) => fixture.getBody().isDynamic());
    [v.free, v.met] = [free, met];
    return found;
  }

  /** For free play: go on from another board on which the same vents are. `heir` stands in for one that was turned or stretched. */
  adopt(old: Geysers, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    this.steps = old.steps;
    Object.assign(this.count, old.count);
    for (const v of this.vents) {
      const was = old.vents.find((o) => heir(o.body) === v.body);
      if (was) v.age = was.age;
    }
    for (const f of old.runaways) {
      const fox = this.board.yard?.foxes.find((x) => x.body === twin(f.body));
      if (fox) this.runaways.push(fox);
    }
  }
}

/** How far it gets before something that is nailed down stops it, for showing that ahead of time. */
export function plannedReach(v: Vent, { world, oneways }: Pick<Board, 'world' | 'oneways'>): number[] {
  const [dx, dy] = v.dir;
  return v.from.map(([x, y]) => {
    let near = v.high;
    world.rayCast(new Vec2(x, y), new Vec2(x + dx * v.high, y + dy * v.high), (f, _at, _n, fraction) => {
      const body = f.getBody();
      if (f.isSensor() || !body.isStatic() || body === v.body || oneways?.isOpenTo(body, v.dir)) return -1;
      near = fraction * v.high;
      return fraction;
    });
    return near;
  });
}

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;
const WAYS = ['up', 'up to the left', 'to the left', 'down to the left', 'down', 'down to the right', 'to the right', 'up to the right'];

/** What a screen reader is told about them. */
export function describeGeysers({ vents }: Geysers): string {
  const each = vents.map(({ def }) => {
    const { every, first, lasts } = beatOf(def.geyser!);
    const way = WAYS[((Math.round((def.angle ?? 0) / 45) % 8) + 8) % 8];
    const when = first === every ? `every ${secs(every)}` : `after ${secs(first)}, and then every ${secs(every)}`;
    return `${when} for ${secs(lasts)}, ${def.geyser!.high} metres ${way}`;
  });
  return `${each.length === 1 ? 'There is a geyser' : `There are ${each.length} geysers`}: hot water shoots out ${each.join('; ')}. It carries along whatever is in its way.`;
}

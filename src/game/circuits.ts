import { BoxShape, CircleShape, Distance, Transform, Vec2 } from 'planck';
import type { Body, Shape } from 'planck';
import type { Belts } from './belts';
import type { DrawnShape, PieceInstance } from './engine';
import type { Gates } from './gates';
import type { Gears } from './gears';
import { DEG, dist, lerp, segmentHitsRect } from './geometry';
import type { Honey } from './honey';
import type { Levers } from './levers';
import type { Magnets } from './magnets';
import type { Mills } from './mills';
import { clipToRect, type Pond } from './pond';
import { HALF, bodiesOf } from './stroke';
import type { PieceDef, Vec } from './types';
import type { Yard } from './yard';

/**
 * Circuits: batteries, light bulbs, copper ink and whatever else needs power. The engine calls `after` behind every
 * physics step; levels without any of it never create a Circuits at all.
 *
 * The rules, so that a player can plan around them:
 *  - There is no way back to the battery to think of. Whatever touches is joined up, and everything joined to a battery has power.
 *  - Copper ink and metal pieces pass it on. Bulbs, fans, magnets, mills, motors, belts and gates use it up: it goes no further than them.
 *    Nothing else conducts, and nobody gets hurt.
 *  - Water shorts it out. While any of the copper, the metal, the bulbs or the batteries that are joined up is in the water, none of it
 *    has power. The other machines are watertight, and mud makes no difference.
 *  - Things that settle bounce a little. So power is only gone once the contact has been broken for GRACE.
 *  - A gate also takes power where it stands when it is shut, or it would switch itself off by opening. In the same way a mill takes
 *    it anywhere that its sails come. A motor also takes it from whatever is on it.
 */

/** Power holds this long without contact (s). */
const GRACE = 0.25;
/** A spark jumps a gap as small as this (m). A line has to stop a little short of what it is drawn up against. */
export const SPARK = 0.15;
/** What has been switched on or off keeps the board from settling for this long (s), so that the news gets round. */
const STIR = 0.1;

/** Fans, magnets, mills, motors, belts and gates as their own parts of the engine know them. `off` as long as they need power and have none. */
interface Machine {
  def: PieceDef;
  body: Body;
  off?: boolean;
}

interface Node {
  body: Body;
  /** What it is, unless it was drawn. */
  piece?: PieceInstance;
  /** Drawn in copper: its line, in the frame of the body. */
  line?: Vec[];
  battery: boolean;
  /** Passes power on. */
  carries: boolean;
  /** In the world, where it is in the water. */
  wet: Vec | null;
  joined: Array<{ to: Node; at: Vec }>;
  seen: boolean;
}

interface Charge {
  /** By the clock of this file: when it last had contact. */
  at: number;
  /** Where the power comes in, in the frame of the body. */
  from: Vec;
}

/** What Circuits needs of the game. */
interface Board {
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly yard: Yard | null;
  readonly magnets: Magnets | null;
  readonly mills: Mills | null;
  readonly gears: Gears | null;
  readonly belts: Belts | null;
  readonly gates: Gates | null;
  readonly pond: Pond | null;
  readonly honey: Honey | null;
  /** Comes about later than the circuits. */
  readonly levers?: Levers | null;
}

/** Whether a piece has anything to do with power. Metal only matters where there is something that does. */
export const isElectric = (def: PieceDef): boolean => Boolean(def.battery || def.bulb || def.wired);

export class Circuits {
  /** Seconds of simulation. */
  time = 0;
  /** How often something was switched on or off, and how often water got at a circuit, for the sounds. */
  readonly count = { powerUps: 0, powerDowns: 0, shorts: 0 };
  /** Where water is keeping a battery from doing its work, for the painter. */
  shorted: Vec[] = [];
  /** Where power goes from one thing to the next, for the painter. */
  contacts: Vec[] = [];

  private readonly charged = new Map<Body, Charge>();
  /** What had power after the last step. */
  private readonly on = new Set<Body>();
  private readonly machines: Machine[];
  /** The places where gates and mills take power, wherever they are themselves. */
  private readonly sockets: Array<{ of: Machine; shape: Shape; at: Transform }>;
  private stirredAt = -Infinity;
  /** A line was begun on top of something that conducts and hasn't come out of it yet: where the pointer is. */
  private inside: Vec | null = null;

  constructor(
    private readonly board: Board,
    private readonly clear: (at: Vec) => boolean,
  ) {
    const { yard, magnets, mills, gears, belts, gates } = board;
    const all: Machine[] = [...(yard?.winds ?? []), ...(magnets?.magnets ?? []), ...(mills?.mills ?? []), ...(gears?.hubs.filter((h) => h.speed) ?? []), ...(belts?.belts ?? []), ...(gates?.gates ?? [])];
    this.machines = all.filter((m) => m.def.wired);
    this.sockets = this.machines.flatMap((of) => {
      const { gate, shape, x, y, angle = 0 } = of.def;
      const place = gate && shape.kind === 'box' ? new BoxShape(shape.w / 2, shape.h / 2) : shape.kind === 'mill' ? new CircleShape(shape.r) : null;
      return place ? { of, shape: place, at: new Transform(new Vec2(x, y), angle * DEG) } : [];
    });
    this.look();
  }

  // --------------------------------------------------------------- asking

  /** Has this power right now? */
  isLive(body: Body): boolean {
    const c = this.charged.get(body);
    return c !== undefined && this.time - c.at <= GRACE;
  }

  /** Where power comes into something that has it, in its own frame. */
  entryOf(body: Body): Vec | null {
    return this.isLive(body) ? this.charged.get(body)!.from : null;
  }

  /** The bulbs that are on. */
  get shining(): PieceInstance[] {
    return this.board.pieces.filter((p) => p.def.bulb && p.body.isActive() && this.isLive(p.body));
  }

  /** True if power is getting anywhere, so that there is a current to be seen. */
  get flowing(): boolean {
    return this.contacts.length > 0;
  }

  /** True while something has just been switched on or off, or is about to be. */
  get busy(): boolean {
    if (this.time - this.stirredAt < STIR) return true;
    for (const { at } of this.charged.values()) if (at < this.time && this.time - at <= GRACE) return true;
    return false;
  }

  // -------------------------------------------------------------- drawing

  /** Begin a line of copper at p, which may be on top of something it can join up with. */
  begin(p: Vec): boolean {
    this.inside = null;
    if (this.clear(p)) return true;
    if (this.conductsAt(p)) this.inside = p;
    return this.waiting;
  }

  /** Is there something here that a line of copper could join up with? */
  conductsAt([x, y]: Vec): boolean {
    const probes = [[x, y], [x + HALF, y], [x - HALF, y], [x, y + HALF], [x, y - HALF]].map(([px, py]) => new Vec2(px, py));
    return this.nodes().some(({ body }) => {
      for (let f = body.getFixtureList(); f; f = f.getNext()) if (probes.some((q) => f.testPoint(q))) return true;
      return false;
    });
  }

  get waiting(): boolean {
    return this.inside !== null;
  }

  /** The pointer has moved to p. Once that takes it out into the open, this is where the line starts. */
  leave(p: Vec): [Vec] | null {
    const from = this.inside;
    if (!from) return null;
    const n = Math.ceil(dist(from, p) / 0.03);
    for (let i = 1; i <= n; i++) {
      const at = lerp(from, p, i / n);
      if (!this.clear(at)) continue;
      this.inside = null;
      return [at];
    }
    this.inside = p;
    return null;
  }

  cancel(): void {
    this.inside = null;
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. */
  after(dt: number): void {
    this.time += dt;
    this.update(this.nodes(), (all) => this.meet(all));
  }

  /** The same for a board that stands still: the engine hasn't worked out yet what touches what. */
  look(): void {
    this.update(this.nodes(), (all) => {
      all.forEach((a, i) => {
        for (const b of all.slice(i + 1)) if (a.carries || b.carries) this.join(a, b, nearest(a.body, b.body));
      });
    });
  }

  /** Free play goes on with another board, where `twin` stands in for a body of this one. */
  adopt(old: Circuits, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.stirredAt = old.stirredAt;
    this.charged.clear();
    for (const [body, charge] of old.charged) {
      const here = twin(body);
      if (here) this.charged.set(here, { ...charge });
    }
    this.on.clear();
    this.look();
    Object.assign(this.count, old.count);
  }

  /** Everything on the board that power can get to, batteries first. */
  private nodes(): Node[] {
    const all: Node[] = [];
    const add = (body: Body, more: Partial<Node>) => all.push({ body, battery: false, carries: true, wet: null, joined: [], seen: false, ...more });
    for (const piece of this.board.pieces) {
      const { def, body } = piece;
      if (!body.isActive() || !(isElectric(def) || def.metal || def.key)) continue;
      const battery = Boolean(def.battery);
      add(body, { piece, battery, carries: battery || Boolean(def.metal || def.key) });
    }
    all.sort((a, b) => Number(b.battery) - Number(a.battery));
    for (const d of this.board.drawn) if (d.ink === 'copper' && !d.gone) for (const body of bodiesOf(d)) if (body.isActive()) add(body, { line: d.points });
    return all;
  }

  /** Join up what touches, by the contacts that the engine has found. */
  private meet(all: Node[]): void {
    const known = new Map(all.map((n) => [n.body, n]));
    for (const a of all) {
      if (!a.carries) continue;
      const met = new Set<Node>();
      for (let e = a.body.getContactList(); e; e = e.next ?? null) {
        const b = e.other && known.get(e.other);
        // Two that both pass it on come up twice.
        if (!b || met.has(b) || a.joined.some((j) => j.to === b)) continue;
        const { contact } = e;
        const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
        const spot = contact.isTouching() ? contact.getWorldManifold(null)?.points[0] : undefined;
        const at: Vec | null = spot ? [spot.x, spot.y] : between(fa.getShape(), fa.getBody().getTransform(), fb.getShape(), fb.getBody().getTransform());
        if (!at) continue;
        met.add(b);
        this.join(a, b, at);
      }
      // Two things on the same honey are held together by that alone.
      if (this.board.honey) {
        for (const b of all) if (b !== a && !a.joined.some((j) => j.to === b) && this.board.honey.touches(a.body, b.body)) this.join(a, b, nearest(a.body, b.body, Infinity));
      }
    }
    // The engine has no contacts between things that are both nailed down.
    const nailed = all.filter((n) => !n.body.isDynamic());
    for (const a of nailed) if (a.carries) for (const b of nailed) if (b !== a) this.join(a, b, nearest(a.body, b.body));
  }

  private join(a: Node, b: Node, at: Vec | null): void {
    if (!at || a.joined.some((j) => j.to === b)) return;
    a.joined.push({ to: b, at });
    b.joined.push({ to: a, at });
  }

  private update(all: Node[], meet: (all: Node[]) => void): void {
    meet(all);
    for (const { of, shape, at } of this.sockets) {
      const node = all.find((n) => n.body === of.body);
      if (node) for (const n of all) if (n.carries) this.join(n, node, nearest(n.body, { shape, at }));
    }
    for (const [a, b, spot] of this.board.gears?.links ?? []) {
      const [from, to] = [all.find((n) => n.body === a), all.find((n) => n.body === b)];
      if (from && to && (from.carries || to.carries)) this.join(from, to, spot);
    }
    for (const n of all) if (this.board.pond && !this.machines.some((m) => m.body === n.body)) n.wet = this.wetSpot(n);

    const trouble = this.shorted.length;
    this.shorted = [];
    this.contacts = [];
    for (const battery of all) if (battery.battery && !battery.seen) this.flow(battery);

    if (this.shorted.length && !trouble) this.count.shorts++;
    let [ups, downs] = [0, 0];
    for (const { body, piece } of all) {
      const live = this.isLive(body);
      if (live === this.on.has(body)) continue;
      live ? this.on.add(body) : this.on.delete(body);
      this.stirredAt = this.time;
      if (piece && !piece.def.battery && !piece.def.metal && !piece.def.key) live ? ups++ : downs++;
    }
    if (ups) this.count.powerUps++;
    if (downs) this.count.powerDowns++;
    for (const m of this.machines) this.work(m, this.isLive(m.body) && !this.board.levers?.stops(m.body));
  }

  /** Everything that is joined to this battery, however many steps away, has power. Unless any of it is wet. */
  private flow(battery: Node): void {
    const found: Node[] = [battery];
    const from = new Map<Node, Vec>([[battery, [battery.body.getPosition().x, battery.body.getPosition().y]]]);
    battery.seen = true;
    for (const n of found) {
      if (!n.carries) continue;
      for (const { to, at } of n.joined) {
        if (to.seen) continue;
        // Something that uses power can get it from more than one side.
        if (to.carries) to.seen = true;
        if (from.has(to)) continue;
        from.set(to, at);
        found.push(to);
      }
    }
    const wet = found.flatMap((n) => (n.wet ? [n.wet] : []));
    if (wet.length) {
      this.shorted.push(...wet);
      return;
    }
    if (found.length > 1) this.contacts.push(...found.slice(1).map((n) => from.get(n)!));
    for (const n of found) {
      const l = n.body.getLocalPoint(new Vec2(...from.get(n)!));
      this.charged.set(n.body, { at: this.time, from: [l.x, l.y] });
    }
  }

  /** Where this is in the water. A line only counts where there is ink, and what is dry inside a boat is dry. */
  private wetSpot({ body, piece, line }: Node): Vec | null {
    const { pond } = this.board;
    if (body.isDynamic() && !pond!.isWet(body)) return null;
    const world = (points: Vec[]) => points.map(([x, y]): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    });
    if (line) {
      const at = world(line);
      for (const r of pond!.water) {
        const deep = { x: r.x - HALF, y: r.y - HALF, w: r.w + 2 * HALF, h: r.h + 2 * HALF };
        for (let i = 0; i < at.length; i++) if (segmentHitsRect(at[Math.max(0, i - 1)], at[i], deep)) return lowest(at);
      }
      return null;
    }
    const { shape } = piece!.def;
    if (body.isDynamic() || shape.kind !== 'box') return world([[0, 0]])[0];
    const outline = world([[-shape.w / 2, -shape.h / 2], [shape.w / 2, -shape.h / 2], [shape.w / 2, shape.h / 2], [-shape.w / 2, shape.h / 2]]);
    return pond!.water.some((r) => clipToRect(outline, r).length > 0) ? lowest(outline) : null;
  }

  /** Switch a machine on or off. */
  private work(m: Machine, on: boolean): void {
    if (Boolean(m.off) === !on) return;
    m.off = !on;
    this.stirredAt = this.time;
    if (m.def.magnet) this.board.magnets!.stir();
  }
}

const lowest = (points: Vec[]): Vec => points.reduce((a, b) => (b[1] < a[1] ? b : a));

/** Halfway between two shapes, if they touch or a spark can jump from one to the other. */
function between(a: Shape, atA: Transform, b: Shape, atB: Transform, reach = SPARK): Vec | null {
  const input = new Distance.Input();
  const output = new Distance.Output();
  const cache = new Distance.Cache();
  cache.count = 0;
  input.proxyA.set(a, 0);
  input.proxyB.set(b, 0);
  input.transformA.set(atA);
  input.transformB.set(atB);
  // From the heart of a round one, as the engine can't tell the way to one that it overlaps.
  input.useRadii = false;
  Distance(output, cache, input);
  const { distance, pointA, pointB } = output;
  const [ra, rb] = [a.getRadius(), b.getRadius()];
  if (distance - ra - rb > reach) return null;
  return distance > 1e-6 ? lerp([pointA.x, pointA.y], [pointB.x, pointB.y], Math.min(1, (ra + Math.max(0, distance - ra - rb) / 2) / distance)) : [pointA.x, pointA.y];
}

/** The same for whole bodies, or a shape that has none. */
function nearest(a: Body, b: Body | { shape: Shape; at: Transform }, reach = SPARK): Vec | null {
  for (let f = a.getFixtureList(); f; f = f.getNext()) {
    if ('shape' in b) {
      const spot = between(f.getShape(), a.getTransform(), b.shape, b.at, reach);
      if (spot) return spot;
      continue;
    }
    const box = f.getAABB(0);
    for (let g = b.getFixtureList(); g; g = g.getNext()) {
      const { lowerBound: lo, upperBound: hi } = g.getAABB(0);
      if (lo.x > box.upperBound.x + reach || hi.x < box.lowerBound.x - reach || lo.y > box.upperBound.y + reach || hi.y < box.lowerBound.y - reach) continue;
      const spot = between(f.getShape(), a.getTransform(), g.getShape(), b.getTransform(), reach);
      if (spot) return spot;
    }
  }
  return null;
}

/** What a screen reader is told about them. */
export function describeCircuits(pieces: PieceDef[]): string {
  const count = (n: number, one: string, more: string) => (n === 0 ? [] : [n === 1 ? one : `${n} ${more}`]);
  const kinds: Array<[(p: PieceDef) => unknown, string, string]> = [
    [(p) => p.bulb, 'a light bulb', 'light bulbs'],
    [(p) => p.wired && p.wind, 'a fan', 'fans'],
    [(p) => p.wired && p.magnet, 'a magnet', 'magnets'],
    [(p) => p.wired && p.turn, 'a windmill', 'windmills'],
    [(p) => p.wired && p.hub, 'a motor', 'motors'],
    [(p) => p.wired && p.belt, 'a conveyor belt', 'conveyor belts'],
    [(p) => p.wired && p.gate, 'a gate', 'gates'],
  ];
  const users = kinds.flatMap(([is, one, more]) => count(pieces.filter(is).length, one, more));
  const list = users.length > 1 ? `${users.slice(0, -1).join(', ')} and ${users.at(-1)}` : users[0];
  const n = pieces.filter((p) => p.battery).length;
  const batteries = n === 0 ? 'There is no battery on the board' : n === 1 ? 'There is a battery on the board' : `There are ${n} batteries on the board`;
  return `${batteries}${list ? `, and ${list} that ${users.length > 1 || /^\d/.test(list) ? 'need' : 'needs'} power` : ''}. Copper ink and metal carry power to whatever they touch, unless they are in the water.`;
}

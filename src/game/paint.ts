import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, Fixture } from 'planck';
import type { Game, PieceInstance } from './engine';
import { DEG } from './geometry';
import { fallAt } from './planets';
import { bodiesOf } from './stroke';
import type { PieceDef, Rect, ShapeDef, Vec } from './types';

/**
 * Paint: pots that let a shower of it fall, and nests that only take one colour. The engine calls `after` following every physics step; levels
 * with neither never create a Paint at all.
 *
 * The rules, so that a player can plan around them:
 *  - Paint falls straight down from the pot, all across it, as far as the first solid thing under it. Wind doesn't bend it. It goes through one-way
 *    platforms the way they let things through, and through mud, but not into water, nor over the edge of an upside-down zone. It falls the way that
 *    everything falls at the pot: up in such a zone, and slanting while the board is tipped.
 *  - Whatever is loose takes the colour as soon as a drop gets to it: birds, eggs, crates, baskets, drawn lines. What is nailed down doesn't.
 *  - It is only colour. A painted thing weighs what it did, and a painted line does what its ink does. Paint puts out no fire and breaks no egg.
 *  - Yellow and blue make green, whichever comes first, and green stays green under either. In any other case the new colour covers the old.
 *    A shower only counts when something gets into it, so of two at once the one that it got into last.
 *  - Water washes it off, all of it: a pond, a flood, a geyser, a watering can. What is wet takes no paint.
 *  - A nest with a colour has a lid. It opens for what has that colour, and for whatever wants out. For all else it is a roof to roll off.
 *    What is in there without its colour, because it was there from the start or has been washed, doesn't count as being in it.
 *  - A thing keeps its colour through burrows and mushrooms, and when it is cut, snapped or hatched.
 */

/** What each colour is called, from number 1 up. Links and levels only have the numbers. */
export const DYES = ['red', 'yellow', 'blue', 'green'];
export const dyeName = (colour: number): string => DYES[colour - 1];
/** And the mark it has everywhere, as nobody should need to see the colours. The one of green is those of yellow and blue together. */
export const MARKS = ['star', 'spot', 'ring', 'spot in a ring'];
export const markName = (colour: number): string => MARKS[colour - 1];
const [YELLOW, BLUE, GREEN] = [2, 3, 4];

/** What becomes of a thing that has this colour already and gets that one. */
export function mix(was: number | undefined, more: number): number {
  const half = (c: number | undefined) => c === YELLOW || c === BLUE;
  return half(more) && (was === GREEN || (half(was) && was !== more)) ? GREEN : more;
}

/** All the colours that a thing on this board can get, out of a pot or by mixing. */
export function coloursOn(pieces: readonly PieceDef[]): number[] {
  const all = new Set(pieces.flatMap((p) => p.dye ?? []));
  if (all.has(YELLOW) && all.has(BLUE)) all.add(GREEN);
  return [...all].sort();
}

/** Paint is felt along rays this far apart (m). */
const RAY_GAP = 0.1;
/** Longer than any board is wide or high (m). */
const FAR = 200;
/** How steep the lid is, how much higher than the rim that may make it (m), and how far off the middle its ridge is, so that nothing is left balancing on it. */
const PITCH = 0.36;
const LID_MOST = 0.6;
const RIDGE = 0.06;
export const LID = 'lid';
/** How long the splash can be seen when something takes a colour, and a nest that says no (s). */
export const SPLASH_TIME = 0.45;
export const SHAKE_TIME = 0.8;
/** The lid opens and shuts by this much a step. */
const SWING = 0.12;
/** A nest says no at most this often (s). */
const NO_GAP = 0.8;

export interface Pot {
  def: PieceDef;
  body: Body;
  colour: number;
  /** Which way it falls, as a unit vector. */
  dir: Vec;
  /** Half of how wide the shower is. */
  half: number;
  /** For each ray: where it leaves the pot, how far it gets from there, and whether something stopped it. */
  from: Vec[];
  far: number[];
  met: boolean[];
  /** What stands in the shower and has had its share. */
  under: Set<Body>;
}

export interface Nest {
  piece: PieceInstance;
  body: Body;
  colour: number;
  /** What is up against its lid, and whether that is on its way through. */
  met: Map<Body, boolean>;
  /** How far the lid is open, 0..1. Only for show: to what may come in it is no obstacle from the start. */
  ajar: number;
  /** `Paint.time` when it last said no. */
  refusedAt: number;
}

export interface Stain {
  colour: number;
  /** `Paint.time` when it got it, and where the paint first met it, in its own frame. */
  at: number;
  spot: Vec;
}

type Cup = Extract<ShapeDef, { kind: 'cup' }>;

/** The lid of a nest: a low gable from rim to rim, in the frame of the nest. */
export function lidOf({ w, h }: Pick<Cup, 'w' | 'h'>): [Vec, Vec, Vec] {
  return [[-w / 2, h / 2], [w / 2, h / 2], [RIDGE * Math.min(1, w), h / 2 + Math.min(LID_MOST, (PITCH * w) / 2)]];
}

export function shapeLid(body: Body, s: Cup, mat: { friction: number; restitution: number }): void {
  body.createFixture({ shape: new PolygonShape(lidOf(s).map(([x, y]) => new Vec2(x, y))), friction: mat.friction, restitution: mat.restitution, density: 0, userData: LID });
}

const isNest = (def: PieceDef): boolean => Boolean(def.takes) && def.shape.kind === 'cup' && !def.metal;
export const isPainty = (def: PieceDef): boolean => Boolean(def.dye) || isNest(def);
/** What a shower leaves its colour on. */
export const canBePainted = (def: PieceDef): boolean => !def.fixed && !def.gate && def.shape.kind !== 'star' && def.shape.kind !== 'mill';

export class Paint {
  readonly pots: Pot[] = [];
  readonly nests: Nest[] = [];
  /** What has which colour. */
  readonly stains = new Map<Body, Stain>();
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { painted: 0, washed: 0, refused: 0 };

  constructor(private readonly game: Game) {
    for (const piece of game.pieces) {
      const { def, body } = piece;
      if (def.dye) this.pots.push({ def, body, colour: def.dye, dir: [0, -1], half: 0, from: [], far: [], met: [], under: new Set() });
      if (isNest(def)) this.nests.push({ piece, body, colour: def.takes!, met: new Map(), ajar: 0, refusedAt: -Infinity });
    }
    if (this.nests.length) game.world.on('pre-solve', (c) => this.meet(c));
  }

  // --------------------------------------------------------------- asking

  colourOf(body: Body): number | undefined {
    return this.stains.get(body)?.colour;
  }

  /** Is one of these two a nest that the other doesn't count as being in? */
  refuses(a: Body | undefined, b: Body): boolean {
    return this.nests.some((n) => (n.body === a && this.colourOf(b) !== n.colour) || (n.body === b && a !== undefined && this.colourOf(a) !== n.colour));
  }

  /** True while there is something new to be seen: a splash, or a lid on the move. */
  get stirring(): boolean {
    for (const s of this.stains.values()) if (this.time - s.at < SPLASH_TIME) return true;
    return this.nests.some((n) => this.time - n.refusedAt < SHAKE_TIME || n.ajar !== Number(isOpen(n)));
  }

  // ------------------------------------------------------------- the shower

  /** See how far the paint falls now, for the painter and before anything has moved. */
  look(): void {
    for (const p of this.pots) this.cast(p);
  }

  /** After a physics step. */
  after(dt: number): void {
    this.time += dt;
    const { pond, geysers } = this.game;
    if (pond || geysers) for (const body of [...this.stains.keys()]) if (this.isWet(body)) this.wash(body);
    for (const p of this.pots) {
      const hit = new Set<Body>();
      this.cast(p, (f, at) => {
        const body = f.getBody();
        // Once is enough, or what stands in two showers would never make up its mind.
        if (body.isStatic() || hit.has(body) || (!p.under.has(body) && !this.take(body, p.colour, at))) return;
        hit.add(body);
      });
      p.under = hit;
    }
    for (const n of this.nests) this.mind(n);
  }

  private isWet(body: Body): boolean {
    return Boolean(this.game.pond?.isWet(body) || this.game.geysers?.wets(body));
  }

  /** Water has got to this. */
  wash(body: Body): void {
    if (!this.stains.delete(body)) return;
    this.count.washed++;
    for (const p of this.pots) p.under.delete(body);
  }

  /** Whether it is one to paint, and dry. A bubble keeps off paint as it does water. */
  private take(body: Body, colour: number, [x, y]: Vec): boolean {
    if (this.isWet(body) || this.game.bubbles?.holds(body)) return false;
    const { pieces, drawn } = this.game;
    const piece = pieces.find((p) => p.body === body);
    if (piece ? !canBePainted(piece.def) : !drawn.some((d) => !d.gone && bodiesOf(d).includes(body))) return false;
    const was = this.colourOf(body);
    const now = mix(was, colour);
    if (now === was) return true;
    const spot = body.getLocalPoint(new Vec2(x, y));
    this.stains.set(body, { colour: now, at: this.time, spot: [spot.x, spot.y] });
    this.count.painted++;
    // It may be lying on a lid that opens for it now.
    if (this.nests.some((n) => n.met.has(body))) body.setAwake(true);
    return true;
  }

  /** Follow the paint along its rays, and note where each ends. */
  private cast(p: Pot, hit?: (f: Fixture, at: Vec) => void): void {
    const { game } = this;
    const { world, oneways } = game;
    if (p.def.shape.kind !== 'box') return;
    const { w, h } = p.def.shape;
    const { x, y } = p.body.getPosition();
    // A pot near a planet pours onto that. The paint goes straight on from there.
    const g = fallAt(world, x, y);
    const size = Math.hypot(g.x, g.y) || 1;
    const zones = game.upside?.zones ?? [];
    const flips = zones.some((z) => isIn(z, [x, y]));
    const way = flips ? -1 : 1;
    const [dx, dy]: Vec = (p.dir = [(g.x / size) * way, (g.y / size) * way]);
    // The pot itself may be turned. In its own frame that is so far across and along.
    const a = p.body.getAngle();
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [lx, ly] = [dx * c + dy * s, dy * c - dx * s];
    p.half = (Math.abs(ly) * w + Math.abs(lx) * h) / 2;
    const n = Math.max(3, Math.round((2 * p.half) / RAY_GAP));
    p.from.length = p.far.length = p.met.length = n;
    for (let i = 0; i < n; i++) {
      const off = -p.half + ((i + 0.5) * 2 * p.half) / n;
      // Where the ray leaves the pot: at whichever of its sides it gets to first.
      const [ox, oy] = [-ly * off, lx * off];
      const out = Math.min(lx ? ((Math.sign(lx) * w) / 2 - ox) / lx : Infinity, ly ? ((Math.sign(ly) * h) / 2 - oy) / ly : Infinity);
      const from: Vec = [x - dy * off + dx * out, y + dx * off + dy * out];
      let far = FAR;
      for (const r of game.pond?.water ?? []) far = Math.min(far, entry(r, from, p.dir));
      if (!flips) for (const z of zones) far = Math.min(far, entry(z, from, p.dir));
      else far = Math.min(far, exit(zones, from, p.dir));
      const found: Fixture[] = [];
      if (far > 0) {
        let near = 1;
        world.rayCast(new Vec2(from[0], from[1]), new Vec2(from[0] + dx * far, from[1] + dy * far), (f, _at, _n, fraction) => {
          if (f.isSensor() || f.getBody() === p.body || oneways?.isOpenTo(f.getBody(), p.dir)) return -1;
          [found[0], near] = [f, fraction];
          return fraction;
        });
        far *= near;
      }
      p.from[i] = from;
      p.far[i] = far;
      p.met[i] = far < FAR;
      if (found.length && hit) hit(found[0], [from[0] + dx * far, from[1] + dy * far]);
    }
  }

  // ---------------------------------------------------------------- the lids

  /** Whether a lid is there for what is up against it. That can turn to yes at any time, but back to no only once they have parted. */
  private meet(c: Contact): void {
    const [a, b] = [c.getFixtureA(), c.getFixtureB()];
    const lid = a.getUserData() === LID ? a : b.getUserData() === LID ? b : null;
    if (!lid) return;
    const nest = this.nests.find((n) => n.body === lid.getBody());
    if (!nest) return;
    const other = (lid === a ? b : a).getBody();
    let through = nest.met.get(other);
    if (!through) {
      through = this.colourOf(other) === nest.colour || isInside(nest, other);
      if (through !== nest.met.get(other)) nest.met.set(other, through);
      if (!through && this.time - nest.refusedAt > NO_GAP && !this.tried.has(other)) {
        nest.refusedAt = this.time;
        this.count.refused++;
      }
      if (!through) this.tried.add(other);
    }
    if (through) c.setEnabled(false);
  }
  /** What has been told no, and is still there. */
  private readonly tried = new Set<Body>();

  /** Forget about what has gone from the lid, and move it. */
  private mind(n: Nest): void {
    if (n.met.size) {
      const near = new Set<Body>();
      for (let e = n.body.getContactList(); e; e = e.next ?? null) if (e.other && e.contact.isTouching() && [e.contact.getFixtureA(), e.contact.getFixtureB()].some((f) => f.getUserData() === LID)) near.add(e.other);
      for (const other of n.met.keys()) {
        if (near.has(other)) continue;
        n.met.delete(other);
        this.tried.delete(other);
      }
    }
    const to = Number(isOpen(n));
    if (n.ajar !== to) n.ajar = to > n.ajar ? Math.min(to, n.ajar + SWING) : Math.max(to, n.ajar - SWING);
  }

  // ------------------------------------------------------------------ others

  /** Something has come off this: half a line, or half a plank. It has the same colour. */
  parted(from: Body, to: Body): void {
    const s = this.stains.get(from);
    if (s) this.stains.set(to, { ...s });
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. */
  adopt(from: unknown, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    const old = from as Paint;
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const [body, s] of old.stains) if (heir(body)) this.stains.set(heir(body)!, s);
    for (const was of old.pots) {
      const p = this.pots.find((q) => q.body === heir(was.body));
      for (const body of was.under) if (heir(body)) p?.under.add(heir(body)!);
    }
    for (const was of old.nests) {
      const n = this.nests.find((m) => m.body === heir(was.body));
      if (!n) continue;
      Object.assign(n, { ajar: was.ajar, refusedAt: was.refusedAt });
      for (const [body, through] of was.met) if (heir(body)) n.met.set(heir(body)!, through);
    }
    this.look();
  }
}

/** Something is on its way in or out. */
export function isOpen({ met }: Nest): boolean {
  for (const through of met.values()) if (through) return true;
  return false;
}

function isInside({ body, piece }: Nest, other: Body): boolean {
  if (piece.def.shape.kind !== 'cup') return false;
  const { w, h } = piece.def.shape;
  const p = body.getLocalPoint(other.getWorldCenter());
  return Math.abs(p.x) < w / 2 && Math.abs(p.y) < h / 2;
}

const isIn = (r: Rect, [x, y]: Vec) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

/** The stretch of a ray that is in a rectangle, as from where to where. Null if it misses it. */
function stretch(r: Rect, [x, y]: Vec, [dx, dy]: Vec): Vec | null {
  let [t0, t1] = [-Infinity, Infinity];
  for (const [o, d, lo, hi] of [[x, dx, r.x, r.x + r.w], [y, dy, r.y, r.y + r.h]]) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return null;
      continue;
    }
    const [a, b] = [(lo - o) / d, (hi - o) / d];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1 ? [t0, t1] : null;
}

/** How far it is to there: nothing if the ray starts in it, and for ever if it never gets there. */
function entry(r: Rect, from: Vec, dir: Vec): number {
  const s = stretch(r, from, dir);
  return !s || s[1] <= 0 ? FAR : Math.max(0, s[0]);
}

/** How far it is out of all of these, which may lie next to each other. */
function exit(zones: Rect[], from: Vec, dir: Vec): number {
  let far = 0;
  for (let again = true; again; ) {
    again = false;
    for (const z of zones) {
      const s = stretch(z, from, dir);
      if (s && s[0] <= far + 1e-6 && s[1] > far + 1e-6) [far, again] = [s[1], true];
    }
  }
  return far;
}

/** What a screen reader is told about them. */
export function describePaint({ pots, nests }: Paint): string {
  const list = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
  const said: string[] = [];
  if (pots.length) {
    said.push(`${pots.length === 1 ? 'There is a pot of' : 'There are pots of'} ${list(pots.map((p) => `${dyeName(p.colour)} paint, marked with a ${markName(p.colour)}`))}. Paint falls straight down and colours the first thing in its way, unless that is nailed down.`);
    if (coloursOn(pots.map((p) => p.def)).includes(GREEN) && !pots.some((p) => p.colour === GREEN)) said.push('Yellow and blue make green.');
  }
  if (nests.length) said.push(`${nests.length === 1 ? 'There is a nest' : 'There are nests'} with a lid that only opens for ${list([...new Set(nests.map((n) => dyeName(n.colour)))])}${nests.length === 1 ? '' : ', each for its own colour'}.`);
  return said.join(' ');
}

/** For the painter: how a pot lies, turned so that its sieve is on the side the paint falls from. */
export function lieOf({ body, dir }: Pot): number {
  const a = body.getAngle();
  // Its underside, unless it is its top that looks down.
  return Math.sin(a) * dir[0] - Math.cos(a) * dir[1] < -1e-6 ? a + 180 * DEG : a;
}

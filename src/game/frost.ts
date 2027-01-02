import { AABB, BoxShape, Vec2, testOverlap } from 'planck';
import type { Body, Contact, MassData } from 'planck';
import type { Game } from './engine';
import { INK_CHOICES } from './inks';
import { heldTo, undoJoint } from './joints';
import type { Part } from './parts';
import type { Rect, Vec } from './types';
import { halt, massOf, meets, wakeAround } from './whistle';

/**
 * Frost. The engine makes one only on levels with `frosts`, which is how many times a pond can be frozen.
 *
 * The rules, so that a player can plan around them:
 *  - A tap on water freezes that pond, all of it, for LASTS seconds: every bit of water that touches the bit that was tapped. High water is
 *    a pond like any other, and so long as it is frozen it doesn't rise. It makes up for none of that time afterwards.
 *  - The ice is solid all the way down, level with the water as it was, and as slippery as ice ink. Nothing can be drawn in it.
 *  - Whatever is in the water at that moment, be it by a toe, is held fast where it is, as deep as it sat and as firm as a wall: a bale that
 *    floats is a step, and a boat a pier. A hen is held like anything else, and comes to no harm by it. What is dry inside a boat is free
 *    to get out.
 *  - When it thaws, everything is water again: what was held floats or sinks from rest, and what stood on the ice falls in. A rope that
 *    was tied to the ice comes loose.
 *  - A tap on the ice thaws it early, and costs nothing.
 *  - A frost sets the board going, as a first shape does. Not where it is held for the player, with pins or a piece to put somewhere.
 *  - The clock stands still when the attempt is over, and nothing thaws after that.
 *  - Frost comes quietly: no sleeping dog hears it. Nothing melts the ice before its time, fire included.
 *  - Mud is no water, and doesn't freeze.
 */

/** How long a pond stays frozen (s). */
export const LASTS = 4;
/** For this long before it thaws (s) it says so. */
export const LAST_CALL = 0.8;
/** How long the floes can be seen after a thaw (s). */
export const FLOES = 0.6;
/** What is less far in the water than this (m) is not held, but nudged out. */
const TOE = 0.02;
/** A tap this far above the surface (m) is still meant for the pond. */
const ABOVE = 0.25;

const STEPS = 60;
const ICE = INK_CHOICES.ice;

/** What a body weighed, if that was not what its outline alone would make it (see whistle.ts). */
type Weight = { was: MassData; plain: number } | null;

export interface Sheet {
  /** The water it is made of, as it was at that moment. */
  rects: Rect[];
  /** When it thaws by itself, by the steps of `Frost`. */
  until: number;
  /** The ice itself. It is made in the step after the tap, when it is known for sure what is wet. */
  body: Body | null;
  /** What is frozen in. */
  readonly held: Map<Body, Weight>;
  /** What was in there dry, inside a boat: the ice lets it be until it has got out. */
  readonly inside: Set<Body>;
}

export class Frost implements Part {
  /** How many are left. */
  left: number;
  /** The ponds that are frozen now. */
  readonly sheets: Sheet[] = [];
  /** What has thawed lately, and when by `time`, for the painter. */
  readonly floes: Array<{ rects: Rect[]; at: number }> = [];
  /** Steps of the attempt, and steps of simulation, which runs on after the attempt is over. */
  steps = 0;
  time = 0;
  /** A tidy place for the last pond that was frozen or thawed: a tap anywhere on it comes to the same. */
  spot: Vec | null = null;
  /** For the painter only: the player has the frost in hand, and is shown what it would work on. */
  aiming = false;
  /** What has happened so far that can be heard: numbers that only go up (see gameSounds.ts). */
  readonly count = { freezes: 0, thaws: 0 };

  /** Every body of ice, and the pond it is. */
  private readonly ice = new Map<Body, Sheet>();
  /** Whatever is frozen in, of all ponds. */
  private readonly still = new Set<Body>();

  constructor(
    protected readonly game: Game,
    total: number,
  ) {
    this.left = total;
    const { world, pond, yard, gates } = game;
    if (pond) pond.ice = this;
    // Neither of them can be pushed, so the physics engine would let them through each other.
    if (yard) {
      const other = yard.halted;
      yard.halted = (fox, dir) => other?.(fox, dir) ?? this.inFrontOf(fox, dir);
    }
    if (gates) {
      const others = gates.still;
      const all = new Set<Body>();
      // Gates only ask whether something is in it.
      all.has = (body) => this.still.has(body) || this.ice.has(body) || Boolean(others?.has(body));
      gates.still = all;
    }
    world.on('pre-solve', (c) => {
      if (this.ice.size && this.passes(c)) c.setEnabled(false);
    });
    world.on('end-contact', (c) => {
      if (this.ice.size) this.parted(c);
    });
  }

  // --------------------------------------------------------------- asking

  /** Seconds that this one has left. */
  leftOf(sheet: Sheet): number {
    return Math.max(0, sheet.until - this.steps) / STEPS;
  }

  /** The frozen pond at this place, if there is one. */
  sheetAt(at: Vec): Sheet | undefined {
    return this.sheets.find((s) => s.rects.some((r) => within(r, at)));
  }

  /** The water that would freeze at a tap here: all that hangs together. Null where there is none, or it is frozen already. */
  pondAt(at: Vec, but?: Sheet): Rect[] | null {
    const open = (this.game.pond?.water ?? []).filter((r) => r.h > 0 && !this.sheets.some((s) => s !== but && over(s, r)));
    const first = open.find((r) => within(r, at));
    if (!first) return null;
    const pond = [first];
    for (const r of pond) for (const o of open) if (!pond.includes(o) && touching(r, o)) pond.push(o);
    return pond;
  }

  /** Every pond that could be frozen now, for the painter. */
  get ponds(): Rect[][] {
    const all: Rect[][] = [];
    for (const r of this.game.pond?.water ?? []) {
      if (r.h <= 0 || this.sheets.some((s) => over(s, r)) || all.some((p) => p.includes(r))) continue;
      all.push(this.pondAt([r.x + r.w / 2, r.y + r.h / 2])!);
    }
    return all;
  }

  /** Is this water ice by now? The pond and the flood (pond.ts, flood.ts) ask at every step. */
  covers(water: Rect): boolean {
    return this.sheets.some((s) => s.body && over(s, water));
  }

  /** Is this frozen in? The pond (pond.ts) leaves such a thing as wet as it was. */
  holds(body: Body): boolean {
    return this.still.has(body);
  }

  /** What is frozen in right in front of this fox, facing that way. He gets a hen who is. */
  private inFrontOf(fox: Body, dir: 1 | -1): Body | null {
    for (const body of this.still) if (body.isActive() && meets(fox, body, 0.04 * dir)) return body;
    return null;
  }

  // ---------------------------------------------------------- the player

  /** Freeze the pond at this place, or thaw it if it is frozen. False if there is no water there, or none are left. */
  freeze(at: Vec): boolean {
    const { game } = this;
    const frozen = this.sheetAt(at);
    if (frozen) {
      this.spot = spotOn(frozen.rects.find((r) => within(r, at))!);
      this.thaw(frozen);
      return true;
    }
    // Where the board is held for the player, it is Let go that sets things going.
    if (this.left <= 0 || (game.status === 'ready' && (game.level.pins !== undefined || game.placing))) return false;
    const pond = this.pondAt(at);
    if (!pond) return false;
    this.spot = spotOn(pond.find((r) => within(r, at))!);
    this.left--;
    this.count.freezes++;
    // The rectangle that was tapped comes first.
    this.sheets.push({ rects: [...new Set([pond.find((r) => within(r, at))!, ...pond])].map((r) => ({ ...r })), until: this.steps + LASTS * STEPS, body: null, held: new Map(), inside: new Set() });
    return true;
  }

  // ----------------------------------------------------------- simulation

  /** Right before the physics step, after everybody else: whatever else has a hand in how things move has none in what is frozen in. */
  before(_dt: number, _running: boolean): void {
    for (const s of this.sheets) {
      if (!s.body) this.set(s);
      else this.mind(s);
      for (const body of s.held.keys()) {
        if (body.isKinematic()) halt(body);
        // Somebody else has let go of it meanwhile. If it is still in there, it is caught again at the next step.
        else this.forget(s, body);
      }
    }
  }

  after(_dt: number, running: boolean): void {
    this.time++;
    while (this.floes.length && this.time - this.floes[0].at > FLOES * STEPS) this.floes.shift();
    if (!running) return;
    this.steps++;
    for (const s of [...this.sheets]) if (this.steps >= s.until) this.thaw(s);
  }

  /** The water turns to ice: a block as big as the water, and whatever is in it stays where it is. */
  private set(s: Sheet): void {
    const { world, pond, honey } = this.game;
    // The water as it is now: a flood may have come up by a hair since the tap.
    s.rects = (this.pondAt(spotOn(s.rects[0]), s) ?? s.rects).map((r) => ({ ...r }));
    const body = world.createBody({ type: 'static' });
    for (const r of s.rects) {
      body.createFixture({ shape: new BoxShape(r.w / 2, r.h / 2, new Vec2(r.x + r.w / 2, r.y + r.h / 2)), friction: ICE.friction, restitution: ICE.restitution });
    }
    // Honey finds no hold on it.
    honey?.know(body, 'ice');
    s.body = body;
    this.ice.set(body, s);
    for (const r of s.rects) {
      for (const found of this.within(r)) {
        if (s.held.has(found) || s.inside.has(found)) continue;
        if (pond?.isWet(found)) this.hold(s, found);
        else s.inside.add(found);
      }
    }
  }

  /** Later on: whatever has turned up right inside the ice, such as the halves of a plank that broke there, is frozen in as well. */
  private mind(s: Sheet): void {
    for (const r of s.rects) {
      for (const found of this.within(r)) {
        if (s.held.has(found) || s.inside.has(found)) continue;
        const c = found.getWorldCenter();
        if (c.x > r.x + TOE && c.x < r.x + r.w - TOE && c.y > r.y + TOE && c.y < r.y + r.h - TOE) this.hold(s, found);
      }
    }
  }

  /** Every loose thing that reaches into this water. */
  private within({ x, y, w, h }: Rect): Set<Body> {
    const found = new Set<Body>();
    const [hw, hh] = [Math.max(w / 2 - TOE, 1e-3), Math.max(h / 2 - TOE, 1e-3)];
    const middle = new Vec2(x + w / 2, y + h / 2);
    const box = new BoxShape(hw, hh, middle);
    const { bubbles } = this.game;
    this.game.world.queryAABB(new AABB(new Vec2(middle.x - hw, middle.y - hh), new Vec2(middle.x + hw, middle.y + hh)), (f) => {
      const body = f.getBody();
      if (f.isSensor() || found.has(body) || !body.isDynamic() || !body.isActive() || bubbles?.holds(body)) return true;
      const shape = f.getShape();
      for (let i = 0; i < shape.getChildCount(); i++) {
        if (testOverlap(shape, i, box, 0, body.getTransform(), HERE)) {
          found.add(body);
          break;
        }
      }
      return true;
    });
    return found;
  }

  private hold(s: Sheet, body: Body): void {
    const was = massOf(body);
    body.resetMassData();
    const plain = massOf(body);
    const own = Math.abs(was.I - plain.I) > 1e-6 * was.I || Math.hypot(was.center.x - plain.center.x, was.center.y - plain.center.y) > 1e-6;
    s.held.set(body, own ? { was, plain: plain.mass } : null);
    this.still.add(body);
    wakeAround(body);
    body.setKinematic();
    halt(body);
  }

  private forget(s: Sheet, body: Body): void {
    s.held.delete(body);
    this.still.delete(body);
  }

  private thaw(s: Sheet): void {
    const { game } = this;
    this.sheets.splice(this.sheets.indexOf(s), 1);
    this.count.thaws++;
    this.floes.push({ rects: s.rects, at: this.time });
    if (this.floes.length > 6) this.floes.shift();
    if (!s.body) return;
    this.ice.delete(s.body);
    // What was tied to the ice comes loose, and what stood on it has nothing under it any more.
    for (const { joint } of heldTo(game, s.body)) undoJoint(game, joint, s.body);
    wakeAround(s.body);
    game.world.destroyBody(s.body);
    for (const [body, weight] of s.held) {
      this.still.delete(body);
      if (!body.isKinematic()) continue;
      wakeAround(body);
      body.setDynamic();
      // Unless it has got another size meanwhile.
      if (weight && Math.abs(massOf(body).mass - weight.plain) < 1e-9) body.setMassData(weight.was);
      halt(body);
      body.setAwake(body.isActive());
    }
  }

  /** Whether this is the ice and something that was in there dry from the start: the two don't feel each other until they have parted. */
  private passes(c: Contact): boolean {
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    return Boolean(this.ice.get(a)?.inside.has(b) || this.ice.get(b)?.inside.has(a));
  }

  private parted(c: Contact): void {
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    const s = this.ice.get(a) ?? this.ice.get(b);
    if (!s) return;
    const other = s.body === a ? b : a;
    if (!s.inside.has(other)) return;
    for (let e = other.getContactList(); e; e = e.next ?? null) if (e.contact !== c && e.other === s.body && e.contact.isTouching()) return;
    s.inside.delete(other);
  }

  get busy(): boolean {
    return this.sheets.length > 0;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return false;
  }

  /** The clock on the ice runs with the steps, so a board that waits is not painted again and again. */
  get notch(): string | number {
    return this.sheets.length || this.floes.length || this.aiming ? `${this.steps},${this.floes.length ? this.time : ''},${this.sheets.length},${this.aiming}` : '';
  }
}

const HERE = { p: new Vec2(0, 0), q: { s: 0, c: 1 } };

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** Is this water part of that sheet? By its place and not by the rectangle itself, as a flood makes new ones of those as it rises. */
const over = (s: Sheet, water: Rect): boolean => s.rects.some((r) => near(r.x, water.x) && near(r.w, water.w) && near(r.y + r.h, water.y + water.h));

const within = (r: Rect, [x, y]: Vec): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h + ABOVE;

const touching = (a: Rect, b: Rect): boolean => a.x <= b.x + b.w + 1e-6 && b.x <= a.x + a.w + 1e-6 && a.y <= b.y + b.h + 1e-6 && b.y <= a.y + a.h + 1e-6;

/** The middle of this water, a little under the surface. */
const spotOn = (r: Rect): Vec => [r.x + r.w / 2, r.y + r.h - Math.min(0.3, r.h / 2)];

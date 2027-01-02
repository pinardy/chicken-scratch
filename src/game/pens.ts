import { Vec2 } from 'planck';
import type { Body, Contact, ContactImpulse } from 'planck';
import { HEN, SPLIT_AT } from './crates';
import type { DrawnShape, Game } from './engine';
import { dist, nearestOnPath, pathLength } from './geometry';
import { isGrain } from './grain';
import { closingSpeed, isSpringy, readKnock } from './knocks';
import { halfOf } from './nibs';
import type { Part } from './parts';
import { LEAST, Snips, type Edge } from './snips';
import { isSoft } from './softContact';
import type { InkChoice, PenId, Vec } from './types';

/**
 * Thick and thin pens, on levels with `pens`. What each pen is, is in nibs.ts: how wide, how heavy, how dear. Which pen a shape was
 * drawn with is on record (`pen` of a drawn shape, of its input, of a line in a script). This is what the engine does about it:
 * a thin line snaps.
 *
 * The rules, so that a player can plan around them:
 *  - A thin line breaks under a hard knock, by the very rules of a thin plank (crates.ts): weight times drop. It just gives way under
 *    a hen that falls 60 cm on it, and under anything else whose weight times its drop comes to the same. It hits as hard as it is hit,
 *    so a long one that falls far breaks on landing.
 *  - Weight alone does nothing. What is set down, rolls or walks on it never breaks it. Springy things hit half as hard, jelly not at all.
 *  - Only what hits the line itself counts: something lying over it shields it.
 *  - It snaps where it was hit, though never closer than STUB to an end, and goes in two as under the knife (snips.ts): both halves go on
 *    as they were, what was pinned or stuck to it stays with its half, and the two are still one shape. Neither breaks again.
 *  - A line shorter than LEAST holds whatever hits it, and so does a dot.
 *  - Whatever broke it goes on through with most of its speed, as through a crate.
 */

/** The knock a thin line can just take: a hen that lands on it at this speed (m/s), which is a drop of about 60 cm. */
export const SNAP = 3.5;
/** The shortest a half can be (m). */
const STUB = 0.3;
/** Things that meet slower than this (m/s) are set down, not dropped. As for crates. */
const SET_DOWN = 2;
/** One blow can be spread over this many steps. */
const BLOW_STEPS = 3;
/** Share of the work of breaking it that is taken out of whatever did. */
const TOLL = 0.75;
/** How long the chips of a break are in the air, in steps. */
export const CHIPS = 30;

/** What a thin line has been through. */
interface Wear {
  /** The hardest knock so far, as a share of what it takes. */
  worst: number;
  /** Where that was, in its own frame. */
  scar: Vec;
}

/** Where one broke, for the painter. */
export interface Break {
  at: Vec;
  /** Which way the line ran there. */
  along: Vec;
  ink: InkChoice;
  /** `Pens.steps` when it was. */
  step: number;
}

/** What one thin line felt during one step. */
interface Felt {
  work: number;
  /** The middle of where it was hit, times the work done there, and all that work. */
  sum: Vec;
  given: number;
  /** Who did it. */
  by: Set<Body>;
}

interface Step {
  felt: Map<Body, Felt>;
  /** How things were moving just before they touched it. */
  was: Map<Body, { v: Vec; spin: number }>;
}

export class Pens implements Part {
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { lineCracks: 0, lineSnaps: 0 };
  /** Where lines have broken, the latest last. */
  readonly breaks: Break[] = [];
  /** Physics steps, which run on after the attempt is over. */
  steps = 0;

  /** Thin lines that can still break, by their bodies. Made anew before each step, as lines come, are cut and go. */
  private readonly thin = new Map<Body, DrawnShape>();
  private readonly wear = new WeakMap<DrawnShape, Wear>();
  /** Halves: they hold. */
  private readonly spent = new WeakSet<Body>();
  private readonly springs: Set<Body>;
  private readonly closing = new Map<Contact, number>();
  /** The last few steps, latest first. */
  private readonly recent: Step[] = [];
  /** Does the cutting. */
  private readonly blade: Snips;

  constructor(private readonly game: Game) {
    this.blade = new Snips(game, []);
    this.springs = new Set(game.pieces.filter((p) => p.def.spring).map((p) => p.body));
    if (!game.level.pens!.includes('thin')) return;
    game.world.on('pre-solve', (c) => this.onTouch(c));
    game.world.on('post-solve', (c, impulse) => this.onSolved(c, impulse));
  }

  /** The shape that has just been put on the board was drawn with this pen. A loop round a hub is a wheel like any other by now. */
  drew(shape: DrawnShape, pen: PenId): void {
    if (!shape.rope && !this.game.gears?.mountedOn(shape.body)?.wheel) shape.pen = pen;
  }

  /** How near a thin line has come to breaking, 0..1, and where, in its own frame. Null for one without a scratch. */
  wearOf(shape: DrawnShape): Wear | null {
    return this.wear.get(shape) ?? null;
  }

  /** Can this one still break? */
  brittle(d: DrawnShape): boolean {
    return d.pen === 'thin' && !d.gone && !d.links && d.points.length > 1 && !this.spent.has(d.body) && pathLength(d.points) >= LEAST;
  }

  before(_dt: number, _running: boolean): void {
    this.steps++;
    this.closing.clear();
    this.recent.unshift({ felt: new Map(), was: new Map() });
    if (this.recent.length > BLOW_STEPS) this.recent.pop();
    this.thin.clear();
    for (const d of this.game.drawn) if (this.brittle(d)) this.thin.set(d.body, d);
  }

  after(_dt: number, _running: boolean): void {
    const { felt } = this.recent[0];
    for (const [body, now] of felt) {
      const d = this.thin.get(body);
      if (!d || !(now.work > 0)) continue;
      const blows = this.recent.flatMap((s) => s.felt.get(body) ?? []);
      const total = blows.reduce((sum, f) => sum + f.work, 0);
      const share = Math.sqrt(total / HEN) / SNAP;
      const wear = this.wear.get(d) ?? { worst: 0, scar: [0, 0] };
      if (share <= wear.worst) continue;
      const given = blows.reduce((sum, f) => sum + f.given, 0);
      const at = given > 0 ? body.getLocalPoint(new Vec2(blows.reduce((x, f) => x + f.sum[0], 0) / given, blows.reduce((y, f) => y + f.sum[1], 0) / given)) : null;
      if (at) wear.scar = nearestOnPath([at.x, at.y], d.points);
      if (SPLIT_AT.some((s) => wear.worst < s && share >= s) && share <= 1) this.count.lineCracks++;
      wear.worst = share;
      this.wear.set(d, wear);
      if (share > 1) this.snap(d, share, blows);
    }
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  /** True while chips are in the air. */
  get stirring(): boolean {
    const last = this.breaks[this.breaks.length - 1];
    return last !== undefined && this.steps - last.step < CHIPS;
  }

  get notch(): string | number {
    return this.count.lineCracks + this.count.lineSnaps;
  }

  /** How far along the flight of its chips a break is, 0..1. Null once it is over. */
  flightOf(b: Break): number | null {
    const t = (this.steps - b.step) / CHIPS;
    return t < 1 ? t : null;
  }

  // ------------------------------------------------------------- breaking

  /** Something far too heavy has touched this line there (talents.ts). If it is a thin one it breaks, and holds nothing up in doing so. */
  give(body: Body, [x, y]: Vec): void {
    const d = this.game.drawn.find((s) => s.body === body);
    if (!d || !this.brittle(d)) return;
    const at = body.getLocalPoint(new Vec2(x, y));
    const total = pathLength(d.points);
    // Not close to an end, or the rest of it might go on holding her.
    const s = Math.min(0.75 * total, Math.max(0.25 * total, alongOf(d.points, nearestOnPath([at.x, at.y], d.points))));
    this.wear.set(d, { worst: 1, scar: spotAt(d.points, s)[0] });
    this.snap(d, 1, []);
  }

  private snap(d: DrawnShape, share: number, blows: Felt[]): void {
    const { body, points } = d;
    const total = pathLength(points);
    const wear = this.wear.get(d)!;
    const s = Math.min(total - STUB, Math.max(STUB, alongOf(points, wear.scar)));
    const [p, t] = spotAt(points, s);
    const reach = halfOf(d) + 0.05;
    const edge = [-reach, reach].map((k): Vec => {
      const w = body.getWorldPoint(new Vec2(p[0] - t[1] * k, p[1] + t[0] * k));
      return [w.x, w.y];
    }) as unknown as Edge;
    const before = this.game.drawn.length;
    if (!this.blade.snap(edge, d)) return;
    this.spent.add(d.body);
    for (const half of this.game.drawn.slice(before)) this.spent.add(half.body);
    this.count.lineSnaps++;
    const at = body.getWorldPoint(new Vec2(p[0], p[1]));
    const way = body.getWorldVector(new Vec2(t[0], t[1]));
    this.breaks.push({ at: [at.x, at.y], along: [way.x, way.y], ink: d.ink, step: this.steps });
    if (this.breaks.length > 8) this.breaks.shift();

    // The engine stopped whatever hit it against a line that has given way. Give back what is left, as a crate does.
    const keep = Math.sqrt(1 - TOLL / share ** 2);
    const first = this.recent.findLast((step) => (step.felt.get(body)?.work ?? 0) > 0) ?? this.recent[0];
    for (const by of new Set(blows.flatMap((f) => [...f.by]))) {
      const was = first.was.get(by);
      if (!was || !by.isDynamic() || !by.isActive()) continue;
      const v = by.getLinearVelocity();
      const spin = by.getAngularVelocity();
      by.setLinearVelocity(new Vec2(v.x + keep * (was.v[0] - v.x), v.y + keep * (was.v[1] - v.y)));
      by.setAngularVelocity(spin + keep * (was.spin - spin));
      by.setAwake(true);
    }
  }

  private onTouch(contact: Contact): void {
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    if (!this.thin.has(a) && !this.thin.has(b)) return;
    if (isGrain(a) || isGrain(b)) return;
    const speed = closingSpeed(contact);
    if (speed !== null) this.closing.set(contact, speed);
    const { was } = this.recent[0];
    for (const body of [a, b]) {
      if (!body.isDynamic() || was.has(body)) continue;
      const v = body.getLinearVelocity();
      was.set(body, { v: [v.x, v.y], spin: body.getAngularVelocity() });
    }
  }

  private onSolved(contact: Contact, impulse: ContactImpulse): void {
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    if (!this.thin.has(a) && !this.thin.has(b)) return;
    // Jelly takes all of a knock.
    if (isSoft(contact) || isGrain(a) || isGrain(b)) return;
    const springy = isSpringy(contact, a, this.springs) || isSpringy(contact, b, this.springs);
    const k = readKnock(contact, impulse, this.closing.get(contact) ?? 0, springy);
    if (!k) return;
    const push = k.push / k.bounce;
    const work = k.speed < SET_DOWN ? 0 : push * k.speed;
    for (const [me, other] of [[a, b], [b, a]]) {
      if (!this.thin.has(me)) continue;
      let f = this.recent[0].felt.get(me);
      if (!f) this.recent[0].felt.set(me, (f = { work: 0, sum: [0, 0], given: 0, by: new Set() }));
      // Where it is held up is pushed as hard as where it is hit. Only the hit says where it breaks.
      if (!(work > 0)) continue;
      f.work += work;
      f.sum[0] += k.mid.x * work;
      f.sum[1] += k.mid.y * work;
      f.given += work;
      f.by.add(other);
    }
  }
}

/** How far along a line (m) the place nearest to `p` is. Both in the same frame. */
function alongOf(points: Vec[], p: Vec): number {
  let [best, at, walked] = [Infinity, 0, 0];
  for (let i = 1; i < points.length; i++) {
    const q = nearestOnPath(p, [points[i - 1], points[i]]);
    const d = dist(p, q);
    if (d < best) [best, at] = [d, walked + dist(points[i - 1], q)];
    walked += dist(points[i - 1], points[i]);
  }
  return at;
}

/** The place that far along a line, and which way the line runs there. */
function spotAt(points: Vec[], s: number): [Vec, Vec] {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const d = dist(a, b);
    if (d > 0 && (s <= d || i === points.length - 1)) {
      const k = Math.min(1, s / d);
      return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], [(b[0] - a[0]) / d, (b[1] - a[1]) / d]];
    }
    s -= d;
  }
  return [points[0], [1, 0]];
}

import { Vec2 } from 'planck';
import type { Body, Contact, ContactImpulse, World } from 'planck';
import { isGrain } from './grain';
import { closingSpeed, isSpringy, readKnock } from './knocks';
import { EARTH } from './moon';
import { isSoft } from './softContact';
import type { PieceDef, Vec } from './types';

/**
 * Crates: solid until something hits them hard enough. The engine calls `before` and `after` around every
 * physics step; levels with nothing that `breaks` never create a Crates at all.
 *
 * What counts is weight times drop. A crate that `breaks` at v m/s just gives way under a hen falling
 * v * v / 20 metres, and under anything else whose weight times its drop comes to the same. In ink: metres
 * of line times metres of drop has to reach v * v / 5. So:
 *  - Twice the ink is as good as twice the height, and a dot is no use from any height.
 *  - Only the speed straight into the crate counts, so rolling and glancing blows do little.
 *  - Springy things (bouncy ink, a trampoline) hit half as hard.
 *  - Weight alone does nothing. Something set down on a crate from less than 20 cm never breaks it.
 *  - A blow goes through whatever lies on the crate, and through a crate that holds into the one below it.
 *  - A crate that falls hits just as hard as it is hit, so a loose one can be broken by pushing it off a ledge.
 *  - Knocks don't add up. The cracks only show how near the hardest one came.
 *
 * Breaking one takes something out of whatever did it: half its speed if it only just managed, and less and
 * less the harder it hit. It goes on through with the rest, and can break the next crate with that.
 *
 * Jelly breaks nothing, and shields what is under it.
 *
 * Two more things break here:
 *  - A thin plank (`snaps`) by the very same rules. What becomes of it is in snaps.ts.
 *  - A pane of glass (`breaks` and skin `glass`), where only speed counts: whatever hits it straight on faster than its `breaks`
 *    shatters it, down to a single dot, and nothing slower ever does, however heavy. It only feels what touches it, so
 *    something laid over it shields it. Springy things count for half here too.
 */

/** Weight of a full-size hen, which is what `breaks` is measured with. */
export const HEN = Math.PI * 0.45 ** 2;
/** Things that meet slower than this (m/s) are set down, not dropped. */
const SET_DOWN = 2;
/** One blow can be spread over this many steps, as something uneven lands one corner after another. */
const BLOW_STEPS = 3;
/** Share of the work of breaking a crate that is taken out of whatever broke it. */
const TOLL = 0.75;
/** A blow is followed through this many things lying on top of each other. */
const DEEP = 6;
/** Shares of its limit at which a crate shows a split board, and then a badly broken one. */
export const SPLIT_AT = [0.45, 0.75];
/** How long the splinters fly (s). */
export const BURST_TIME = 0.8;

export interface Crate {
  def: PieceDef;
  body: Body;
  /** The knock it can just take, in m/s. */
  limit: number;
  /** The hardest knock so far, as a share of the limit. */
  worst: number;
  /** Where on the crate that was, in its own frame. */
  scar: Vec;
  /** Which way the last blow pushed it. */
  shove: Vec;
  /** `Crates.time` when it broke. */
  brokenAt: number | null;
}

export const isGlass = (def: PieceDef): boolean => def.breaks !== undefined && def.skin === 'glass';
/** Boards nailed together: neither a pane nor a thin plank. */
export const isCrate = (def: PieceDef): boolean => def.breaks !== undefined && def.skin !== 'glass';

/** All the contact between two bodies during one step, as one of them felt it. */
interface Link {
  /** The other one. */
  to: Body;
  /** Momentum it gave this one, with any bounce and springiness taken off. */
  push: Vec;
  /** That times how fast they were closing. */
  work: number;
  /** How fast they were closing, where that was fastest. */
  speed: number;
  at: Vec;
  /** The middle of all the places where they touch, times how hard they pushed there, and that push. */
  sum: Vec;
  given: number;
}

export interface Motion {
  v: Vec;
  spin: number;
}

/** What happened during one step. */
interface Step {
  links: Map<Body, Link[]>;
  /** How things were moving just before they touched anything. */
  was: Map<Body, Motion>;
  /** Work done on each crate. On a pane, how fast the fastest thing was. */
  work: Map<Crate, number>;
  /** For thin planks: where that was, times the work, as x, y and work. */
  spots: Map<Crate, [number, number, number]>;
}

/** The drop that takes a hen to this speed, in metres. */
export const henDrop = (breaks: number, gravity = EARTH): number => (breaks * breaks) / (2 * gravity);

export class Crates {
  readonly crates: Crate[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How many times a crate has been visibly damaged, and how many have been smashed, for the sounds. */
  splits = 0;
  smashed = 0;
  /** The same for glass, and how many planks have snapped. */
  chinks = 0;
  shattered = 0;
  snapped = 0;

  /** Who breaks nothing, however fast: hens light as a feather (talents.ts). */
  spared: ReadonlySet<Body> | null = null;

  private readonly byBody = new Map<Body, Crate>();
  private readonly springs: Set<Body>;
  private readonly closing = new Map<Contact, number>();
  /** The last few steps, latest first. */
  private readonly recent: Step[] = [];

  constructor(
    world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
    /** Told when a thin plank has left the board: where on it that was, and how it would have moved on. */
    private readonly onSnap: (plank: Crate, at: Vec, motion: Motion) => void = () => {},
  ) {
    for (const { def, body } of pieces) {
      const limit = def.breaks ?? def.snaps;
      if (limit === undefined) continue;
      const crate: Crate = { def, body, limit, worst: 0, scar: [0, 0], shove: [0, 0], brokenAt: null };
      this.crates.push(crate);
      this.byBody.set(body, crate);
    }
    this.springs = new Set(pieces.filter((p) => p.def.spring).map((p) => p.body));
    world.on('pre-solve', (c) => this.onTouch(c));
    world.on('post-solve', (c, impulse) => this.onSolved(c, impulse));
  }

  /** Was this body a crate that has been smashed? It is off the board then, and nothing is true of it. */
  isBroken(body: Body): boolean {
    return (this.byBody.get(body)?.brokenAt ?? null) !== null;
  }

  /** There is a second one of this (clones.ts), cracked just as far. */
  doubled(from: Body, def: PieceDef, body: Body): void {
    const was = this.byBody.get(from);
    if (!was) return;
    const crate: Crate = { ...was, def, body };
    this.crates.push(crate);
    this.byBody.set(body, crate);
  }

  /** True while there are splinters in the air. */
  get bursting(): boolean {
    return this.crates.some((c) => c.brokenAt !== null && this.time - c.brokenAt < BURST_TIME);
  }

  before(dt: number): void {
    this.time += dt;
    this.closing.clear();
    this.recent.unshift({ links: new Map(), was: new Map(), work: new Map(), spots: new Map() });
    if (this.recent.length > BLOW_STEPS) this.recent.pop();
  }

  /** After a physics step: smash whatever was hit too hard. */
  after(): void {
    const { links, work, spots } = this.recent[0];
    const direct = (c: Crate) => (links.get(c.body) ?? []).reduce((sum, l) => sum + l.work, 0);
    // Those that were hit themselves go first: one that breaks doesn't pass the blow on.
    const whole = this.crates.filter((c) => c.brokenAt === null && links.has(c.body)).sort((a, b) => direct(b) - direct(a));
    const freed = new Map<Body, { was: Motion; keep: number }>();
    const snapped: Array<() => void> = [];
    for (const crate of whole) {
      let felt = 0;
      let hit: Link | null = null;
      let most = 0;
      const glass = isGlass(crate.def);
      for (const l of links.get(crate.body)!) {
        const w = glass ? l.speed : l.work + this.through(l.to, crate.body, l.push, [crate.body]);
        felt = glass ? Math.max(felt, w) : felt + w;
        if (w > most) [most, hit] = [w, l];
        if (crate.def.snaps === undefined || !(w > 0) || !(l.given > 0)) continue;
        const [x, y, all] = spots.get(crate) ?? [0, 0, 0];
        spots.set(crate, [x + (w * l.sum[0]) / l.given, y + (w * l.sum[1]) / l.given, all + w]);
      }
      if (!hit) continue;
      work.set(crate, felt);
      const total = this.recent.reduce((sum, s) => sum + (s.work.get(crate) ?? 0), 0);
      const share = (glass ? felt : Math.sqrt(total / HEN)) / crate.limit;
      if (share <= crate.worst) continue;
      const at = crate.body.getLocalPoint(new Vec2(hit.at[0], hit.at[1]));
      crate.scar = [at.x, at.y];
      crate.shove = unit(hit.push);
      if (SPLIT_AT.some((s) => crate.worst < s && share >= s) && share <= 1) this[glass ? 'chinks' : 'splits']++;
      crate.worst = share;
      if (share <= 1) continue;
      const keep = Math.sqrt(1 - TOLL / share ** 2);
      const first = this.smash(crate, keep, freed);
      if (crate.def.snaps !== undefined) snapped.push(() => this.onSnap(crate, this.spotOn(crate), motionAfter(crate.body, first.was.get(crate.body), keep)));
    }
    // The engine stopped everything dead against a crate that turned out not to be there. Give back what is left.
    for (const [body, { was, keep }] of freed) {
      if (!body.isActive()) continue;
      const v = body.getLinearVelocity();
      const spin = body.getAngularVelocity();
      body.setLinearVelocity(new Vec2(v.x + keep * (was.v[0] - v.x), v.y + keep * (was.v[1] - v.y)));
      body.setAngularVelocity(spin + keep * (was.spin - spin));
    }
    for (const part of snapped) part();
  }

  /** Lightning has struck this at that spot (storm.ts). However strong it is, it goes to pieces where it stands. */
  strike(body: Body, [x, y]: Vec): void {
    const crate = this.byBody.get(body);
    if (!crate || crate.brokenAt !== null) return;
    this.smash(crate, 1, new Map());
    // Some of the contacts in there have just gone.
    this.closing.clear();
    const at = body.getLocalPoint(new Vec2(x, y));
    if (crate.def.snaps !== undefined) this.onSnap(crate, [at.x, at.y], motionAfter(body, undefined, 1));
  }

  /** Where the blow came down on a thin plank, all in all, in its own frame. */
  private spotOn(crate: Crate): Vec {
    let [x, y, all] = [0, 0, 0];
    for (const { spots } of this.recent) {
      const s = spots.get(crate);
      if (s) [x, y, all] = [x + s[0], y + s[1], all + s[2]];
    }
    if (all === 0) return crate.scar;
    const l = crate.body.getLocalPoint(new Vec2(x / all, y / all));
    return [l.x, l.y];
  }

  /** The share of the blows on `body` that it passes on to `next`, which it gave no more momentum than `push`. */
  private through(body: Body, next: Body, push: Vec, seen: Body[]): number {
    // Fixed things soak it all up.
    if (!body.isDynamic() || this.isBroken(body) || seen.length > DEEP) return 0;
    const way = unit(push);
    let given = 0;
    let work = 0;
    for (const l of this.recent[0].links.get(body) ?? []) {
      if (l.to === next || seen.includes(l.to)) continue;
      const size = Math.hypot(...l.push);
      const along = l.push[0] * way[0] + l.push[1] * way[1];
      if (along <= 0) continue;
      given += along;
      work += (along / size) * (l.work + this.through(l.to, body, l.push, [...seen, body]));
    }
    return given > 0 ? work * Math.min(1, Math.hypot(...push) / given) : 0;
  }

  /** The crate leaves the board. Everything it was holding back goes on with `keep` of the speed it came with. Returns the step that began it. */
  private smash(crate: Crate, keep: number, freed: Map<Body, { was: Motion; keep: number }>): Step {
    const { body } = crate;
    // From when this blow began, which may be a step or two ago.
    let first = this.recent.length - 1;
    while (first > 0 && !this.recent[first].work.get(crate)) first--;
    for (const { links, was } of this.recent.slice(0, first + 1).reverse()) {
      const reached = new Set([body]);
      for (const b of reached) {
        for (const { to } of links.get(b) ?? []) if (to.isDynamic()) reached.add(to);
      }
      reached.delete(body);
      for (const b of reached) {
        const old = freed.get(b);
        const motion = old?.was ?? was.get(b);
        if (motion) freed.set(b, { was: motion, keep: Math.min(keep, old?.keep ?? 1) });
      }
    }
    for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
    // And whatever is tied to it.
    for (let j = body.getJointList(); j; j = j.next ?? null) j.other?.setAwake(true);
    crate.brokenAt = this.time;
    this[isGlass(crate.def) ? 'shattered' : isCrate(crate.def) ? 'smashed' : 'snapped']++;
    body.setActive(false);
    body.setAwake(false);
    return this.recent[first];
  }

  private onTouch(contact: Contact): void {
    if (isGrain(contact.getFixtureA().getBody()) || isGrain(contact.getFixtureB().getBody())) return;
    const speed = closingSpeed(contact);
    if (speed !== null) this.closing.set(contact, speed);
    const { was } = this.recent[0];
    for (const f of [contact.getFixtureA(), contact.getFixtureB()]) {
      const body = f.getBody();
      if (!body.isDynamic() || was.has(body)) continue;
      const v = body.getLinearVelocity();
      was.set(body, { v: [v.x, v.y], spin: body.getAngularVelocity() });
    }
  }

  private onSolved(contact: Contact, impulse: ContactImpulse): void {
    // Jelly takes all of a knock, and passes none of it on.
    if (isSoft(contact)) return;
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    if (isGrain(a) || isGrain(b) || this.spared?.has(a) || this.spared?.has(b)) return;
    const springy = isSpringy(contact, a, this.springs) || isSpringy(contact, b, this.springs);
    const k = readKnock(contact, impulse, this.closing.get(contact) ?? 0, springy);
    if (!k) return;
    const push = k.push / k.bounce;
    const work = k.speed < SET_DOWN ? 0 : push * k.speed;
    for (const [me, to, side] of [[a, b, -1], [b, a, 1]] as const) {
      let mine = this.recent[0].links.get(me);
      if (!mine) this.recent[0].links.set(me, (mine = []));
      let link = mine.find((l) => l.to === to);
      if (!link) mine.push((link = { to, push: [0, 0], work: 0, speed: 0, at: [k.at.x, k.at.y], sum: [0, 0], given: 0 }));
      link.push[0] += k.normal.x * push * side;
      link.push[1] += k.normal.y * push * side;
      link.work += work;
      if (push > 0) link.speed = Math.max(link.speed, k.speed);
      link.sum[0] += k.mid.x * push;
      link.sum[1] += k.mid.y * push;
      link.given += push;
    }
  }
}

/** What a screen reader is told about glass and thin planks. */
export function describeBreakables({ crates }: Crates): string {
  const [panes, planks] = [crates.filter((c) => isGlass(c.def)).length, crates.filter((c) => c.def.snaps !== undefined).length];
  const many = (n: number, one: string, more: string) => (n === 1 ? `There is ${one} on the board.` : `There are ${n} ${more} on the board.`);
  return [
    panes > 0 && `${many(panes, 'a pane of glass', 'panes of glass')} Anything that hits it fast enough shatters it, however light it is.`,
    planks > 0 && `${many(planks, 'a thin plank', 'thin planks')} A hard knock breaks it in two at that spot, and what is nailed down swings from its ends.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** How a body goes on that has been held up: with `keep` of what it had before. */
function motionAfter(body: Body, was: Motion | undefined, keep: number): Motion {
  const v = body.getLinearVelocity();
  const spin = body.getAngularVelocity();
  if (!was) return { v: [v.x, v.y], spin };
  return { v: [v.x + keep * (was.v[0] - v.x), v.y + keep * (was.v[1] - v.y)], spin: spin + keep * (was.spin - spin) };
}

function unit([x, y]: Vec): Vec {
  const d = Math.hypot(x, y) || 1;
  return [x / d, y / d];
}

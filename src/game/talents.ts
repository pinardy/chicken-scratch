import { Distance, Vec2, WeldJoint } from 'planck';
import type { Body, Contact, ContactImpulse } from 'planck';
import type { Game, PieceInstance } from './engine';
import { isSlick } from './coat';
import { isGlass } from './crates';
import { isHen } from './followers';
import { isGrain } from './grain';
import type { Part } from './parts';
import type { PieceDef, Talent, Vec } from './types';

/**
 * Hens with a talent (pieces with `talent`). The engine makes a Talents only on levels where somebody has one.
 *
 * The rules, so that a player can plan around them, one for each:
 *  - HEAVY. She weighs five times what she would, and whatever is thin or brittle gives way the moment she touches it, however softly: a thin plank
 *    (`snaps`), a pane of glass, a block of ice, and a line from the thin pen. That takes nothing off her speed. Planks and lines break where she
 *    touches them (a line no closer to an end than a quarter of its length), and the halves hold, as they always do. So does everything else,
 *    crates too until she drops on one. All the rest is weight:
 *    she sinks, presses buttons, tips seesaws and scales, sits tight in a wind, and is too much for a bubble or a handful of balloon ink.
 *  - FEATHER. She weighs a tenth, about as much as 40 cm of line. She falls as fast as anybody, but wind throws her about ten times as hard, water
 *    holds her up, 30 cm of balloon ink take her along, and a loose line that would tip under anybody else carries her. She presses no button worth the name,
 *    and breaks nothing: no egg, no plank, and no glass either, which goes by speed alone with everybody else.
 *  - STICKY. She has honey on her boots. She stops dead on the first thing she touches, floor, wall, ceiling, line or friend, and clings to it for CLING
 *    seconds wherever it goes. Then the honey is used up, and she is a hen like any other until she has been in the air for AIR
 *    seconds, which is a drop of some 45 cm: that is when it has run down her boots again.
 *    Only one thing at a time. She starts with honey on them, so that she can hang from a ceiling to begin with. Nothing sticks to ice, as with honey ink.
 *    If she stands on it, a hop gets her off early.
 *
 * Weight is given to her when her body is made (`weighs`, in buildPiece.ts), so that whatever asks what she weighs needs no rule of its own.
 */

/** Every talent there is. Links know one by its place here, so new ones go at the end. */
export const TALENTS: readonly Talent[] = ['heavy', 'feather', 'sticky'];

/** How many times as heavy as another hen of her size each is. */
export const TIMES: Record<Talent, number> = { heavy: 5, feather: 0.1, sticky: 1 };
/** How long she clings to something (s). */
export const CLING = 2;
/** So long in the air (s), and there is honey on her boots again. */
export const AIR = 0.3;
/** What she clings to has to stay this close (m). If it is cut, burnt or melted away under her, or dragged off by something stronger, she lets go... */
const NEAR = 0.06;
/** ...after this many steps. */
const LOOSE_STEPS = 4;
/** From this speed on (m/s) everybody hears her land, this often at the most (s). */
const THUD = 2.5;
const THUD_GAP = 0.3;

/** Who can have one: a hen who can move. */
export const canHaveTalent = (p: PieceDef): boolean => isHen(p) && !p.fixed && !p.pivot && !p.rival;

/** How many times as heavy this is for its talent. Exactly 1 for everybody without. */
export const weighs = (def: PieceDef): number => (def.talent && canHaveTalent(def) ? TIMES[def.talent] : 1);

/** A hen with honey on her boots. */
export interface Sticky {
  piece: PieceInstance;
  body: Body;
  /** There is honey on them. */
  fresh: boolean;
  /** How long she has touched nothing (s). */
  aloft: number;
  hold: Hold | null;
}

interface Hold {
  to: Body;
  joint: WeldJoint;
  /** Seconds left. */
  left: number;
  /** Where the two touch, in the frame of what she clings to. */
  spot: Vec;
  /** Steps in a row that the two have been apart. */
  apart: number;
}

export class Talents implements Part {
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { bootClings: 0, bootPops: 0, heavyThuds: 0 };
  readonly stickies: Sticky[] = [];

  private readonly heavies = new Set<Body>();
  /** What a heavy hen has touched in this step that can't bear it, and where. */
  private readonly crushed = new Map<Body, Vec>();
  /** Seconds of simulation, and when each of the heavy ones was last heard. */
  private time = 0;
  private readonly heard = new Map<Body, number>();

  constructor(private readonly game: Game) {
    const light = new Set<Body>();
    for (const piece of game.pieces) {
      const { def, body } = piece;
      if (!canHaveTalent(def)) continue;
      if (def.talent === 'heavy') this.heavies.add(body);
      if (def.talent === 'feather') light.add(body);
      if (def.talent === 'sticky') this.stickies.push({ piece, body, fresh: true, aloft: 0, hold: null });
    }
    if (game.crates && light.size) game.crates.spared = light;
    if (game.walkers) game.walkers.held = (body) => this.clingsTo(body) !== null;
    if (!this.heavies.size) return;
    game.world.on('pre-solve', (c) => this.lean(c));
    game.world.on('post-solve', (c, impulse) => this.land(c, impulse));
  }

  // --------------------------------------------------------------- asking

  /** What this hen clings to, if she has honey on her boots and does. */
  clingsTo(hen: Body): Body | null {
    return this.stickies.find((s) => s.body === hen)?.hold?.to ?? null;
  }

  get busy(): boolean {
    return this.stickies.some((s) => s.hold);
  }

  get lost(): string | null {
    return null;
  }

  /** The clock over her runs down. */
  get stirring(): boolean {
    return this.busy;
  }

  get notch(): string {
    return this.stickies.map((s) => (s.hold ? 2 : s.fresh ? 1 : 0)).join('');
  }

  // ----------------------------------------------------------- simulation

  before(_dt: number, _running: boolean): void {
    this.crushed.clear();
  }

  after(dt: number, _running: boolean): void {
    this.time += dt;
    for (const [body, at] of this.crushed) this.crush(body, at);
    for (const s of this.stickies) this.stick(s, dt);
  }

  // --------------------------------------------------------------- heavy

  private lean(contact: Contact): void {
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    const other = this.heavies.has(a) ? b : this.heavies.has(b) ? a : null;
    if (!other || !this.isFrail(other)) return;
    // It gives way before it has taken anything off her speed.
    contact.setEnabled(false);
    const p = contact.getWorldManifold(null)?.points[0];
    if (p && !this.crushed.has(other)) this.crushed.set(other, [p.x, p.y]);
  }

  private isFrail(body: Body): boolean {
    const { crates, ice, pens, drawn } = this.game;
    const crate = crates?.crates.find((c) => c.body === body);
    if (crate) return crate.brokenAt === null && (crate.def.snaps !== undefined || isGlass(crate.def));
    if (ice?.blocks.some((b) => b.body === body && b.def.melts && b.goneAt === null)) return true;
    return Boolean(pens && drawn.some((d) => d.body === body && pens.brittle(d)));
  }

  private crush(body: Body, at: Vec): void {
    const { crates, ice, pens } = this.game;
    if (!body.isActive()) return;
    crates?.strike(body, at);
    ice?.strike(body);
    pens?.give(body, at);
  }

  private land(contact: Contact, impulse: ContactImpulse): void {
    for (const f of [contact.getFixtureA(), contact.getFixtureB()]) {
      const body = f.getBody();
      if (!this.heavies.has(body) || impulse.normalImpulses[0] < THUD * body.getMass()) continue;
      if (this.time - (this.heard.get(body) ?? -Infinity) > THUD_GAP) this.count.heavyThuds++;
      this.heard.set(body, this.time);
    }
  }

  // -------------------------------------------------------------- sticky

  private stick(s: Sticky, dt: number): void {
    const { body, hold } = s;
    if (hold) {
      hold.left -= dt;
      hold.apart = this.meets(body, hold.to) ? 0 : hold.apart + 1;
      if (hold.left < 1e-9 || !body.isActive() || !hold.to.isActive() || hold.apart >= LOOSE_STEPS) this.letGo(s);
      return;
    }
    if (!body.isActive()) return;
    let [touched, to, at]: [boolean, Body | null, Vec] = [false, null, [0, 0]];
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const { contact, other } = e;
      if (!other || !contact.isTouching() || !contact.isEnabled() || contact.getFixtureA().isSensor() || contact.getFixtureB().isSensor()) continue;
      touched = true;
      // Of two at once, the one that stays where it is.
      if (!s.fresh || !this.grips(other) || (to && (!to.isDynamic() || other.isDynamic()))) continue;
      const p = contact.getWorldManifold(null)?.points[0];
      [to, at] = [other, p ? [p.x, p.y] : [body.getPosition().x, body.getPosition().y]];
    }
    if (!touched) {
      // Held by something else she isn't in the air, though nothing touches her.
      s.aloft = body.isAwake() ? s.aloft + dt : 0;
      if (s.aloft >= AIR - 1e-9) s.fresh = true;
      return;
    }
    s.aloft = 0;
    if (to) this.cling(s, to, at);
  }

  /** Honey gets no hold on ice, and grain isn't worth it. */
  private grips(body: Body): boolean {
    const { pieces, drawn } = this.game;
    if (isGrain(body)) return false;
    const piece = pieces.find((p) => p.body === body);
    if (piece) return !isSlick(piece.def) && !piece.def.melts && piece.def.shape.kind !== 'fox';
    return drawn.find((d) => d.body === body)?.ink !== 'ice';
  }

  private cling(s: Sticky, to: Body, [x, y]: Vec): void {
    s.fresh = false;
    const at = new Vec2(x, y);
    // The two go on touching, so that whoever asks still finds that they do.
    const joint = this.game.world.createJoint(new WeldJoint({ collideConnected: true }, to, s.body, at));
    if (!joint) return;
    const spot = to.getLocalPoint(at);
    s.hold = { to, joint, left: CLING, spot: [spot.x, spot.y], apart: 0 };
    s.body.setAwake(true);
    to.setAwake(true);
    this.count.bootClings++;
  }

  /** Her boots come off it, if she clings to anything. */
  release(hen: Body): void {
    const s = this.stickies.find((x) => x.body === hen);
    if (s?.hold) this.letGo(s);
  }

  private letGo(s: Sticky): void {
    const { joint, to } = s.hold!;
    this.game.world.destroyJoint(joint);
    s.hold = null;
    s.aloft = 0;
    if (s.body.isActive()) s.body.setAwake(true);
    if (to.isActive()) to.setAwake(true);
    this.count.bootPops++;
  }

  private meets(a: Body, b: Body): boolean {
    for (let e = a.getContactList(); e; e = e.next ?? null) if (e.other === b && e.contact.isTouching()) return true;
    return gap(a, b) < NEAR;
  }

  /** How hard she bears down on a fixed thing she clings to, against `up` (N): what of it goes through her boots and not through the contact. */
  bearing(body: Body, [x, y]: Vec, dt: number): number {
    let sum = 0;
    for (const { hold } of this.stickies) {
      if (hold?.to !== body) continue;
      const f = hold.joint.getReactionForce(1 / dt);
      // It is the force on her, which is the joint's second body.
      sum += f.x * x + f.y * y;
    }
    return sum;
  }

  // ----------------------------------------------------------- free play

  /** A changed board goes on where the old one was. */
  adopt(old: Talents, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const s of this.stickies) {
      const was = old.stickies.find((o) => twin(o.body) === s.body);
      if (!was) continue;
      Object.assign(s, { fresh: was.fresh, aloft: was.aloft });
      const to = was.hold && twin(was.hold.to);
      if (!was.hold || !to) continue;
      const at = to.getWorldPoint(new Vec2(...was.hold.spot));
      const joint = this.game.world.createJoint(new WeldJoint({ collideConnected: true }, to, s.body, at));
      if (joint) s.hold = { ...was.hold, to, joint };
    }
  }

  /** What a screen reader is told about them. */
  describe(): string {
    const all = this.game.pieces.filter((p) => p.def.talent && p.body.isActive()).map((p) => p.def.talent!);
    return TALENTS.flatMap((t) => {
      const n = all.filter((x) => x === t).length;
      return n ? [`${n === 1 ? 'One hen is' : `${n} hens are`} ${ABOUT[t]}`] : [];
    }).join(' ');
  }
}

const ABOUT: Record<Talent, string> = {
  heavy: 'heavy: five times the weight, and whatever is thin breaks at her touch.',
  feather: 'light as a feather: wind throws her about, water holds her up, and she presses and breaks nothing.',
  sticky: `sticky: she clings to the first thing she touches for ${CLING} seconds, and can do so again after a moment in the air.`,
};

/** How far apart the two are (m), edge to edge. */
function gap(a: Body, b: Body): number {
  let least = Infinity;
  for (let f = a.getFixtureList(); f; f = f.getNext()) {
    for (let g = b.getFixtureList(); g; g = g.getNext()) {
      if (f.isSensor() || g.isSensor()) continue;
      const input = new Distance.Input();
      const output = new Distance.Output();
      const cache = new Distance.Cache();
      cache.count = 0;
      input.proxyA.set(f.getShape(), 0);
      input.proxyB.set(g.getShape(), 0);
      input.transformA.set(a.getTransform());
      input.transformB.set(b.getTransform());
      input.useRadii = true;
      Distance(output, cache, input);
      least = Math.min(least, output.distance);
    }
  }
  return least;
}

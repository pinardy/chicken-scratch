import { Vec2 } from 'planck';
import type { Body, PolygonShape, RevoluteJoint } from 'planck';
import { Stretch } from './elastic';
import { DEG } from './geometry';
import { takeAway } from './fire';
import { MELTS, isJelly } from './jelly';
import { isMudGrip } from './mud';
import type { PieceDef, Vec } from './types';

/**
 * Blocks of ice. The engine calls `after` following every physics step; levels without one never create an Ice.
 *
 * The rules, so that a player can plan around them:
 *  - It is as slippery as ice ink, all round. Nothing sticks to it, though a rope can be tied to it.
 *  - Within WARM metres of anything that is alight it melts: a campfire, burning hay, a line that burns, or the flames above any of
 *    them, and what comes out of a rocket. How many there are makes no difference, and nor does what is in between. A lantern gives light, but no warmth.
 *  - It gets smaller and lighter as it goes, by the same on all sides, until it is SMALLEST as thick as it was. After `melts`
 *    seconds in the warmth, all told, it is gone. Out of the warmth it stays as it is, but it never shrinks out of it: that
 *    goes by where its sides were at first.
 *  - It shrinks towards the side it stands on. So what lies on top comes down with it, gently, until there is nothing left to hold it.
 *  - It floats, and water does it no harm.
 *  - Jelly (jelly.ts) melts in the same way.
 */

export const WARM = 0.5;
/** Share of its shorter side that is left at the very end. */
const SMALLEST = 0.4;
/** What it has lost of its width, and of its height, after this much of its time. */
const lossAfter = (share: number, { w, h }: { w: number; h: number }): number => (1 - SMALLEST) * share * Math.min(w, h);
/** It drips this often (s), as far as anybody can hear. */
const DRIP = 0.55;
/** How long the splash of the last of it can be seen (s). */
export const PUDDLE_TIME = 0.7;

/** Blocks of ice, and jelly. */
export const meltsAway = (def?: PieceDef): boolean => Boolean(def && (def.melts || isJelly(def)));

export interface Block {
  /** At its full size. */
  def: PieceDef;
  body: Body;
  /** `def` at the size it is now. A new object whenever that changes. */
  now: PieceDef;
  /** How long it lasts there (s). */
  lasts: number;
  /** How long it has been in the warmth (s). */
  thawed: number;
  /** It is melting right now. */
  melting: boolean;
  /** `Ice.time` when the last of it went. */
  goneAt: number | null;
}

export class Ice {
  readonly blocks: Block[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often there was a drip to be heard, and how many blocks are gone, for the sounds. */
  drips = 0;
  melted = 0;

  private readonly byBody = new Map<Body, Block>();

  constructor(
    pieces: Array<{ def: PieceDef; body: Body }>,
    /** Told when one has changed size: its new outline, and what share of its width and height it was a moment ago that is. */
    private readonly resized: (body: Body, outline: Vec[], share: Vec) => void,
  ) {
    for (const { def, body } of pieces) {
      const lasts = def.melts ?? (isJelly(def) ? MELTS : 0);
      if (!lasts || def.shape.kind !== 'box') continue;
      const block: Block = { def, body, now: def, lasts, thawed: 0, melting: false, goneAt: null };
      this.blocks.push(block);
      this.byBody.set(body, block);
    }
  }

  /** The piece at the size it has by now, if this is a block of ice. */
  asItIs(body: Body): PieceDef | undefined {
    return this.byBody.get(body)?.now;
  }

  /** Has it melted away? It is off the board then, and nothing else is true of it. */
  isMelted(body: Body): boolean {
    return (this.byBody.get(body)?.goneAt ?? null) !== null;
  }

  /** True while one is melting, so the board has not settled yet. */
  get melting(): boolean {
    return this.blocks.some((b) => b.melting);
  }

  /** True while there are drops in the air. */
  get splashing(): boolean {
    return this.blocks.some((b) => b.goneAt !== null && this.time - b.goneAt < PUDDLE_TIME);
  }

  /** For a free play board that takes over from another. A block comes with the size it has got to by then (see FreeGame.board). */
  adopt(from: unknown, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    const old = from as Ice;
    this.time = old.time;
    this.drips = old.drips;
    this.melted = old.melted;
    for (const was of old.blocks) {
      const body = heir(was.body);
      const b = body && this.byBody.get(body);
      if (!b || b.def.shape.kind !== 'box' || was.thawed === 0) continue;
      const share = was.thawed / was.lasts;
      const { w, h } = b.def.shape;
      const less = lossAfter(share, { w, h }) / (1 - lossAfter(share, { w: 1, h: 1 }));
      b.thawed = share * b.lasts;
      b.def = { ...b.def, shape: { kind: 'box', w: w + less, h: h + less } };
    }
  }

  /** There is a second one of this (clones.ts), which has melted just as far. `now` is what is left of it. */
  doubled(from: Body, now: PieceDef, body: Body): void {
    const was = this.byBody.get(from);
    if (!was) return;
    const block: Block = { ...was, def: { ...now, shape: was.def.shape }, body, now, melting: false };
    this.blocks.push(block);
    this.byBody.set(body, block);
  }

  /** Mushrooms (mushrooms.ts) have made one this many times as big, and would have done so with the whole of it. */
  scaled(body: Body, times: number): void {
    const b = this.byBody.get(body);
    const by = (def: PieceDef): PieceDef => (def.shape.kind === 'box' ? { ...def, shape: { kind: 'box', w: def.shape.w * times, h: def.shape.h * times } } : def);
    if (b) Object.assign(b, { def: by(b.def), now: by(b.now) });
  }

  after(dt: number, isWarm: (body: Body, far: number) => boolean): void {
    this.time += dt;
    for (const b of this.blocks) {
      b.melting = b.body.isActive() && isWarm(b.body, WARM + (b.def.shape.kind === 'box' ? lossAfter(b.thawed / b.lasts, b.def.shape) / 2 : 0));
      if (!b.melting) continue;
      const before = b.thawed;
      b.thawed += dt;
      if (Math.floor(b.thawed / DRIP) > Math.floor(before / DRIP)) this.drips++;
      if (b.thawed < b.lasts - 1e-9) this.shrink(b);
      else {
        b.melting = false;
        b.goneAt = this.time;
        this.melted++;
        takeAway(b.body);
      }
    }
  }

  /** Lightning has struck this (storm.ts). If it is a block of ice, that is the end of it. */
  strike(body: Body): void {
    const b = this.byBody.get(body);
    if (!b || b.goneAt !== null) return;
    b.melting = false;
    b.goneAt = this.time;
    this.melted++;
    takeAway(body);
  }

  private shrink(b: Block): void {
    const { body, def } = b;
    if (def.shape.kind !== 'box' || b.now.shape.kind !== 'box') return;
    const less = lossAfter(b.thawed / b.lasts, def.shape);
    const [w, h] = [def.shape.w - less, def.shape.h - less];
    const share: Vec = [w / b.now.shape.w, h / b.now.shape.h];
    const angle = body.getAngle();
    // How far below its middle its lowest corner is. That is where it goes on standing.
    const deep = (was: { w: number; h: number }) => (Math.abs(Math.sin(angle)) * was.w + Math.abs(Math.cos(angle)) * was.h) / 2;
    const { x, y } = body.getPosition();
    const place = new Vec2(x, y - deep(b.now.shape) + deep({ w, h }));
    b.now = { ...def, shape: { kind: 'box', w, h }, x: place.x, y: place.y, angle: angle / DEG };
    // The one shape it is made of. The engine reads its corners afresh every time, and only has to be told about the weight.
    const corners = (body.getFixtureList()!.getShape() as PolygonShape).m_vertices;
    if (def.jelly) for (const v of corners) v.set(v.x * share[0], v.y * share[1]);
    else for (const v of corners) v.set((Math.sign(v.x) * w) / 2, (Math.sign(v.y) * h) / 2);
    for (let j = body.getJointList(); j; j = j.next ?? null) {
      const joint = j.joint as RevoluteJoint;
      if (isMudGrip(joint) || (joint.getType() !== ('revolute-joint' as string) && joint.getType() !== Stretch.TYPE)) continue;
      const anchor = joint.getBodyA() === body ? joint.getLocalAnchorA() : joint.getLocalAnchorB();
      anchor.set(anchor.x * share[0], anchor.y * share[1]);
    }
    body.setTransform(place, angle);
    body.resetMassData();
    if (body.isDynamic()) body.setAwake(true);
    for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
    this.resized(body, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], share);
  }
}

/** What a screen reader is told about them. */
export function describeIce(ice: Ice): string {
  const blocks = ice.blocks.filter((b) => b.def.melts);
  if (!blocks.length) return '';
  return `${blocks.length === 1 ? 'There is a block of ice on the board. It is slippery, and melts' : `There are ${blocks.length} blocks of ice on the board. They are slippery, and melt`} close to a fire.`;
}

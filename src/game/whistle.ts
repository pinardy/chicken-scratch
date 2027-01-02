import { Vec2, testOverlap } from 'planck';
import type { Body, Fixture, MassData } from 'planck';
import type { DrawnShape, Game, PieceInstance } from './engine';
import { dist } from './geometry';
import { bodiesOf } from './stroke';
import type { PieceDef, Vec } from './types';

/**
 * The whistle. The engine makes one only on levels with `whistles`, which is how often it can be blown.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever is whistled at stops dead, in mid-air too, and stands for HOLD seconds. Then it drops from rest: how fast it had been going is
 *    forgotten. Stopping doesn't hurt it, so an egg held just above the ground survives any fall.
 *  - For as long as it stands it is as firm as a wall. Things land on it, lean on it and hang from it, and it breaks, burns and gets cut as ever.
 *    It weighs nothing on what is underneath, so a button comes up again and a lift stays where it is.
 *  - A second whistle at the same thing lets it go early, and is free.
 *  - It works on whatever can move, drawn shapes included, through chicken wire and in the dark. Not on animals who go where they like: the
 *    fox, the goat, the crow, the pig, dogs, sheep, and hens and chicks that walk. Nor on what is in a bubble, a beak or a cannon.
 *  - Nothing is won while anything stands still. The hen has to be where she belongs by herself.
 *  - A fox gets a hen who stands still in front of him. Anything else turns him back, and keeps a gate from closing.
 *  - A sleeping dog hears it, as far as LOUD from what it is meant for.
 */
export const HOLD = 3;
export const LOUD = 3;
/** A whistle this far beside something is still meant for it (m). */
export const EARSHOT = 0.6;

/** What a whistle can be meant for. */
export type Listener = PieceInstance | DrawnShape;

export interface Hold {
  of: Listener;
  bodies: Body[];
  /** By `Whistle.time`. */
  since: number;
}

/** Who has a will of their own. */
const isDeaf = ({ shape, follows, walks, rival }: PieceDef): boolean =>
  follows !== undefined || walks !== undefined || rival !== undefined || ['fox', 'goat', 'crow', 'pig', 'dog', 'sheep'].includes(shape.kind);

export const massOf = (body: Body): MassData => {
  const data = { mass: 0, center: new Vec2(0, 0), I: 0 };
  body.getMassData(data);
  return data;
};

export class Whistle {
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How many times it has been blown at something new. */
  used = 0;
  readonly holds: Hold[] = [];
  /** For the sounds: how often something was stopped, and let go of again. */
  readonly count = { halts: 0, setsFree: 0 };
  /** The bodies that stand still, for those who have to look out for them. */
  readonly still = new Set<Body>();
  /** A weight that isn't what the outline alone would make it (rockets.ts, for one), and what that would be. */
  private readonly weights = new Map<Body, { was: MassData; plain: number }>();

  constructor(
    private readonly game: Game,
    private readonly most: number,
  ) {}

  get left(): number {
    return this.most - this.used;
  }

  /** 1 when it has just been stopped, 0 when it is let go. */
  leftOf(hold: Hold): number {
    return Math.max(0, 1 - (this.time - hold.since) / HOLD);
  }

  /** The nearest thing to p that can be whistled at, or stands still already, and a spot on it. `loose` leaves out drawn shapes. */
  aim(p: Vec, reach = EARSHOT, loose = false): { of: Listener; at: Vec; far: number } | null {
    let best: { of: Listener; at: Vec; far: number } | null = null;
    for (const of of this.listeners(loose)) {
      for (const body of bodiesOfAny(of)) {
        for (let f = body.getFixtureList(); f; f = f.getNext()) {
          if (f.isSensor()) continue;
          const { far, middle } = gapTo(f, p);
          if (far > reach || (best && far >= best.far)) continue;
          best = { of, at: far > 0 ? middle : p, far };
        }
      }
    }
    return best;
  }

  /** Everything that would stop if it were whistled at now, and what has. */
  *listeners(loose = false): Generator<Listener> {
    const { pieces, drawn, bubbles } = this.game;
    for (const p of pieces) if (!isDeaf(p.def) && this.hears(p.body) && !bubbles?.holds(p.body)) yield p;
    if (!loose) for (const d of drawn) if (!d.gone && bodiesOf(d).some((b) => this.hears(b))) yield d;
  }

  private hears(body: Body): boolean {
    return body.isActive() && (body.isDynamic() || this.still.has(body));
  }

  holdOn(of: Listener): Hold | undefined {
    return this.holds.find((h) => h.of === of);
  }

  /** Whistle at whatever is at p. False if there is nothing, or if it has been blown often enough. */
  blow(p: Vec): boolean {
    const aim = this.aim(p);
    if (!aim) return false;
    const held = this.holdOn(aim.of);
    if (!held && this.left <= 0) return false;
    this.game.hush?.hear(aim.at, LOUD);
    if (held) {
      this.free(held);
      return true;
    }
    const bodies = bodiesOfAny(aim.of).filter((b) => b.isActive() && b.isDynamic());
    this.used++;
    this.count.halts++;
    this.holds.push({ of: aim.of, bodies, since: this.time });
    for (const body of bodies) this.stop(body);
    return true;
  }

  private stop(body: Body): void {
    const was = massOf(body);
    body.resetMassData();
    const plain = massOf(body);
    if (Math.abs(was.I - plain.I) > 1e-6 * was.I || dist([was.center.x, was.center.y], [plain.center.x, plain.center.y]) > 1e-6) this.weights.set(body, { was, plain: plain.mass });
    wakeAround(body);
    body.setKinematic();
    this.still.add(body);
    halt(body);
  }

  private free(hold: Hold): void {
    this.holds.splice(this.holds.indexOf(hold), 1);
    this.count.setsFree++;
    for (const body of hold.bodies) {
      this.still.delete(body);
      const weight = this.weights.get(body);
      this.weights.delete(body);
      if (!body.isKinematic()) continue;
      wakeAround(body);
      body.setDynamic();
      // Unless it has got another size meanwhile.
      if (weight && Math.abs(massOf(body).mass - weight.plain) < 1e-9) body.setMassData(weight.was);
      halt(body);
      body.setAwake(body.isActive());
    }
  }

  /** Right before the physics step: whatever else has a hand in how things move has none in these. */
  before(): void {
    for (const body of this.still) halt(body);
  }

  after(dt: number): void {
    this.time += dt;
    for (const h of [...this.holds]) if (this.time - h.since >= HOLD - 1e-9 || !h.bodies.some((b) => b.isActive())) this.free(h);
  }

  /** What stands still right in front of this fox, facing that way. The physics engine would let him walk through it, as neither of them can be pushed. */
  inFrontOf(fox: Body, dir: 1 | -1): Body | null {
    for (const body of this.still) if (body.isActive() && meets(fox, body, 0.04 * dir)) return body;
    return null;
  }
}

/** All the bodies of a piece or a shape. */
export const bodiesOfAny = (of: Listener): Body[] => ('def' in of ? [of.body] : bodiesOf(of));

export function halt(body: Body): void {
  body.setLinearVelocity(new Vec2(0, 0));
  body.setAngularVelocity(0);
}

/** What leans on it or hangs from it has to notice. */
export function wakeAround(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other?.isDynamic()) j.other.setAwake(true);
}

export function meets(a: Body, b: Body, dx: number): boolean {
  const { p, q } = a.getTransform();
  const moved = { p: new Vec2(p.x + dx, p.y), q };
  for (let f = a.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    for (let g = b.getFixtureList(); g; g = g.getNext()) if (!g.isSensor() && testOverlap(f.getShape(), 0, g.getShape(), 0, moved, b.getTransform())) return true;
  }
  return false;
}

/** How far it is from p to a fixture, 0 inside of it, and its middle, which is a spot that is on it for sure. */
function gapTo(f: Fixture, p: Vec): { far: number; middle: Vec } {
  const body = f.getBody();
  const l = body.getLocalPoint(new Vec2(p[0], p[1]));
  const q: Vec = [l.x, l.y];
  const { points, r } = outlineOf(f);
  const mid: Vec = [points.reduce((s, v) => s + v[0], 0) / points.length, points.reduce((s, v) => s + v[1], 0) / points.length];
  const m = body.getWorldPoint(new Vec2(mid[0], mid[1]));
  const middle: Vec = [m.x, m.y];
  if (points.length === 1) return { far: Math.max(0, dist(q, points[0]) - r), middle };
  let far = Infinity;
  let inside = true;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const [ex, ey, px, py] = [b[0] - a[0], b[1] - a[1], q[0] - a[0], q[1] - a[1]];
    if (ex * py - ey * px < 0) inside = false;
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
    far = Math.min(far, Math.hypot(px - t * ex, py - t * ey));
  });
  return { far: inside ? 0 : far, middle };
}

/** A fixture in its body's own frame: the corners, anticlockwise, or the middle of a circle and its radius. */
export function outlineOf(f: Fixture): { points: Vec[]; r: number } {
  const shape = f.getShape() as unknown as { m_vertices?: Vec2[]; m_p?: Vec2; m_radius: number };
  if (shape.m_vertices) return { points: shape.m_vertices.map((v): Vec => [v.x, v.y]), r: 0 };
  return { points: [[shape.m_p!.x, shape.m_p!.y]], r: shape.m_radius };
}

/** What a screen reader is told about it. */
export const describeWhistle = (times: number): string =>
  `You have a whistle, good for ${times === 1 ? 'one go' : `${times} goes`}. Once things move, tap one of them and it stands still for ${HOLD} seconds, even in mid-air. Then it drops. Another tap lets it go early.`;

import { BoxShape, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { Crate, Motion } from './crates';
import type { DrawnShape, PieceInstance, Pin } from './engine';
import type { Fires } from './fire';
import { DEG } from './geometry';
import type { Honey } from './honey';
import { heldTo, moveJoint } from './joints';
import { EARTH, weightIn } from './moon';
import type { Mushrooms } from './mushrooms';
import type { Paint } from './paint';
import type { Pond } from './pond';
import type { Ropes } from './rope';
import type { PieceDef, Vec } from './types';
import type { Yard } from './yard';

/**
 * Thin planks: what becomes of one that breaks. How hard a knock that takes is worked out in crates.ts, as for a crate. Levels
 * without any never create a Snaps at all.
 *
 * The rules, so that a player can plan around them:
 *  - It snaps right where it was hit, though never closer than STUB to an end. After that both halves hold: neither breaks again.
 *  - A loose one falls apart, and both halves are planks like any other.
 *  - One that is nailed to the board hangs on by a nail at either end. So each half swings down from its outer end, in front of
 *    whatever is there, until something stops it. A long half can reach a ledge and be a ramp to it, where a short one just dangles.
 *  - What was tied or stuck to it, or burning on it, goes with the half that it was on.
 *  - To a goal the plank itself is `broken` from then on, and nowhere. The halves have no names.
 *
 * The plank leaves the board, as a crate does, and the halves are two new pieces. So everything that knows about pieces knows
 * about halves.
 */

/** The shortest a half can be (m). Planks shorter than four times this break further in. */
const STUB = 0.3;
/** This much is lost at either side of the break (m), so that nailed halves don't hold each other up like an arch. */
const TRIM = 0.02;
/** A nail holds a half through anything fixed that comes this close to it (m). */
const BEHIND = 0.06;
/** Drag in a nail, as a share of the half's weight times its size: just enough for it to come to rest in the end. */
const NAIL_DRAG = 0.03;
/** And what takes the swing out of it, long or short, so that it is down after swinging past once (1/s, for one of 1 m). */
const SWING_DAMPING = 3.5;

/** What Snaps needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly pins: Pin[];
  readonly pond: Pond | null;
  readonly yard: Yard | null;
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
  readonly fires: Fires | null;
  readonly mushrooms: Mushrooms | null;
  readonly paint: Paint | null;
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1, h: 0.15 });

/** Where its nail is, for the half of a plank that was nailed down. In its own frame. */
export function nailOf(def: PieceDef): Vec {
  const { w, h } = sizeOf(def);
  const { broken = 1, along = w >= h } = def.half ?? {};
  const [long, thick] = along ? [w, h] : [h, w];
  const at = -broken * (long / 2 - Math.min(thick, long) / 2);
  return along ? [at, 0] : [0, at];
}

/** Give the half of a plank its outline. One that hangs is round where the nail is, so that it can turn whatever is next to it. */
export function shapeHalf(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  const { w, h } = sizeOf(def);
  if (!def.half?.hangs) {
    body.createFixture({ shape: new BoxShape(w / 2, h / 2), ...mat });
    return;
  }
  const { along, broken } = def.half;
  const nail = new Vec2(...nailOf(def));
  const [long, thick] = along ? [w, h] : [h, w];
  const r = Math.min(thick, long) / 2;
  const middle = (broken * r) / 2;
  const damping = SWING_DAMPING / Math.sqrt(long);
  body.setLinearDamping(damping);
  body.setAngularDamping(damping);
  const [hw, hh] = along ? [(long - r) / 2, thick / 2] : [thick / 2, (long - r) / 2];
  body.createFixture({ shape: new BoxShape(hw, hh, along ? new Vec2(middle, 0) : new Vec2(0, middle)), ...mat });
  body.createFixture({ shape: new CircleShape(nail, r), ...mat, density: 0 });
}

export class Snaps {
  /** What each hanging half swings in front of. */
  private readonly behind = new Map<Body, Set<Body>>();

  constructor(
    private readonly board: Board,
    /** Puts one more piece on the board. */
    private readonly add: (def: PieceDef) => PieceInstance,
  ) {
    // In free play a board can start out with halves on it.
    for (const { def, body } of board.pieces) if (def.half?.hangs) this.hang(def, body);
    board.world.on('pre-solve', (c: Contact) => {
      const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
      if (this.behind.get(a)?.has(b) || this.behind.get(b)?.has(a)) c.setEnabled(false);
    });
  }

  /** A plank has been taken off the board because it broke, `at` this spot. Put its halves there, moving as it does. */
  snap({ def, body }: Crate, at: Vec, { v, spin }: Motion): void {
    const { board } = this;
    const { w, h } = sizeOf(def);
    const along = w >= h;
    const [long, thick] = along ? [w, h] : [h, w];
    const stub = Math.min(STUB, long / 4);
    const cut = Math.min(long / 2 - stub, Math.max(stub - long / 2, along ? at[0] : at[1]));
    const angle = body.getAngle();
    const c = body.getWorldCenter();
    const flip = ([x, y]: Vec): Vec => (along ? [x, y] : [y, x]);

    const halves = ([-1, 1] as const).map((side, i) => {
      const [from, to] = side < 0 ? [-long / 2, cut - TRIM] : [cut + TRIM, long / 2];
      const size = to - from;
      const middle = flip([(from + to) / 2, 0]);
      const p = body.getWorldPoint(new Vec2(...middle));
      const [hw, hh] = flip([size, thick]);
      const half: PieceDef = {
        id: `${def.id}~${i + 1}`, shape: { kind: 'box', w: hw, h: hh }, x: p.x, y: p.y, angle: angle / DEG, skin: 'plank',
        half: { broken: side < 0 ? 1 : -1, along, ...(def.fixed ? { hangs: true } : {}) },
      };
      for (const key of ['density', 'friction', 'bounce', 'burns'] as const) if (def[key] !== undefined) half[key] = def[key];
      if (def.fixed) {
        const n = nailOf(half);
        const nail = body.getWorldPoint(new Vec2(middle[0] + n[0], middle[1] + n[1]));
        half.pivot = [nail.x, nail.y];
        // Weight times size, for a rod that is held at one end.
        half.pivotFriction = (NAIL_DRAG * EARTH * weightIn(this.board.world) * size * thick * (def.density ?? 1) * size) / Math.sqrt(3);
      }
      const piece = this.add(half);
      if (def.fixed) this.hang(half, piece.body);
      else {
        piece.body.setLinearVelocity(new Vec2(v[0] - spin * (p.y - c.y), v[1] + spin * (p.x - c.x)));
        piece.body.setAngularVelocity(spin);
      }
      board.pond?.join(half, piece.body);
      board.yard?.join(piece.body);
      board.mushrooms?.parted(body, piece.body);
      board.paint?.parted(body, piece.body);
      return { piece, middle };
    });

    const homeOf = (spot: Vec) => halves[(along ? spot[0] : spot[1]) < cut ? 0 : 1];
    for (const { joint, at: spot } of heldTo(board, body)) {
      const { piece, middle } = homeOf(spot);
      moveJoint(board, joint, body, piece.body, [spot[0] - middle[0], spot[1] - middle[1]]);
    }
    board.honey?.split(body, (spot) => homeOf(spot).piece.body);
    board.fires?.divide(body, halves.map((x) => x.piece));
  }

  /** Whatever the nail goes through is behind the half from now on. */
  private hang(def: PieceDef, body: Body): void {
    const { w, h } = sizeOf(def);
    const nail = body.getWorldPoint(new Vec2(...nailOf(def)));
    const round = new CircleShape(Math.min(w, h) / 2 + BEHIND);
    const place = new Transform();
    place.setNum(nail, 0);
    const found = new Set<Body>();
    for (const { body: other, def: its } of this.board.pieces) {
      if (other === body || other.isDynamic() || !other.isActive() || its.shape.kind === 'star') continue;
      for (let f = other.getFixtureList(); f; f = f.getNext()) {
        if (testOverlap(round, 0, f.getShape(), 0, place, other.getTransform())) found.add(other);
      }
    }
    this.behind.set(body, found);
  }
}

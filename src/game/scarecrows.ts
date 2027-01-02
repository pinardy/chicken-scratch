import { AABB, BoxShape, PolygonShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body } from 'planck';
import type { Game, PieceInstance } from './engine';
import { FLIGHT } from './foxes';
import { DEG } from './geometry';
import type { Part } from './parts';
import { pullAt } from './planets';
import { BOARD_W, type PieceDef, type Vec } from './types';
import type { Fox } from './yard';

/**
 * Scarecrows: those the player puts on the board, on levels with `scarecrows`, and those that stand there from the start (boxes with
 * `scarecrow`, which is how far they scare).
 *
 * The rules, so that a player can plan around them:
 *  - One is put down with a tap. It drops from the finger to whatever is below, and needs room for all of it and level footing under
 *    both feet. It can't go behind chicken wire. Before the first shape that sets nothing going; afterwards it can be done at any time.
 *  - Once down it stays where it is put. Undo takes it back.
 *  - It is POST.w wide and POST.h tall, loose like a bale, and made of straw: it weighs less than half a hen. What it looks like is what
 *    things bump into, so a line can lie on its arms or hook under one.
 *  - A push at its foot only shoves it along. What falls against its head or its arms knocks it over, and so does wind.
 *  - It scares as far as its ring, which is REACH around its middle for the player's own. Nothing shields it.
 *  - Once it leans more than LEAN it has fallen, and scares nobody ever again. One that is nailed to the board (`fixed`) never falls.
 *  - A fox on his round turns back where the ring begins, as he does at a light in the dark (lights.ts). A fox who is in the ring and
 *    not getting away from it, because he only stands there or has no room left to walk, runs off for good after FRIGHT seconds.
 *  - A crow takes nothing that lies in the ring (crow.ts), and one whose perch is in it flies off for good.
 *  - Nobody else minds: hens, chicks, goats, pigs, dogs, sheep and bees go about their business, and a goat butts it like anything else.
 */

/** The one the player puts down (m), and how far it scares. */
export const POST = { w: 0.5, h: 1.6 };
export const REACH = 2.5;
/** How far from upright it can lean before it counts as fallen (degrees). */
const LEAN = 50;
/** A fox who can't get away from one runs off after this long (s). */
export const FRIGHT = 1.5;
/** Walking away from it faster than this (m/s), he is getting away. */
const LEAVING = 0.1;
/** A tap this far into the ground still means on top of it (m). */
const LIFT = 0.5;
/** One foot may be this much lower than the other (m): a slope of about nine degrees. */
const UNEVEN = 0.08;
/** It is put this far above what it stands on (m), so that it touches nothing to begin with. */
const GAP = 0.01;
/** How much room it can do without on every side (m). */
const SKIN = 0.015;
/** How many rays look for the ground, across its width. */
const RAYS = 5;
/** What its foot weighs for its size, and the rest of it. Together that is less than half a hen, with the middle of it 0.7 m up. */
const FOOT_DENSITY = 1.5;
const STRAW_DENSITY = 0.4;

export interface Scarecrow extends PieceInstance {
  reach: number;
  /** The angle it was put up at (radians). */
  upright: number;
  fallen: boolean;
  /** The player put it down. */
  own: boolean;
}

/** Where a scarecrow would stand that is wanted at some place, and whether it can. */
export interface Spot {
  x: number;
  y: number;
  /** Radians. */
  angle: number;
  ok: boolean;
  /** What it would stand on. */
  on: Body | null;
}

/**
 * Its outline, for one that is one unit wide and one tall: what it looks like and what things bump into. The foot comes first.
 * Each part is convex and counter-clockwise.
 */
const box = (x0: number, y0: number, x1: number, y1: number): Vec[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const HEAD: Vec[] = Array.from({ length: 8 }, (_, i): Vec => [0.28 * Math.cos(((i + 0.5) * Math.PI) / 4), 0.27 + 0.095 * Math.sin(((i + 0.5) * Math.PI) / 4)]);
const PARTS: Vec[][] = [
  box(-0.44, -0.5, 0.44, -0.4125),
  // The pole, the coat and the arms.
  box(-0.12, -0.4125, 0.12, 0.04),
  [[-0.29, -0.2], [0.29, -0.2], [0.24, 0.0625], [-0.24, 0.0625]],
  box(-0.5, 0.0625, 0.5, 0.1875),
  HEAD,
  // The brim of its hat and the crown.
  box(-0.5, 0.335, 0.5, 0.39),
  [[-0.32, 0.39], [0.32, 0.39], [0.19, 0.5], [-0.19, 0.5]],
];
/** Once round all of them, for the painter. */
const RIGHT: Vec[] = [
  [0.44, -0.5], [0.44, -0.4125], [0.12, -0.4125], [0.12, -0.2], [0.29, -0.2], [0.24, 0.0625], [0.5, 0.0625], [0.5, 0.1875], [0.122, 0.1875],
  [0.2587, 0.2336], [0.2587, 0.3064], [0.175, 0.335], [0.5, 0.335], [0.5, 0.39], [0.32, 0.39], [0.19, 0.5],
];
const OUTLINE: Vec[] = [...RIGHT, ...RIGHT.map(([x, y]): Vec => [-x, y]).reverse()];

/** The parts of one that is as big as this, in its own frame. */
export function scarecrowParts({ shape }: Pick<PieceDef, 'shape'>): Vec[][] {
  const { w, h } = shape.kind === 'box' ? shape : POST;
  return PARTS.map((part) => part.map(([x, y]): Vec => [x * w, y * h]));
}

/** The edge of one that is as big as this, in its own frame. */
export function scarecrowOutline({ shape }: Pick<PieceDef, 'shape'>): Vec[] {
  const { w, h } = shape.kind === 'box' ? shape : POST;
  return OUTLINE.map(([x, y]): Vec => [x * w, y * h]);
}

/** What a scarecrow is made of. Its foot keeps it on its feet; nailed to the board it needs none. */
export function shapeScarecrow(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  scarecrowParts(def).forEach((part, i) => {
    body.createFixture({ ...mat, shape: new PolygonShape(part.map(([x, y]) => new Vec2(x, y))), density: i === 0 ? FOOT_DENSITY : STRAW_DENSITY });
  });
}

export class Scarecrows implements Part {
  /** How many the player has left to put down. */
  left: number;
  /** Every one on the board, fallen or not. */
  readonly all: Scarecrow[] = [];
  /** Foxes who have run off, for the painter (see render/fox.ts). */
  readonly runaways: Fox[] = [];
  /** Where the player's finger is with one in hand. Only for show (render/scarecrow.ts). */
  aim: Vec | null = null;
  /** What has happened so far that can be heard: numbers that only go up (see gameSounds.ts). */
  readonly count = { scarecrowsPut: 0, scarecrowsDown: 0, foxesShooed: 0 };

  /** How long each fox has been in a ring without getting away. */
  private readonly fear = new Map<Fox, number>();

  constructor(
    protected readonly game: Game,
    total: number,
    private readonly add: (def: PieceDef) => PieceInstance,
    private readonly wired: (at: Vec) => boolean,
  ) {
    this.left = total;
    for (const p of game.pieces) if (p.def.scarecrow) this.all.push({ ...p, prev: p.prev, reach: p.def.scarecrow, upright: p.body.getAngle(), fallen: false, own: false });
    const { yard } = game;
    if (yard) {
      // Together with the lights, if it is dark as well.
      const lights = yard.shuns;
      yard.shuns = (nose, dir) => Boolean(lights?.(nose, dir)) || this.ahead(nose, dir);
    }
  }

  // ------------------------------------------------------------- who is scared

  /** The ones that stand, and so scare. */
  get standing(): Scarecrow[] {
    return this.all.filter((s) => !s.fallen && s.body.isActive());
  }

  /** Whether this place is in the ring of one that stands. */
  scares([x, y]: Vec): boolean {
    return this.standing.some(({ body, reach }) => Math.hypot(body.getPosition().x - x, body.getPosition().y - y) <= reach);
  }

  /** Whether a crow would leave this alone. */
  guards(body: Body): boolean {
    const { x, y } = body.getWorldCenter();
    return this.scares([x, y]);
  }

  /** Whether a fox with his nose here, facing that way, has one ahead of him that he won't go nearer to. */
  private ahead([x, y]: Vec, dir: 1 | -1): boolean {
    return this.standing.some(({ body, reach }) => {
      const at = body.getPosition();
      return (at.x - x) * dir > 0 && Math.hypot(at.x - x, at.y - y) <= reach;
    });
  }

  // ------------------------------------------------------------ putting down

  /** Which way a thing falls at this spot, as far as that is not simply down: up in an upside-down zone, and to the ground of a little planet. */
  private fallAt([x, y]: Vec): Vec {
    const pull = pullAt(this.game.world, x, y);
    if (pull && pull.share > 0.5) {
      const size = Math.hypot(pull.x, pull.y);
      if (size > 0) return [pull.x / size, pull.y / size];
    }
    const up = this.game.upside?.zones.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    return [0, up ? 1 : -1];
  }

  /** Where one would stand that is put down with the finger at p, and whether it can. Depends on p and on the board as it is, and on nothing else. */
  spot(p: Vec): Spot {
    const { game } = this;
    const { w, h } = POST;
    const [dx, dy] = this.fallAt(p);
    const straight = dx === 0;
    const x = straight ? Math.min(BOARD_W - w / 2 - GAP, Math.max(w / 2 + GAP, p[0])) : p[0];
    const y = Math.min(game.height, Math.max(0, p[1]));
    // Across its feet, with up being away from where things fall.
    const [nx, ny] = [-dy, dx];
    const angle = Math.atan2(dx, -dy);
    const far = game.height + LIFT + 2;
    const ground = { near: Infinity, body: null as Body | null };
    let low = 0;
    for (let i = 0; i < RAYS; i++) {
      const off = (i / (RAYS - 1) - 0.5) * (w - 0.04);
      const from = new Vec2(x - dx * LIFT + nx * off, y - dy * LIFT + ny * off);
      const seen = { t: Infinity, body: null as Body | null };
      game.world.rayCast(from, new Vec2(from.x + dx * far, from.y + dy * far), (f, _point, _normal, fraction) => {
        if (f.isSensor()) return -1;
        seen.t = fraction * far;
        seen.body = f.getBody();
        return fraction;
      });
      if (seen.t < ground.near) Object.assign(ground, { near: seen.t, body: seen.body });
      // Only the feet have to stand on something: it can bridge a gap.
      if (i === 0 || i === RAYS - 1) low = Math.max(low, seen.t);
    }
    const { near, body: on } = ground;
    if (!on) return { x: x - (dx * h) / 2, y: y - (dy * h) / 2, angle, ok: false, on };
    const up = near - LIFT - GAP - h / 2;
    const at: Vec = [x + dx * up, y + dy * up];
    return { x: at[0], y: at[1], angle, ok: low - near <= UNEVEN && this.fits(at, angle), on };
  }

  /** Whether there is room for all of it there, and none of it is behind chicken wire. */
  private fits([x, y]: Vec, angle: number): boolean {
    const { w, h } = POST;
    // A little smaller than it is: to planck, shapes that lie closer together than its margin overlap already.
    const shape = new BoxShape(w / 2 - SKIN, h / 2 - SKIN);
    const place = new Transform(new Vec2(x, y), angle);
    const box = new AABB();
    shape.computeAABB(box, place, 0);
    const { lowerBound: lo, upperBound: hi } = box;
    if (lo.x < 0 || hi.x > BOARD_W) return false;
    for (let i = 0; i <= 4; i++) for (const side of [lo.x, hi.x, x]) if (this.wired([side, lo.y + ((hi.y - lo.y) * i) / 4])) return false;
    let free = true;
    this.game.world.queryAABB(box, (f) => {
      if (f.isSensor()) return true;
      const theirs = f.getBody().getTransform();
      for (let k = f.getShape().getChildCount(); k-- > 0 && free; ) free = !testOverlap(shape, 0, f.getShape(), k, place, theirs);
      return free;
    });
    return free;
  }

  /** Put one down at this place. False if there is no room for it there, or none are left. */
  put(at: Vec): boolean {
    if (this.left <= 0) return false;
    const spot = this.spot(at);
    if (!spot.ok) return false;
    const { game } = this;
    const own = this.all.filter((s) => s.own).length;
    // No piece of a level can have a name like this one, nor can half a plank (snaps.ts).
    const def: PieceDef = { id: `~scarecrow${own + 1}`, shape: { kind: 'box', ...POST }, x: spot.x, y: spot.y, scarecrow: REACH };
    if (spot.angle) def.angle = spot.angle / DEG;
    const piece = this.add(def);
    // On something that is on the move it goes along from the start.
    if (game.status === 'running' && !spot.on!.isStatic()) piece.body.setLinearVelocity(spot.on!.getLinearVelocityFromWorldPoint(new Vec2(spot.x, spot.y)));
    game.pond?.join(def, piece.body);
    game.yard?.join(piece.body);
    this.all.push({ ...piece, prev: piece.prev, reach: REACH, upright: piece.body.getAngle(), fallen: false, own: true });
    this.left--;
    this.aim = null;
    this.count.scarecrowsPut++;
    return true;
  }

  // ---------------------------------------------------------------- stepping

  before(dt: number, running: boolean): void {
    for (const f of this.runaways) {
      // Not in the step he left in, as the solver still holds on to what touched him then.
      if (f.body.isActive()) leave(f.body);
      f.scare!.since += dt;
    }
    if (!running) return;
    const standing = this.standing;
    for (const f of this.game.yard?.foxes ?? []) {
      if (f.def.shape.kind !== 'fox' || f.scare?.fled || !f.body.isActive()) continue;
      const { x, y } = f.body.getPosition();
      let [far, away] = [Infinity, 0];
      for (const { body, reach } of standing) {
        const [dx, dy] = [x - body.getPosition().x, y - body.getPosition().y];
        const d = Math.hypot(dx, dy);
        if (d > reach || d >= far) continue;
        const v = f.body.getLinearVelocity();
        [far, away] = [d, d > 1e-6 ? (v.x * dx + v.y * dy) / d : 0];
      }
      // Asleep he sees nothing.
      if (far === Infinity || f.asleep) {
        this.fear.delete(f);
        continue;
      }
      // On his way out he is doing what it wants of him already.
      const time = (this.fear.get(f) ?? 0) + (away > LEAVING ? 0 : dt);
      this.fear.set(f, time);
      if (time >= FRIGHT) this.chase(f);
    }
    for (const c of this.game.crows?.crows ?? []) if (c.mood === 'sits' && this.scares(c.seat)) this.game.crows!.shoo(c.body);
  }

  after(_dt: number, _running: boolean): void {
    for (const s of this.all) {
      if (s.fallen || !s.body.isDynamic()) continue;
      const lean = Math.abs(Math.atan2(Math.sin(s.body.getAngle() - s.upright), Math.cos(s.body.getAngle() - s.upright)));
      if (lean <= LEAN * DEG) continue;
      s.fallen = true;
      this.count.scarecrowsDown++;
    }
  }

  /** The same way out as from high water (flood.ts). */
  private chase(f: Fox): void {
    this.fear.delete(f);
    this.count.foxesShooed++;
    if (f.scare) Object.assign(f.scare, { fled: true, since: 0 });
    else {
      f.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
      this.runaways.push(f);
    }
  }

  /** True while a fox can be seen running from one. */
  get busy(): boolean {
    return this.runaways.some((f) => f.scare!.since < FLIGHT);
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return false;
  }

  /** Changes whenever there is something new to see of them while nothing moves. */
  get notch(): string {
    return `${this.all.length}${this.all.map((s) => (s.fallen ? 'f' : 's')).join('')}${this.aim ? this.aim.join(' ') : ''}`;
  }
}

function leave(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setActive(false);
}

/** What a screen reader is told about the ones that stand there from the start. */
export function describeScarecrows({ all }: Scarecrows): string {
  const theirs = all.filter((s) => !s.own);
  if (!theirs.length) return '';
  const nailed = theirs.every((s) => s.def.fixed);
  const what = theirs.length === 1 ? 'A scarecrow stands on the board' : `${theirs.length} scarecrows stand on the board`;
  return `${what}. Foxes and crows keep out of ${theirs.length === 1 ? 'its' : 'their'} reach${nailed ? '' : `, until something knocks ${theirs.length === 1 ? 'it' : 'one'} over`}.`;
}

import { AABB, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Fixture, World } from 'planck';
import { BIRD, facing } from './animals';
import { HEN } from './crates';
import type { DrawnShape } from './engine';
import type { Fires } from './fire';
import type { Flood } from './flood';
import { isLit, lightsOf } from './lights';
import { isMudGrip } from './mud';
import type { Rockets } from './rockets';
import { bodiesOf } from './stroke';
import { BOARD_W, type PieceDef, type Rect, type Vec } from './types';

/**
 * The crow. The engine calls `before` as the last thing ahead of a physics step; levels without a crow never create a Crows
 * at all.
 *
 * The rules, so that a player can plan around them:
 *  - He takes what lies still, is no longer than he is, and lighter than a hen: chicks, eggs, corn-sized things, small balls and
 *    small drawn shapes. Never a hen, whatever her size, and nothing that is pinned, tied, stuck, alight or in the water.
 *  - He only knows of what he can see from his perch, however far off. Anything solid in between hides it: a lid over an egg will
 *    do. Chicken wire doesn't. At night he sees what is in the light, and nothing else.
 *  - Shiny things first, which is metal, and among those as well as the rest the nearest. He looks at it for a moment
 *    before he sets off, and in that time something better can still turn up.
 *  - He flies in a straight line, and so does what he carries, through everything. Nothing touches it meanwhile, not even the fox.
 *  - At `drops` he lets go, and it falls from there. If there is something in the way, he does so right above that.
 *  - He takes each thing once, and leaves it alone afterwards. So he does with what lies where he takes things from the start.
 *  - If it is gone, tied, burning or on the move by the time he gets there, or he loses it on the way, he goes home without.
 *  - He won't get his feet wet. Once a flood is up to his perch he flies off for good, though not without what he has set out for.
 *  - He takes nothing from within reach of a scarecrow (scarecrows.ts), and leaves for good if his perch is.
 *  - His perch is always there. He is only as long as he sits on it, and has to wait with that if something is in his place.
 */

/** Slower than this (m/s), for this long (s), and a thing lies still. */
const STILL = 0.5;
const LULL = 0.4;
/** Once he is on his way it has to be faster than this (m/s) to get away from him. */
const ESCAPES = 1.5;
/** How long he looks at a thing before he takes off (s), and how long it takes to pick it up and to let go. */
const LOOK = 0.8;
const GRAB = 0.25;
/** His speed (m/s), and how fast he gets there (m/s^2). */
const FLY = 6;
const RISE = 10;
/** After this many flights for nothing he forgets about a thing. */
const TRIES = 3;
/** What is within this distance (m) of where he takes things is his already. */
const HIS = 0.5;
/** How far up he looks for a free spot to let go, and in what steps (m). */
const HIGHER = 4;
const NOTCH = 0.1;
/** At least this long (s) between two caws. */
const CAW_GAP = 4;

export interface Crow {
  def: PieceDef;
  body: Body;
  w: number;
  /** Where he belongs, and which way he looks there. */
  seat: Vec;
  dir: 1 | -1;
  drops: Vec;
  /** Where he is and was a step ago, for smooth painting, and which way he flies. */
  at: Vec;
  prev: Vec;
  way: 1 | -1;
  /** On his perch, on his way to something, on his way with it, on his way home, or off for good. */
  mood: 'sits' | 'out' | 'carries' | 'home' | 'off';
  /** What he has his eye on, or has in his claws, and where that is as seen from him. */
  prey: Body | null;
  grip: Vec;
  /** How far above `drops` he has to let go, as there is something in the way. */
  above: number;
  /** Seconds until he does the next thing. */
  wait: number;
  pace: number;
  /** Seconds in the air, for his wings. */
  flown: number;
  /** Whether he is as solid as he looks: on his perch, with nothing else in his place. */
  solid: boolean;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body; prev: { x: number; y: number; a: number } }>;
  readonly drawn: DrawnShape[];
  readonly fires: Fires | null;
  readonly rockets: Rockets | null;
  readonly flood: Flood | null;
  readonly pond: { readonly water: Rect[] } | null;
  readonly height: number;
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly bubbles: { holds(body: Body): boolean } | null;
  readonly whistles?: { still: ReadonlySet<Body> } | null;
  readonly scarecrows?: { guards(body: Body): boolean } | null;
  readonly level: { free?: boolean; dark?: boolean };
}

const isShiny = (def?: PieceDef) => Boolean(def?.metal || def?.key);
const isHen = ({ shape, metal, fire, planet, key, firefly, inkDrop, skin }: PieceDef) => shape.kind === 'ball' && !metal && !fire && !planet && !key && !firefly && !inkDrop && (skin ?? 'hen') === 'hen';

export class Crows {
  readonly crows: Crow[] = [];
  /** For the sounds: how often one has called, taken something and let go of it. */
  readonly count = { caws: 0, grabs: 0, letGos: 0 };

  private time = 0;
  private cawed = -Infinity;
  /** How long each thing has lain still. */
  private readonly lulls = new Map<Body, number>();
  /** What they have had, and how often they have flown out for a thing in vain. */
  readonly had = new Set<Body>();
  private readonly tries = new Map<Body, number>();
  private readonly defs = new Map<Body, PieceDef>();

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (def.shape.kind !== 'crow') continue;
      const seat: Vec = [def.x, def.y];
      const dir = facing(def);
      this.crows.push({
        def, body, w: def.shape.w, seat, dir, drops: def.drops ?? seat, at: seat, prev: seat, way: dir, mood: 'sits',
        prey: null, grip: [0, 0], above: 0, wait: 0, pace: 0, flown: 0, solid: true,
      });
    }
    // What he carries goes through everything.
    board.world.on('pre-solve', (c) => {
      if (this.carries(c.getFixtureA().getBody()) || this.carries(c.getFixtureB().getBody())) c.setEnabled(false);
    });
  }

  /** Is this in the claws of one of them? */
  carries(body: Body): boolean {
    return this.crows.some((c) => c.mood === 'carries' && c.prey === body);
  }

  /** True while one of them is up to something. */
  get busy(): boolean {
    return this.crows.some((c) => (c.mood === 'off' ? c.at[1] < this.offBoard : c.mood !== 'sits' || c.prey));
  }

  /** Last thing ahead of a physics step, as nothing else has a say in where he goes. After the attempt he takes nothing new. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    this.watch(dt);
    for (const c of this.crows) {
      c.prev = c.at;
      c.wait = Math.max(0, c.wait - dt);
      switch (c.mood) {
        case 'sits':
          this.sit(c, running);
          break;
        case 'out':
          this.goOut(c, dt);
          break;
        case 'carries':
          this.carry(c, dt);
          break;
        case 'off':
          this.fly(c, [c.at[0], this.offBoard], dt);
          break;
        case 'home':
          if (!c.wait && this.isFlooded(c)) c.mood = 'off';
          if (c.wait || c.mood === 'off' || !this.fly(c, c.seat, dt)) break;
          c.mood = 'sits';
          c.pace = 0;
      }
      if (c.mood !== 'sits') c.flown += dt;
    }
  }

  /** How high up he is out of sight. */
  private get offBoard(): number {
    return this.board.height + 1.5;
  }

  private isFlooded({ seat, w }: Crow): boolean {
    return (this.board.flood?.deep ?? 0) > seat[1] - 0.4 * w;
  }

  /** What this is. Planks turn into two on the way, so there can be more pieces than there were. */
  private defOf(body: Body): PieceDef | undefined {
    const { pieces } = this.board;
    if (this.defs.size < pieces.length) for (const p of pieces) this.defs.set(p.body, p.def);
    return this.defs.get(body);
  }

  /** Notes how long everything loose has been lying still. */
  private watch(dt: number): void {
    for (const b of this.things()) {
      const still = !b.isAwake() || b.getLinearVelocity().length() < STILL;
      this.lulls.set(b, still ? (this.lulls.get(b) ?? 0) + dt : 0);
    }
  }

  private *things(): Generator<Body> {
    for (const { body } of this.board.pieces) if (body.isDynamic()) yield body;
    for (const d of this.board.drawn) if (!d.gone && !d.rope) yield* bodiesOf(d);
  }

  // --------------------------------------------------------------- choosing

  /** What he would go for now. Before anything moves, what he will have his eye on first: `ready` is what the others have picked by then. */
  choose(crow: Crow, ready?: ReadonlyArray<Body | null>): Body | null {
    const { level } = this.board;
    const lights = level.dark ? lightsOf(this.board) : null;
    const all: Array<{ body: Body; shiny: boolean; far: number }> = [];
    for (const body of this.things()) {
      if (!ready && (this.lulls.get(body) ?? 0) < LULL) continue;
      if (!this.wants(crow, body) || this.crows.some((c) => c !== crow && c.prey === body) || ready?.includes(body)) continue;
      const { x, y } = body.getWorldCenter();
      if (lights && !isLit(lights, [x, y])) continue;
      all.push({ body, shiny: isShiny(this.defOf(body)), far: Math.hypot(x - crow.seat[0], y - crow.seat[1]) });
    }
    all.sort((a, b) => Number(b.shiny) - Number(a.shiny) || a.far - b.far);
    return all.find(({ body }) => this.sees(crow, body))?.body ?? null;
  }

  private wants(crow: Crow, body: Body): boolean {
    const def = this.defOf(body);
    if ((def && isHen(def)) || !this.canTake(body) || body.getMass() >= HEN || sizeOf(body) > crow.w) return false;
    if ((this.tries.get(body) ?? 0) >= TRIES) return false;
    const { x, y } = body.getWorldCenter();
    // In free play there is no end to it, as long as it gets well away from there again.
    if (this.had.has(body) && !(this.board.level.free && Math.abs(x - crow.drops[0]) > 1.5)) return false;
    return Math.hypot(x - crow.drops[0], y - crow.drops[1]) > HIS;
  }

  /** Whether nothing holds it, and it isn't on fire. */
  private isLoose(body: Body): boolean {
    const { fires, honey, drawn, rockets } = this.board;
    if (!body.isActive() || isHeld(body) || this.board.bubbles?.holds(body) || this.board.whistles?.still.has(body) || (honey && honey.clump(body)?.length !== 1)) return false;
    if (fires?.isBurning(body) || rockets?.isBurning(body) || this.defOf(body)?.fire) return false;
    const shape = fires && drawn.find((d) => bodiesOf(d).includes(body));
    return !(shape && fires.fuseOf(shape)?.bits.some((b) => b.body === body && b.litAt !== null));
  }

  private canTake(body: Body): boolean {
    const { x, y } = body.getWorldCenter();
    return this.isLoose(body) && !this.board.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) && !this.board.scarecrows?.guards(body);
  }

  private sees(crow: Crow, body: Body): boolean {
    let open = true;
    this.board.world.rayCast(this.eyeOf(crow), body.getWorldCenter(), (f) => {
      if (f.isSensor() || f.getBody() === body || f.getBody() === crow.body) return -1;
      open = false;
      return 0;
    });
    return open;
  }

  private eyeOf({ body, w, dir }: Crow): Vec2 {
    return body.getWorldPoint(new Vec2(dir * 0.24 * w, 0.2 * w));
  }

  // ----------------------------------------------------------------- flying

  private sit(c: Crow, running: boolean): void {
    if (this.isFlooded(c)) {
      this.harden(c, false);
      Object.assign(c, { mood: 'off', prey: null, pace: 0 });
      return;
    }
    if (!c.solid && this.isFree(c)) this.harden(c, true);
    const next = running ? this.choose(c) : null;
    if (next && !c.prey) c.wait = LOOK;
    c.prey = next;
    if (!next || c.wait) return;
    c.mood = 'out';
    c.pace = 0;
    this.harden(c, false);
    if (this.time - this.cawed < CAW_GAP) return;
    this.cawed = this.time;
    this.count.caws++;
  }

  private goOut(c: Crow, dt: number): void {
    const { prey } = c;
    if (!prey || !this.isThere(prey) || !this.canTake(prey) || prey.getLinearVelocity().length() > ESCAPES) {
      if (prey) this.tries.set(prey, (this.tries.get(prey) ?? 0) + 1);
      this.goHome(c, 0);
      return;
    }
    const { x, y } = prey.getWorldCenter();
    const up = topOf(prey) - y + 0.3 * c.w;
    if (!this.fly(c, [x, y + up], dt)) return;
    const p = prey.getPosition();
    // Whatever rests on it has to notice, and it no longer belongs to the mud.
    for (let j = prey.getJointList(); j; j = j.next ?? null) if (isMudGrip(j.joint!)) this.board.world.destroyJoint(j.joint!);
    wakeAround(prey);
    prey.setKinematic();
    prey.setLinearVelocity(new Vec2(0, 0));
    prey.setAngularVelocity(0);
    c.grip = [p.x - c.at[0], p.y - c.at[1]];
    c.mood = 'carries';
    c.above = 0;
    c.wait = GRAB;
    c.pace = 0;
    this.had.add(prey);
    this.count.grabs++;
  }

  private carry(c: Crow, dt: number): void {
    const { prey } = c;
    if (!prey || !this.isThere(prey) || !this.isLoose(prey)) {
      if (prey?.isKinematic()) this.release(prey);
      this.goHome(c, 0);
      return;
    }
    const goal = this.spotFor(c, prey);
    const there = !c.wait && this.fly(c, [goal[0] - c.grip[0], goal[1] - c.grip[1]], dt);
    const p = prey.getPosition();
    prey.setLinearVelocity(new Vec2((c.at[0] + c.grip[0] - p.x) / dt, (c.at[1] + c.grip[1] - p.y) / dt));
    prey.setAwake(true);
    // One more step to get there.
    if (!there || Math.hypot(c.at[0] - c.prev[0], c.at[1] - c.prev[1]) > 1e-6) return;
    this.release(prey);
    this.count.letGos++;
    this.goHome(c, GRAB);
  }

  private release(prey: Body): void {
    prey.setDynamic();
    prey.setLinearVelocity(new Vec2(0, 0));
    prey.setAngularVelocity(0);
    prey.setAwake(true);
    this.lulls.set(prey, 0);
  }

  private goHome(c: Crow, wait: number): void {
    c.mood = 'home';
    c.prey = null;
    c.wait = wait;
    c.pace = 0;
  }

  /** Lightning has struck this (storm.ts). If it is a crow on his perch, he has had enough. */
  shoo(body: Body): void {
    const c = this.crows.find((o) => o.body === body && o.mood === 'sits');
    if (!c) return;
    this.harden(c, false);
    Object.assign(c, { mood: 'off', prey: null, pace: 0 });
    this.count.caws++;
  }

  /** One step towards a place. True once he is there. */
  private fly(c: Crow, [x, y]: Vec, dt: number): boolean {
    const [dx, dy] = [x - c.at[0], y - c.at[1]];
    const far = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.02) c.way = dx < 0 ? -1 : 1;
    // He slows down again in time.
    c.pace = Math.min(FLY, c.pace + RISE * dt, 0.4 + 3.5 * far);
    if (far <= c.pace * dt) {
      c.at = [x, y];
      return true;
    }
    c.at = [c.at[0] + (dx / far) * c.pace * dt, c.at[1] + (dy / far) * c.pace * dt];
    return false;
  }

  /** Still on the board, and not cut up or burnt to something else? */
  private isThere(body: Body): boolean {
    return body.isActive() && (this.defOf(body) !== undefined || this.board.drawn.some((d) => !d.gone && bodiesOf(d).includes(body)));
  }

  /** Where the body has to be to let go of it: its middle at `drops`, or as little above that as there is room. */
  private spotFor(c: Crow, prey: Body): Vec {
    const p = prey.getPosition();
    const { lowerBound: lo, upperBound: hi } = boxOf(prey);
    const [hw, hh] = [(hi.x - lo.x) / 2, (hi.y - lo.y) / 2];
    const x = Math.min(BOARD_W - hw - 0.02, Math.max(hw + 0.02, c.drops[0])) + p.x - (lo.x + hi.x) / 2;
    const y = Math.max(hh + 0.01, c.drops[1]) + p.y - (lo.y + hi.y) / 2;
    // From afar there is nothing to see yet, and things may still change. He never goes lower again, so it does come to an end.
    if (Math.hypot(p.x - x, p.y - y) < HIGHER) {
      while (c.above < HIGHER && !this.hasRoom(prey, new Vec2(x, y + c.above), prey.getAngle())) c.above += NOTCH;
    }
    return [x, y + c.above];
  }

  private hasRoom(body: Body, at: Vec2, angle: number, mine: (f: Fixture) => boolean = (f) => !f.isSensor()): boolean {
    const place = new Transform();
    place.set(at, angle);
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (!mine(f)) continue;
      const shape = f.getShape();
      const box = new AABB();
      shape.computeAABB(box, place, 0);
      let free = true;
      this.board.world.queryAABB(box, (other) => {
        const o = other.getBody();
        if (o === body || other.isSensor() || !o.isActive()) return true;
        free = !testOverlap(shape, 0, other.getShape(), 0, place, o.getTransform());
        return free;
      });
      if (!free) return false;
    }
    return true;
  }

  private isFree({ body }: Crow): boolean {
    return this.hasRoom(body, body.getPosition(), body.getAngle(), (f) => f.getUserData() === BIRD);
  }

  private harden(c: Crow, solid: boolean): void {
    c.solid = solid;
    if (!solid) wakeAround(c.body);
    for (let f = c.body.getFixtureList(); f; f = f.getNext()) if (f.getUserData() === BIRD) f.setSensor(!solid);
  }

  /** For free play: go on from another board, on which the same crows live. */
  adopt(old: Crows, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.cawed = old.cawed;
    Object.assign(this.count, old.count);
    for (const b of old.had) if (twin(b)) this.had.add(twin(b)!);
    for (const [b, n] of old.lulls) if (twin(b)) this.lulls.set(twin(b)!, n);
    for (const [b, n] of old.tries) if (twin(b)) this.tries.set(twin(b)!, n);
    for (const c of this.crows) {
      const was = old.crows.find((o) => twin(o.body) === c.body);
      if (!was) continue;
      const { at, prev, way, mood, grip, above, wait, pace, flown } = was;
      const prey = (was.prey && twin(was.prey)) ?? null;
      Object.assign(c, { at, prev, way, mood, grip, above, wait, pace, flown, prey });
      if (!was.solid) this.harden(c, false);
      if (mood === 'carries' && prey) {
        prey.setKinematic();
        prey.setLinearVelocity(was.prey!.getLinearVelocity());
      } else if (mood === 'carries') this.goHome(c, 0);
    }
  }
}

/** Pinned, tied, on a pivot or in someone's hand. What is only stuck in the mud is none of those. */
function isHeld(body: Body): boolean {
  for (let j = body.getJointList(); j; j = j.next ?? null) if (!isMudGrip(j.joint!)) return true;
  return false;
}

function wakeAround(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
}

function boxOf(body: Body): AABB {
  const all = new AABB(new Vec2(Infinity, Infinity), new Vec2(-Infinity, -Infinity));
  const box = new AABB();
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    f.getShape().computeAABB(box, body.getTransform(), 0);
    all.combine(box);
  }
  return all;
}

const topOf = (body: Body): number => boxOf(body).upperBound.y;

/** The longest it is, whichever way round it lies. */
function sizeOf(body: Body): number {
  let size = 0;
  const all = [...corners(body)];
  for (const a of all) for (const b of all) size = Math.max(size, Math.hypot(a.x - b.x, a.y - b.y) + a.r + b.r);
  return size;
}

/** The corners of everything a body is made of, in its own frame, and how far it is rounded beyond them. */
function* corners(body: Body): Generator<{ x: number; y: number; r: number }> {
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const s = f.getShape() as unknown as { m_type: string; m_p?: Vec2; m_radius: number; m_vertices?: Vec2[] };
    if (s.m_p) yield { x: s.m_p.x, y: s.m_p.y, r: s.m_radius };
    else for (const { x, y } of s.m_vertices ?? []) yield { x, y, r: 0 };
  }
}

/** What a screen reader is told about them. */
export function describeCrows({ crows }: Crows): string {
  const side = ({ drops: [x, y], seat }: Crow) => `${x < seat[0] - 0.5 ? 'to his left' : x > seat[0] + 0.5 ? 'to his right' : 'near him'}, ${Math.round(y)} ${Math.round(y) === 1 ? 'metre' : 'metres'} up`;
  return crows.map((c) => `A crow fetches small things that lie still, shiny ones first, and drops them ${side(c)}.`).join(' ');
}

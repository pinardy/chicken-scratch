import type { Body, Contact } from 'planck';
import type { Game } from './engine';
import { FLIGHT } from './foxes';
import { DEG } from './geometry';
import type { Part } from './parts';
import { upOn, wayTo } from './planets';
import { HALF } from './stroke';
import { upright } from './tilt';
import { turnOf } from './turns';
import type { PieceDef } from './types';
import type { Fox } from './yard';

/**
 * Rival roosters (balls with `rival`). The engine makes this only on levels that have one.
 *
 * The rules, so that a player can plan around them:
 *  - From the first shape on he walks towards what he is after, at his own steady pace. He only knows left and right: he walks until he is
 *    right above or below it, and off any edge on the way. He never jumps.
 *  - If he touches it, the level is lost. There is no other way for him to win, and nothing that he does is a win for the player.
 *  - He walks as the chicks do (followers.ts): up anything a bit less steep than 55 degrees, over a line that lies flat, and no higher than
 *    a step of a hand's width. Whatever is taller is in his way. He leans on it and waits, and walks on when it is gone.
 *  - He is no stronger than his grip. He weighs what a hen does, so he pushes along what is lighter than that and isn't held by anything:
 *    a ball, a short line, a line that only stands there. On ice he gets nowhere.
 *  - He stands on his own two feet and never rolls. In the air and in the water he goes wherever he is taken. Once the attempt is over he
 *    stands still.
 *  - He is nobody's hen: no chick follows him, no basket is full with him, and fire, lightning and high water don't end the attempt for
 *    him. A fox who gets hold of him runs off with him for good, and then both are gone.
 *
 * The legs are the friction under his feet, which works like a belt, as for the chicks.
 */

/** From this close (m, to the left or right) he is right above or below it, and he stays there until it is this far off. */
const UNDER = 0.1;
const LEAVE = 0.35;
/** See followers.ts for these three: how he leans into a slope, and how steep a step he takes. */
const LEAN = 2.2;
const SPARE = 9 * DEG;
const TIRING = 6 * DEG;
const stepAngle = (r: number) => Math.acos(Math.max(0, (r - HALF) / (r + HALF)));
/** How long the feathers fly where a fox took him (s). */
export const FEATHERS = 0.9;

export interface Rooster {
  def: PieceDef;
  body: Body;
  r: number;
  /** What he is after, if it is there. */
  goal: Body | null;
  /** Which way he faces: 1 = right, -1 = left. */
  dir: 1 | -1;
  /** How fast he wants to walk, in m/s. */
  pace: number;
  /** As near as he can get by walking: right above or below it. */
  there: boolean;
  /** His feet are on something. */
  stands: boolean;
  /** Metres walked, for his step. */
  walked: number;
  /** He has got to it, and that was that. */
  home: boolean;
  /** Where a fox got him, and how long ago (s). */
  taken: { x: number; y: number; since: number } | null;
}

/** A rooster who walks by himself. He is painted by render/rival.ts. */
export function isRival(def: PieceDef): boolean {
  return Boolean(def.rival) && def.shape.kind === 'ball' && !def.fixed && !def.pivot;
}

export class Rivals implements Part {
  readonly roosters: Rooster[] = [];
  /** Foxes who have run off with one, for the painter (see render/fox.ts). */
  readonly runaways: Fox[] = [];
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { rivalStruts: 0, rivalCrows: 0, rivalSnatched: 0 };

  /** What contacts were like before the legs got to work on them: others may have a say in them as well. */
  private readonly borrowed = new Map<Contact, { speed: number; friction: number }>();

  constructor(protected readonly game: Game) {
    for (const { def, body } of game.pieces) {
      if (!isRival(def) || def.shape.kind !== 'ball') continue;
      this.roosters.push({ def, body, r: def.shape.r, goal: null, dir: 1, pace: 0, there: false, stands: true, walked: 0, home: false, taken: null });
    }
    // So that they can be painted looking the right way before anything has moved.
    for (const he of this.roosters) this.look(he);
    const { world } = game;
    world.on('pre-solve', (c) => this.tread(c));
    world.on('post-solve', (c) => this.giveBack(c));
    world.on('end-contact', (c) => this.borrowed.delete(c));
  }

  /** The one with this body, if it is one. */
  of(body: Body): Rooster | undefined {
    return this.roosters.find((he) => he.body === body);
  }

  before(dt: number, running: boolean): void {
    for (const f of this.runaways) {
      // Not in the step he left in, as the solver still holds on to what touched him then.
      if (f.body.isActive()) leave(f.body);
      f.scare!.since += dt;
    }
    for (const he of this.roosters) {
      if (he.taken) {
        if (he.body.isActive()) leave(he.body);
        he.taken.since += dt;
        continue;
      }
      if (!he.body.isActive()) continue;
      const { dir, pace } = he;
      // Mushrooms make him another size.
      const shape = he.body.getFixtureList()?.getShape();
      if (shape?.getType() === 'circle') he.r = shape.getRadius();
      this.look(he);
      he.pace = running && he.goal && !he.there ? he.def.rival!.speed : 0;
      // One that is held up may sleep, still wanting to go the same way. If what is in his way moves, that wakes him.
      if (he.pace > 0 && (pace === 0 || he.dir !== dir)) {
        he.body.setAwake(true);
        if (pace === 0 && he.walked === 0) this.count.rivalStruts++;
      }
      he.stands = !he.body.isAwake() && he.stands;
    }
  }

  after(dt: number, running: boolean): void {
    for (const he of this.roosters) {
      if (he.taken || !he.body.isActive()) continue;
      if (he.stands && he.pace > 0) {
        const v = he.body.getLinearVelocity();
        he.walked += Math.abs(upOn(he.body) ? v.length() : v.x) * dt;
      }
      if (!running) continue;
      const fox = this.foxAt(he);
      if (fox) this.snatch(he, fox);
      else if (!he.home && he.goal && this.game.check({ type: 'touch', a: he.def.id, b: he.def.rival!.to })) {
        he.home = true;
        this.count.rivalCrows++;
      }
    }
  }

  /** A fox who can be seen running off with him is something that is still going on. */
  get busy(): boolean {
    return this.runaways.some((f) => f.scare!.since < FLIGHT);
  }

  get lost(): string | null {
    return this.roosters.some((he) => he.home) ? 'The rooster got there first.' : null;
  }

  get stirring(): boolean {
    return this.roosters.some((he) => he.taken && he.taken.since < FEATHERS);
  }

  get notch(): string | number {
    let n = 0;
    for (const he of this.roosters) n = n * 8 + (he.dir > 0 ? 1 : 0) + (he.home ? 2 : 0) + (he.taken ? 4 : 0);
    return n;
  }

  // -------------------------------------------------------------- deciding

  private look(he: Rooster): void {
    const to = he.def.rival!.to;
    const goal = to ? this.game.body(to) : undefined;
    // What has been eaten, burnt or carried off is nothing to go for.
    he.goal = goal && goal !== he.body && goal.isActive() ? goal : null;
    if (!he.goal) {
      he.there = false;
      return;
    }
    const [dx] = wayTo(he.body, he.goal);
    // He never dithers: once there he stays until it is well away.
    he.there = Math.abs(dx) < (he.there ? LEAVE : UNDER);
    if (!he.there) he.dir = dx < 0 ? -1 : 1;
  }

  /** A fox who is awake and has hold of him, if there is one. */
  private foxAt(he: Rooster): Fox | undefined {
    const foxes = this.game.yard?.foxes;
    if (!foxes?.length) return undefined;
    for (let e = he.body.getContactList(); e; e = e.next ?? null) {
      if (!e.contact.isTouching() || !e.contact.isEnabled()) continue;
      const fox = foxes.find((f) => f.body === e.other);
      if (fox && !fox.asleep && !fox.scare?.fled) return fox;
    }
    return undefined;
  }

  /** The fox has what he came for, and is off with it. The same way out as from high water (flood.ts). */
  private snatch(he: Rooster, fox: Fox): void {
    const { x, y } = he.body.getPosition();
    he.taken = { x, y, since: 0 };
    he.pace = 0;
    this.count.rivalSnatched++;
    if (fox.scare) Object.assign(fox.scare, { fled: true, since: 0 });
    else {
      fox.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
      this.runaways.push(fox);
    }
  }

  // --------------------------------------------------------------- walking

  /** What is under his feet gets to work like a belt. */
  private tread(contact: Contact): void {
    // He is on his way through that.
    if (!contact.isEnabled()) return;
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const ra = this.of(a);
    const rb = this.of(b);
    if (!ra && !rb) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    // On a board that is tipped, everything is a slope.
    const level = upright(this.game.world, normal);
    // And on a little planet, up is away from that.
    const seenBy = (body: Body) => {
      const up = upOn(body);
      return up ? { x: normal.x * up[1] - normal.y * up[0], y: normal.x * up[0] + normal.y * up[1] } : level;
    };
    const wayOf = (body: Body) => (upOn(body) ? 1 : turnOf(body));
    // Points from A to B, so up is towards whoever stands on the other. Where things fall up it is down, and the ceiling is the ground.
    const he = rb && seenBy(b).y * wayOf(b) > 0 ? rb : ra && seenBy(a).y * wayOf(a) < 0 ? ra : null;
    if (!he) return;
    const n = seenBy(he.body);
    const over = Math.sign(wayOf(he.body));
    const slope = Math.atan2(Math.abs(n.x), Math.abs(n.y));
    const climbs = stepAngle(he.r) + SPARE;
    if (slope > climbs) return;
    he.stands = true;
    // Kept by whoever changed it first, should this be asked again before the contact has been solved.
    const was = this.borrowed.get(contact) ?? { speed: contact.getTangentSpeed(), friction: contact.getFriction() };
    this.borrowed.set(contact, was);
    const uphill = (he === rb ? n.x : -n.x) * he.dir < 0;
    const vigour = uphill ? Math.min(1, (climbs - slope) / TIRING) : 1;
    contact.setFriction(was.friction * (1 + LEAN * Math.tan(slope)));
    contact.setTangentSpeed(was.speed + he.dir * he.pace * vigour * over);
  }

  private giveBack(contact: Contact): void {
    const was = this.borrowed.get(contact);
    if (!was) return;
    contact.setFriction(was.friction);
    contact.setTangentSpeed(was.speed);
    this.borrowed.delete(contact);
  }
}

/** Off the board, and whatever leaned on it wakes up. */
function leave(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setActive(false);
}

/** What a screen reader is told about them. */
export function describeRivals({ roosters }: Rivals, pieces: readonly PieceDef[]): string {
  const all = roosters.filter((he) => he.def.rival!.to);
  if (!all.length) return '';
  const nameOf = (id: string) => {
    const kind = pieces.find((p) => p.id === id)?.shape.kind;
    return kind === 'star' ? 'the corn' : kind === 'cup' ? 'the basket' : kind === 'ball' ? 'a ball' : 'something on the board';
  };
  const what = [...new Set(all.map((he) => nameOf(he.def.rival!.to)))].join(' and ');
  const ways = all.map((he) => (he.dir < 0 ? 'left' : 'right'));
  const way = ways.every((w) => w === ways[0]) ? `to the ${ways[0]}` : 'from both sides';
  return all.length === 1
    ? `A rival rooster walks ${way}, towards ${what}. If he gets there, the level is lost. He can\u2019t climb anything steep or taller than a line that lies flat.`
    : `${all.length} rival roosters walk ${way}, towards ${what}. If one gets there, the level is lost. They can\u2019t climb anything steep or taller than a line that lies flat.`;
}

import { BoxShape, CircleShape, PolygonShape, Vec2 } from 'planck';
import type { Body, Contact } from 'planck';
import type { Game } from './engine';
import { takeAway } from './fire';
import type { PieceDef, Vec } from './types';

/**
 * Keys, and the doors and cages they open. The engine calls `after` following every physics step; levels with none of them never create a Keys at
 * all.
 *
 * The rules, so that a player can plan around them:
 *  - Every key and every lock has one of four signs. A key opens whatever lock with its sign it touches, however gently, and from whichever side.
 *  - It is not used up. It goes on as fast as it came, as if there had been nothing there, and can open the next lock with that sign.
 *  - An open door is gone, and so is an open cage, floor and all: what was in it falls. What was tied to either comes loose.
 *  - A key with another sign bumps into it like anything else. The lock rattles, and that is all.
 *  - A cage is solid on all four sides, from without and from within. Nothing gets at what is in there: no fox, no crow, no wind, no light. Nor
 *    can anything be drawn in there. A magnet does pull through the bars.
 *  - A big key weighs as much as a hen, a small one half of that. It is of metal: magnets draw it, power goes through it, it sinks, and a crow likes the look of it.
 *  - A long one has a ring with a real hole, and a gap in it on the upper side. A line can go in there, and so can a peg.
 *  - What a crow is carrying or a bubble holds touches nothing, and so opens nothing.
 */

/** What each sign is called, from number 1 up. Links and levels only have the numbers. */
export const KEY_SIGNS = ['crown', 'drop', 'cross', 'bow'];
export const keySign = (n: number): string => KEY_SIGNS[n - 1];

/** How well the water carries a key, by its outline. It is mostly holes, so it goes down. */
export const KEY_LIFT = 0.3;
/** How thick the bars of a cage are (m), all round. */
export const BARS = 0.12;
/** How long an open lock can still be seen on its way out, and a wrong one shaking (s). */
export const SWING_TIME = 0.5;
export const RATTLE_TIME = 0.4;
/** A lock rattles when the wrong key comes at it faster than this (m/s), and at most this often (s). */
const RATTLES = 0.4;
const RATTLE_GAP = 0.7;

export interface Lock {
  def: PieceDef;
  body: Body;
  sign: number;
  /** `Keys.time` when it was opened, and when a wrong key last knocked on it. */
  openedAt: number | null;
  rattledAt: number;
}

export const isLock = (def: PieceDef): boolean => Boolean(def.locked || def.cage) && def.shape.kind === 'box';
export const isKeyPiece = (def: PieceDef): boolean => Boolean(def.key) || isLock(def);

export class Keys {
  readonly locks: Lock[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { doorsOpened: 0, cagesOpened: 0, rattled: 0 };

  private readonly keys = new Map<Body, number>();
  private readonly byBody = new Map<Body, Lock>();
  /** Those that their key has just touched. */
  private readonly met = new Set<Lock>();

  constructor(private readonly game: Game) {
    for (const { def, body } of game.pieces) {
      if (def.key) this.keys.set(body, def.key);
      if (!isLock(def)) continue;
      const lock: Lock = { def, body, sign: (def.locked ?? def.cage)!, openedAt: null, rattledAt: -Infinity };
      this.locks.push(lock);
      this.byBody.set(body, lock);
    }
    if (!this.locks.length) return;
    game.world.on('begin-contact', (c) => this.onTouch(c, false));
    // Ahead of the solver, so that the right key isn't even slowed down.
    game.world.on('pre-solve', (c) => this.onTouch(c, true));
  }

  /** Has this door or cage been opened? It is off the board then, and nothing else is true of it. */
  isOpen(body: Body): boolean {
    return (this.byBody.get(body)?.openedAt ?? null) !== null;
  }

  /** There is a second one of this (clones.ts), which opens the same locks. */
  doubled(from: Body, body: Body): void {
    const sign = this.keys.get(from);
    if (sign !== undefined) this.keys.set(body, sign);
  }

  /** Is this spot in a cage that is still shut? Nothing can be drawn, tied or stuck on there. */
  shuts([x, y]: Vec): boolean {
    return this.locks.some(({ def, body, openedAt }) => {
      if (!def.cage || openedAt !== null || def.shape.kind !== 'box') return false;
      const p = body.getLocalPoint(new Vec2(x, y));
      return Math.abs(p.x) < def.shape.w / 2 - BARS / 2 && Math.abs(p.y) < def.shape.h / 2 - BARS / 2;
    });
  }

  /** True while there is something to see of a lock that opens or rattles. */
  get stirring(): boolean {
    return this.locks.some((l) => (l.openedAt !== null && this.time - l.openedAt < SWING_TIME) || this.time - l.rattledAt < RATTLE_TIME);
  }

  private onTouch(contact: Contact, solving: boolean): void {
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    const lock = this.byBody.get(a) ?? this.byBody.get(b);
    if (!lock) return;
    const key = lock.body === a ? b : a;
    const sign = this.keys.get(key);
    if (sign === undefined || lock.openedAt !== null || this.game.bubbles?.holds(key)) return;
    if (sign === lock.sign) {
      if (!solving) return;
      contact.setEnabled(false);
      this.met.add(lock);
    } else if (!solving && this.time - lock.rattledAt >= RATTLE_GAP && key.getLinearVelocity().length() > RATTLES) {
      lock.rattledAt = this.time;
      this.count.rattled++;
    }
  }

  /** After a physics step: whatever has met its key is off the board. */
  after(dt: number): void {
    this.time += dt;
    for (const lock of this.met) {
      lock.openedAt = this.time;
      this.count[lock.def.cage ? 'cagesOpened' : 'doorsOpened']++;
      takeAway(lock.body);
    }
    this.met.clear();
  }
}

// ----------------------------------------------------------------- shapes

type Mat = { density: number; friction: number; restitution: number };

/** The parts of a long key, in its own frame. */
export interface KeyPlan {
  /** Middle of the ring, how far out it goes, and how wide the hole is. */
  ring: Vec;
  r: number;
  hole: number;
  /** Which stretch of the ring there is, counter-clockwise in radians. The rest is the gap. */
  arc: [number, number];
  /** Left, right, bottom and top. The plate has the sign on it, and does the locking. */
  shaft: [number, number, number, number];
  plate: [number, number, number, number];
}

/** Middle of the gap in the ring, and half of how wide that is. A line fits through with a little to spare, if the key isn't a tiny one. */
const GAP_AT = (80 * Math.PI) / 180;
const GAP = (40 * Math.PI) / 180;
/** So many straight bits make the ring. */
const BITS = 8;

/** The ring is on the left, unless the key `faces` left. */
export function keyPlan(def: PieceDef): KeyPlan {
  const { w, h } = def.shape.kind === 'box' ? def.shape : { w: 1, h: 0.5 };
  const r = Math.min(h / 2, 0.3 * w);
  const hole = 0.66 * r;
  const half = 0.19 * r;
  const wide = 1.5 * r;
  const side = def.faces === 'left' ? -1 : 1;
  const across = (x0: number, x1: number, y0: number, y1: number): [number, number, number, number] => (side > 0 ? [x0, x1, y0, y1] : [-x1, -x0, y0, y1]);
  const from = GAP_AT + GAP;
  const to = GAP_AT - GAP + 2 * Math.PI;
  return {
    ring: [side * (r - w / 2), 0],
    r,
    hole,
    arc: side > 0 ? [from, to] : [Math.PI - to, Math.PI - from],
    // It starts within the ring, so that there is no seam.
    shaft: across(2 * r - 0.25 * r - w / 2, w / 2 - wide + 0.02 * r, -half, half),
    plate: across(w / 2 - wide, w / 2, -r, 0.55 * r),
  };
}

/** The solid parts of it: the bits of the ring, the shaft and the plate. */
export function keyParts(def: PieceDef): Vec[][] {
  const { ring: [cx, cy], r, hole, arc: [from, to], shaft, plate } = keyPlan(def);
  const at = (a: number, d: number): Vec => [cx + d * Math.cos(a), cy + d * Math.sin(a)];
  const bits = Array.from({ length: BITS }, (_, i): Vec[] => {
    const [a, b] = [from + ((to - from) * i) / BITS, from + ((to - from) * (i + 1)) / BITS];
    return [at(a, hole), at(a, r), at(b, r), at(b, hole)];
  });
  return [...bits, ...[shaft, plate].map(([x0, x1, y0, y1]): Vec[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])];
}

export function shapeKey(body: Body, def: PieceDef, mat: Mat): void {
  if (def.shape.kind === 'ball') body.createFixture({ shape: new CircleShape(def.shape.r), ...mat });
  else for (const part of keyParts(def)) body.createFixture({ shape: new PolygonShape(part.map(([x, y]) => new Vec2(x, y))), ...mat });
}

/** Floor, roof and two sides, as solid as any shelf. There is nothing in between. */
export function shapeCage(body: Body, { w, h }: { w: number; h: number }, mat: Mat): void {
  const t = BARS / 2;
  for (const s of [-1, 1]) {
    body.createFixture({ shape: new BoxShape(w / 2, t, new Vec2(0, s * (h / 2 - t))), ...mat });
    body.createFixture({ shape: new BoxShape(t, h / 2, new Vec2(s * (w / 2 - t), 0)), ...mat });
  }
}

/** What a screen reader is told about them. */
export function describeKeys(pieces: readonly PieceDef[]): string {
  const of = (all: PieceDef[], one: string, many: string, sign: (p: PieceDef) => number) => {
    if (!all.length) return '';
    const signs = [...new Set(all.map((p) => keySign(sign(p))))].join(' or a ');
    return all.length === 1 ? `a ${one} with a ${signs} on it` : `${all.length} ${many} with a ${signs} on them`;
  };
  const list = [
    of(pieces.filter((p) => p.key), 'key', 'keys', (p) => p.key!),
    of(pieces.filter((p) => p.locked), 'locked door', 'locked doors', (p) => p.locked!),
    of(pieces.filter((p) => p.cage), 'cage', 'cages', (p) => p.cage!),
  ].filter(Boolean);
  return `There is ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]}. A key opens whatever has its sign as soon as it touches that, and can be used again.`;
}

import type { Body, Contact } from 'planck';
import type { Game, PieceInstance } from '../../game/engine';
import { DEG, dist } from '../../game/geometry';
import { bodiesOf } from '../../game/stroke';
import type { PieceDef, Vec } from '../../game/types';

/**
 * What a chain reaction is worth. It only watches: call `step` after every physics step of a game, and the score follows
 * from what the game does, so the same line always scores the same.
 *
 * The rules, kept to what can be told in two sentences:
 *  - Everything on the board that is set off scores once for each thing that happens to it: a crate that is pushed over
 *    and then smashed scores twice.
 *  - The points go times the number of its link in the chain. What the player's line sets off itself is link 1, what that
 *    sets off is link 2, and so on up to MOST_LINKS.
 *
 * What set off what goes by touch: whatever touched a thing just before it stirred. If more than one did, it is the one
 * furthest down the chain. Buttons and gates, fire, burrows and chicks that follow hand it on in ways of their own.
 */

export type Verb =
  | 'moved'
  | 'splashed'
  | 'bounced'
  | 'burrowed'
  | 'fired'
  | 'pressed'
  | 'opened'
  | 'turned'
  | 'lit'
  | 'clanked'
  | 'bonked'
  | 'smashed'
  | 'cracked'
  | 'startled'
  | 'eaten';

/** Points at the first link. */
export const POINTS: Record<Verb, number> = {
  moved: 10,
  splashed: 10,
  bounced: 20,
  burrowed: 20,
  fired: 20,
  pressed: 20,
  opened: 20,
  turned: 20,
  lit: 20,
  clanked: 20,
  bonked: 20,
  smashed: 30,
  cracked: 30,
  startled: 30,
  eaten: 50,
};
export const MOST_LINKS = 10;

/** It has moved once it is this far (m) from where it stood, or has turned this far. Things on a pivot only ever turn. */
const MOVED = 0.3;
const TURNED = 20 * DEG;
const TIPPED = 7 * DEG;
/** Faster than this (m/s, or for turning 1/s), or this far away (m or radians), and something is stirring. */
const STIR_SPEED = 0.25;
const STIR_SPIN = 0.5;
const STIR = 0.05;
/** What touched a thing this many steps ago can still be what set it off. */
const RECENT = 30;
/** Things that burn light what is this close (m). Only used to tell which of them did it. */
const FLAMES = 0.8;
/** What knocks into the fox slower than this (m/s) is beneath his notice. */
const BONK = 1.5;

/** One link of a chain: something that was set off, by what, and where it was then. */
export interface Link {
  /** The piece, or null for the player's line. */
  what: PieceDef | null;
  /** How far down the chain it is. The line itself is 0. */
  n: number;
  at: Vec;
  by: Link | null;
}

export interface Hit {
  what: PieceDef;
  verb: Verb;
  link: Link;
  points: number;
  at: Vec;
  /** Seconds into the attempt. */
  time: number;
}

/** Whether anything can happen to this piece that scores. */
export const canScore = (p: PieceDef, all: readonly PieceDef[]): boolean => {
  if (p.shape.kind === 'mill') return false;
  if (p.shape.kind === 'star' || p.shape.kind === 'fox') return true;
  if (p.magnet) return all.some((q) => q.metal && !q.fixed);
  if (p.belt) return all.some((q) => q.button?.opens === p.id);
  if (p.burrow) return p.burrow.to !== undefined;
  return !p.fixed || Boolean(p.spring || p.cannon || p.button || p.gate || p.breaks || p.burns);
};

export const isBird = (p: PieceDef): boolean => p.shape.kind === 'ball' && !p.metal && !p.fire && !p.planet && !p.key && !p.firefly && !p.inkDrop && (p.skin ?? 'hen') !== 'egg' && p.skin !== 'snow' && p.skin !== 'kernel';

interface Watched {
  piece: PieceInstance;
  body: Body;
  /** Where it stood before anything happened. */
  x: number;
  y: number;
  a: number;
  wet: boolean;
  dry: boolean;
}

export class ChainScore {
  readonly hits: Hit[] = [];
  total = 0;
  /** How many things there are that can score, and how many have. */
  readonly things: number;
  readonly setOff = new Set<string>();

  private readonly links = new Map<Body, Link>();
  private readonly loose: Watched[] = [];
  private readonly seen = new Set<string>();
  /** When any two bodies last touched, in steps. */
  private readonly met = new Map<Body, Map<Body, number>>();
  private readonly at = new Map<Body, PieceInstance>();
  private readonly belts: number[];
  private now = 0;
  /** Contacts that matter by themselves, to look at once the step is over. */
  private readonly bumps: Array<{ corn?: PieceInstance; magnet?: PieceInstance; fox?: PieceInstance; by: Body; speed: number }> = [];

  constructor(private readonly game: Game) {
    const defs = game.level.pieces;
    this.things = defs.filter((p) => canScore(p, defs)).length;
    for (const piece of game.pieces) {
      const { body, def } = piece;
      this.at.set(body, piece);
      if (!body.isDynamic() || def.shape.kind === 'mill') continue;
      const { x, y } = body.getPosition();
      this.loose.push({ piece, body, x, y, a: body.getAngle(), wet: false, dry: false });
    }
    this.belts = game.belts?.belts.map((b) => Math.sign(b.usual)) ?? [];
    game.world.on('begin-contact', (c) => this.onContact(c, true));
    game.world.on('end-contact', (c) => this.onContact(c, false));
  }

  /** The end of the longest chain so far. */
  get longest(): Link | null {
    let best: Link | null = null;
    for (const { link } of this.hits) if (link.n > (best?.n ?? 0)) best = link;
    return best;
  }

  /** From the first thing the line set off to that one. */
  static chainTo(end: Link | null): Link[] {
    const chain: Link[] = [];
    for (let l = end; l?.what; l = l.by) chain.unshift(l);
    return chain;
  }

  private onContact(contact: Contact, begins: boolean): void {
    const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
    const [a, b] = [fa.getBody(), fb.getBody()];
    if (begins) {
      for (const [me, by] of [[a, b], [b, a]]) {
        const piece = this.at.get(me);
        if (!piece || !by.isDynamic()) continue;
        const speed = by.getLinearVelocity().length();
        if (piece.def.shape.kind === 'star') this.bumps.push({ corn: piece, by, speed });
        else if (piece.def.magnet) this.bumps.push({ magnet: piece, by, speed });
        else if (piece.def.shape.kind === 'fox') this.bumps.push({ fox: piece, by, speed });
      }
    }
    if (fa.isSensor() || fb.isSensor()) return;
    this.meet(a, b);
    this.meet(b, a);
  }

  private meet(a: Body, b: Body): void {
    let others = this.met.get(a);
    if (!others) this.met.set(a, (others = new Map()));
    others.set(b, this.now);
  }

  // -------------------------------------------------------------- the chain

  /** The link furthest down the chain that this can have been set off by: something it touches, or did a moment ago. */
  private cause(body: Body, also: Iterable<Body> = []): Link | null {
    let best: Link | null = null;
    const look = (other: Body | null) => {
      const link = other && this.links.get(other);
      if (link && other !== body && link.n > (best?.n ?? -1)) best = link;
    };
    for (let e = body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching() && !e.contact.getFixtureA().isSensor() && !e.contact.getFixtureB().isSensor()) look(e.other);
    for (const [other, when] of this.met.get(body) ?? []) if (this.now - when <= RECENT) look(other);
    for (const other of also) look(other);
    return best;
  }

  private join(body: Body, by: Link | null): Link {
    const own = this.links.get(body);
    const n = Math.min(MOST_LINKS, (by?.n ?? 0) + 1);
    // A thing can be set off again from further down, and then goes on from there. Never by what it set off itself.
    if (own && (n <= own.n || comesFrom(by, own))) return own;
    const { x, y } = body.getPosition();
    const link: Link = { what: this.at.get(body)!.def, n, at: [x, y], by };
    this.links.set(body, link);
    return link;
  }

  private score(body: Body, verb: Verb, link = this.join(body, this.cause(body)), at?: Vec): void {
    const { def } = this.at.get(body)!;
    const key = `${verb} ${def.id}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.setOff.add(def.id);
    const { x, y } = body.getPosition();
    const points = POINTS[verb] * link.n;
    this.total += points;
    this.hits.push({ what: def, verb, link, points, at: at ?? [x, y], time: this.game.time });
  }

  // --------------------------------------------------------------- watching

  /** After a physics step of the game. */
  step(): void {
    this.now++;
    const { game } = this;
    for (const b of game.drawn.flatMap(bodiesOf)) {
      if (this.links.has(b)) continue;
      const { x, y } = b.getPosition();
      this.links.set(b, { what: null, n: 0, at: [x, y], by: null });
    }
    this.stir();
    this.devices();
    this.accidents();
    for (const w of this.loose) {
      if (!w.body.isActive() || !this.links.has(w.body)) continue;
      const { x, y } = w.body.getPosition();
      const { def } = w.piece;
      const turned = Math.abs(w.body.getAngle() - w.a);
      if (Math.hypot(x - w.x, y - w.y) > MOVED || (def.shape.kind !== 'ball' && turned > (def.pivot ? TIPPED : TURNED))) this.score(w.body, 'moved', this.links.get(w.body)!);
    }
  }

  /** Everything that has begun to move gets its place in the chain, those next to what was already in it first. */
  private stir(): void {
    let fresh = this.loose.filter((w) => !this.links.has(w.body) && isStirring(w)).map((w) => w.body);
    while (fresh.length) {
      const found = fresh.map((b) => ({ b, by: this.cause(b, this.leader(b)) })).filter((f) => f.by);
      // Nothing touched it, as when the line kept the wind off it. Then it was the line itself.
      if (!found.length) {
        const line = this.game.drawn.length ? (this.links.get(this.game.drawn[0].body) ?? null) : null;
        for (const b of fresh) this.join(b, line);
        return;
      }
      for (const { b, by } of found) this.join(b, by);
      fresh = fresh.filter((b) => !this.links.has(b));
    }
  }

  /** A chick on foot was set off by the hen it is after. */
  private leader(body: Body): Body[] {
    const hen = this.game.followers?.followers.find((f) => f.body === body)?.hen;
    return hen ? [hen.body] : [];
  }

  private devices(): void {
    const { game } = this;
    // What is thrown or sent on by something goes on from there.
    const sentOn = (thing: Body, by: Body, verb: Verb) => {
      if (this.seen.has(`${verb} ${this.at.get(thing)!.def.id}`)) return;
      const link = this.join(thing, this.links.get(by) ?? null);
      this.score(thing, verb, link);
      const own = this.links.get(by);
      if (this.at.has(by) && own && own.n < link.n) this.links.set(by, { ...own, n: link.n, at: link.at, by: link });
    };
    for (const t of game.yard?.trampolines ?? []) for (const by of t.bounces.keys()) if (this.links.has(by)) sentOn(t.body, by, 'bounced');
    for (const b of game.burrows?.burrows ?? []) for (const by of b.passes.keys()) if (this.links.has(by)) sentOn(b.body, by, 'burrowed');
    for (const c of game.cannons?.cannons ?? []) for (const by of c.shots.keys()) if (this.links.has(by)) sentOn(c.body, by, 'fired');
    for (const b of game.gates?.buttons ?? []) if (b.down && this.cause(b.body)) this.score(b.body, 'pressed');
    for (const g of game.gates?.gates ?? []) {
      const by = this.pressed(g.buttons);
      if (by && g.open && g.out > MOVED) this.score(g.body, 'opened', this.join(g.body, by));
    }
    game.belts?.belts.forEach((b, i) => {
      const by = this.pressed(b.buttons);
      if (by && Math.sign(b.speed) === -this.belts[i]) this.score(b.body, 'turned', this.join(b.body, by));
    });
  }

  private pressed(buttons: ReadonlyArray<{ body: Body; down: boolean }>): Link | null {
    return buttons.filter((b) => b.down).map((b) => this.links.get(b.body)).reduce<Link | null>((a, l) => (l && l.n > (a?.n ?? 0) ? l : a), null);
  }

  private accidents(): void {
    const { game } = this;
    for (const c of game.crates?.crates ?? []) if (c.brokenAt !== null) this.score(c.body, 'smashed');
    for (const k of game.fires?.kindling ?? []) {
      if (k.forever || k.litAt === null || this.seen.has(`lit ${k.def.id}`)) continue;
      this.score(k.body, 'lit', this.join(k.body, this.cause(k.body, this.alight(k.body))));
    }
    const spill = game.eggs?.spill;
    if (spill) this.score(spill.egg.body, 'cracked', undefined, spill.from);
    const caught = game.yard?.caught;
    const bird = game.fires?.scorched?.body ?? (caught && game.pieces.find((p) => p.def === caught)?.body);
    if (bird && this.links.has(bird)) this.score(bird, 'startled', this.links.get(bird));
    if (game.pond) {
      for (const w of this.loose) {
        if (!game.pond.isWet(w.body)) w.dry = true;
        else if (w.dry && this.links.has(w.body)) this.score(w.body, 'splashed', this.links.get(w.body));
      }
    }
    for (const { corn, magnet, fox, by, speed } of this.bumps.splice(0)) {
      const link = this.links.get(by);
      const who = this.at.get(by)?.def;
      if (!link || (!who && !fox)) continue;
      if (corn && who && isBird(who)) this.score(corn.body, 'eaten', this.join(corn.body, link));
      if (magnet && who?.metal) this.score(magnet.body, 'clanked', this.join(magnet.body, link));
      if (fox && speed > BONK && !(who && isBird(who))) this.score(fox.body, 'bonked', this.join(fox.body, link));
    }
  }

  /** Everything that burns close to this. */
  private alight(body: Body): Body[] {
    const { fires } = this.game;
    const near = (other: Body) => gapBetween(body, other) < FLAMES;
    return [
      ...fires!.kindling.filter((k) => k.litAt !== null && k.body.isActive()).map((k) => k.body),
      ...fires!.fuses.flatMap((f) => f.bits.filter((b) => b.litAt !== null).map((b) => b.body)),
    ].filter(near);
  }
}

function comesFrom(link: Link | null, from: Link): boolean {
  for (let l = link; l; l = l.by) if (l === from || (l.what && l.what === from.what)) return true;
  return false;
}

function isStirring({ body, piece, x, y, a }: Watched): boolean {
  if (!body.isActive() || !body.isAwake()) return false;
  const p = body.getPosition();
  if (dist([p.x, p.y], [x, y]) > STIR || body.getLinearVelocity().length() > STIR_SPEED) return true;
  return piece.def.shape.kind !== 'ball' && (Math.abs(body.getAngle() - a) > STIR || Math.abs(body.getAngularVelocity()) > STIR_SPIN);
}

/** How far apart the boxes round two bodies are. */
function gapBetween(a: Body, b: Body): number {
  const [p, q] = [boxOf(a), boxOf(b)];
  return Math.hypot(Math.max(0, p.x0 - q.x1, q.x0 - p.x1), Math.max(0, p.y0 - q.y1, q.y0 - p.y1));
}

function boxOf(body: Body) {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
    box.x0 = Math.min(box.x0, lo.x);
    box.y0 = Math.min(box.y0, lo.y);
    box.x1 = Math.max(box.x1, hi.x);
    box.y1 = Math.max(box.y1, hi.y);
  }
  return box;
}

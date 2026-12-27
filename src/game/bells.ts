import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { DrawnShape } from './engine';
import { isGrain } from './grain';
import { closingSpeed } from './knocks';
import { paceIn } from './moon';
import { bodiesOf } from './stroke';
import type { PieceDef, Vec } from './types';

/**
 * Bells, and the tune that is to be played on them. The engine calls `after` behind every physics step; levels without a bell never
 * create a Bells at all.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever knocks against a bell harder than a gentle touch rings it: a dot, a hen, the end of a line that swings. Lying on it, leaning
 *    against it or sliding along it does nothing, and nor does a knock on something that lies there already.
 *  - One hit is one ring. A bell can ring again after REST seconds, and the same thing can only ring it again once it has been off it for that long.
 *    So neither a bounce nor a rattle counts twice.
 *  - With a tune the bells have to ring in its order. What counts is the note: of two bells with the same one either will do.
 *  - A wrong note starts the tune over. If it is the one that the tune begins with, it is the first of the new start.
 *  - Once the tune has been played it stays played, whatever else rings.
 *  - Lightning rings a bell as well.
 */

/** How fast something has to be (m/s), as with a hive, and for how long a bell rests after a ring (s). */
const KNOCK = 1.2;
export const REST = 0.5;
/** A knock this fast (m/s) is as loud as it gets. */
const LOUD = 8;
/** For this long a bell can be seen to swing (s). */
export const SWINGS = 1.6;

/** What is painted on the bell of each note, and what it is called. A note is a shape before it is a colour. */
export const SIGNS = ['circle', 'triangle', 'square', 'star', 'heart', 'diamond', 'moon', 'cross'] as const;
export type Sign = (typeof SIGNS)[number];
export const signOf = (note: number): Sign => SIGNS[Math.min(SIGNS.length, Math.max(1, Math.round(note))) - 1];

/** `plain` without a tune, or once it has been played. */
export type Verdict = 'plain' | 'right' | 'wrong';

export interface Bell {
  def: PieceDef;
  body: Body;
  /** 1 to 8. */
  note: number;
  /** Seconds since it last rang, how hard that knock was (0..1), from which side it came (1 = from the left) and what it did for the tune. */
  since: number;
  hard: number;
  way: 1 | -1;
  verdict: Verdict;
  /** How often it has rung. */
  rings: number;
}

/** One ring, for the sounds. */
export interface Ring {
  note: number;
  hard: number;
  verdict: Verdict;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly level: { tune?: string[]; free?: boolean };
}

export class Bells {
  readonly bells: Bell[] = [];
  /** The tune as notes. Empty if there is none. */
  readonly tune: readonly number[];
  /** How many notes of it have been played in a row. */
  played = 0;
  /** How many notes were wrong. */
  slips = 0;
  /** Every ring so far, in order. */
  readonly log: Ring[] = [];

  /** Seconds of simulation. */
  private clock = 0;
  private readonly struck = new Map<Bell, { speed: number; way: 1 | -1 }>();
  /** When each thing last touched a bell, by `clock`. Of a rope any link counts as all of it. */
  private readonly touched = new Map<Bell, Map<object, number>>();

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) if (def.bell) this.bells.push({ def, body, note: def.bell, since: Infinity, hard: 0, way: 1, verdict: 'plain', rings: 0 });
    this.tune = (board.level.tune ?? []).flatMap((id) => this.bells.find((b) => b.def.id === id)?.note ?? []);
    board.world.on('begin-contact', (c) => this.feel(c));
    board.world.on('end-contact', (c) => this.part(c));
  }

  /** The note to play next, or null once there is none. */
  get next(): number | null {
    return this.tune[this.played] ?? null;
  }

  /** True while there is a bell to be seen swinging. */
  get busy(): boolean {
    return this.bells.some((b) => b.since < SWINGS);
  }

  /** The condition `rung`. */
  hasRung(body: Body): boolean {
    const bell = this.bells.find((b) => b.body === body);
    if (!bell) return false;
    const often = (notes: readonly number[]) => notes.filter((n) => n === bell.note).length;
    const wanted = often(this.tune);
    // One that the tune has no use for only has to ring.
    return wanted ? often(this.tune.slice(0, this.played)) === wanted : bell.rings > 0;
  }

  private bellIn(contact: Contact): { bell: Bell; other: Body; by: object } | null {
    const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
    if (fa.isSensor() || fb.isSensor()) return null;
    const [a, b] = [fa.getBody(), fb.getBody()];
    const bell = this.bells.find((x) => x.body === a || x.body === b);
    if (!bell) return null;
    const other = bell.body === a ? b : a;
    return { bell, other, by: this.board.drawn.find((d) => d.links && bodiesOf(d).includes(other)) ?? other };
  }

  private feel(contact: Contact): void {
    const hit = this.bellIn(contact);
    if (!hit || !hit.other.isDynamic() || isGrain(hit.other)) return;
    const { bell, other, by } = hit;
    const last = this.touched.get(bell)?.get(by) ?? -Infinity;
    this.touch(bell, by);
    const speed = (closingSpeed(contact) ?? 0) / paceIn(this.board.world);
    if (speed < KNOCK || this.clock - last < REST || isOn(other, bell.body, contact) || speed <= (this.struck.get(bell)?.speed ?? 0)) return;
    this.struck.set(bell, { speed, way: other.getWorldCenter().x <= bell.body.getPosition().x ? 1 : -1 });
  }

  private part(contact: Contact): void {
    const hit = this.bellIn(contact);
    if (hit) this.touch(hit.bell, hit.by);
  }

  private touch(bell: Bell, by: object, when = this.clock): void {
    let all = this.touched.get(bell);
    if (!all) this.touched.set(bell, (all = new Map()));
    all.set(by, when);
  }

  /** Lightning has struck this, whatever it is. */
  strike(body: Body): void {
    const bell = this.bells.find((b) => b.body === body);
    if (bell) this.struck.set(bell, { speed: LOUD, way: 1 });
  }

  /** After a physics step. Once the attempt is over (`running` is false) they still ring, but it changes nothing any more. */
  after(dt: number, running: boolean): void {
    this.clock += dt;
    for (const b of this.bells) b.since += dt;
    if (!this.struck.size) return;
    // Two in the same step go by the tune if that is what makes both of them right.
    const hits = [...this.struck].filter(([b]) => b.since > REST);
    this.struck.clear();
    while (hits.length) {
      const i = Math.max(0, hits.findIndex(([b]) => b.note === this.next));
      const [[bell, { speed, way }]] = hits.splice(i, 1);
      Object.assign(bell, { since: 0, hard: Math.min(1, speed / LOUD), way, verdict: running ? this.judge(bell.note) : 'plain' });
      if (running) bell.rings++;
      this.log.push({ note: bell.note, hard: bell.hard, verdict: bell.verdict });
    }
  }

  private judge(note: number): Verdict {
    const { tune, next } = this;
    if (next === null) return 'plain';
    if (note === next) {
      this.played++;
      return 'right';
    }
    this.slips++;
    this.played = note === tune[0] ? 1 : 0;
    return 'wrong';
  }

  /** For free play: go on from another board, on which the same bells hang. One that has been given another note lets hear what it is. */
  adopt(old: Bells, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    this.clock = old.clock;
    this.log.push(...old.log);
    for (const b of this.bells) {
      const was = old.bells.find((o) => heir(o.body) === b.body);
      if (!was) continue;
      const { since, hard, way, verdict, rings } = was;
      Object.assign(b, { since, hard, way, verdict, rings });
      for (const [by, when] of old.touched.get(was) ?? []) {
        // A rope is a new thing on the new board.
        const same = twin(by as Body);
        if (same) this.touch(b, same, when);
      }
      if (was.note !== b.note) {
        Object.assign(b, { since: 0, hard: 0.5, verdict: 'plain' });
        this.log.push({ note: b.note, hard: 0.5, verdict: 'plain' });
      }
    }
  }
}

/** Whether it is touching the bell already, somewhere else than here. */
function isOn(other: Body, bell: Body, here: Contact): boolean {
  for (let e = other.getContactList(); e; e = e.next ?? null) if (e.other === bell && e.contact !== here && e.contact.isTouching()) return true;
  return false;
}

// ------------------------------------------------------------------- shape

/**
 * A bell on its crown, for one that is one unit wide and one tall, centred: what it looks like and what things bump into. Round at the
 * shoulders, so that things roll off it, and wider at the lip. The clapper looks out from under it.
 */
const PARTS: Record<'dome' | 'skirt' | 'lip' | 'clapper', Vec[]> = {
  dome: [[-0.32, -0.12], [0.32, -0.12], [0.31, 0.12], [0.25, 0.28], [0.14, 0.41], [0.05, 0.48], [0, 0.5], [-0.05, 0.48], [-0.14, 0.41], [-0.25, 0.28], [-0.31, 0.12]],
  skirt: [[-0.44, -0.3], [0.44, -0.3], [0.32, -0.12], [-0.32, -0.12]],
  lip: [[-0.46, -0.4], [0.46, -0.4], [0.5, -0.36], [0.44, -0.3], [-0.44, -0.3], [-0.5, -0.36]],
  clapper: [[-0.06, -0.5], [0.06, -0.5], [0.12, -0.45], [0.12, -0.4], [-0.12, -0.4], [-0.12, -0.45]],
};

export function bellParts({ shape }: PieceDef): typeof PARTS {
  const [w, h] = shape.kind === 'box' ? [shape.w, shape.h] : [1, 1];
  const sized = (pts: Vec[]) => pts.map(([x, y]): Vec => [x * w, y * h]);
  return { dome: sized(PARTS.dome), skirt: sized(PARTS.skirt), lip: sized(PARTS.lip), clapper: sized(PARTS.clapper) };
}

export function shapeBell(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  for (const pts of Object.values(bellParts(def))) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
}

// ------------------------------------------------------------------- words

const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** "circle, triangle, heart" */
export const sayTune = (notes: readonly number[]): string => notes.map(signOf).join(', ');

/** What a screen reader is told about them. */
export function describeBells({ bells, tune }: Bells): string {
  const byNote = [...bells].sort((a, b) => a.note - b.note);
  const where = ({ def: { x, y } }: Bell) => `${Math.round(x * 10) / 10} across and ${Math.round(y * 10) / 10} up`;
  const all = `${bells.length === 1 ? 'There is a bell' : `There are ${bells.length} bells, from the lowest note to the highest`}: ${list(byNote.map((b) => `the ${signOf(b.note)} at ${where(b)}`))}. A knock rings a bell.`;
  return tune.length ? `${all} The tune goes: ${sayTune(tune)}. A wrong bell starts it over.` : all;
}

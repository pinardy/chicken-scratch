import { AABB, BoxShape, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Fixture, Shape, World } from 'planck';
import type { DrawnShape } from './engine';
import { dist } from './geometry';
import { dotOf, halfOf } from './nibs';
import { DOT_R, buildDot, buildLine } from './stroke';
import type { InkChoice, Vec } from './types';

/**
 * Echo ink. The engine makes an Echoes only on levels that offer it.
 *
 * It is plain ink, and what is drawn with it comes a second time, in the place where it was drawn:
 *  - LAG seconds after it was put down, or after the player let go if the board was held still then. That time only runs
 *    while the attempt does.
 *  - Just like the first: the same line, as heavy, and lying still to begin with. It comes once, and has no echo itself.
 *  - It is a present: no ink from the pot, and no shape on the count. A challenge about drawing doesn't mind it either.
 *  - It never lands on top of anything. If something is in its place, be it a hen or the first line that has stayed where it
 *    was, it waits, however long that takes, and comes at the first moment that there is room for all of it.
 *  - Whatever becomes of the first makes no difference. Rubbed out, cut, burnt or carried off, it still has its echo.
 *  - A pin, honey or a knot only ever held the first. The echo is on its own, and can be rubbed out like any line.
 */

/** From a shape to its echo (s). */
export const LAG = 3;
/** How long the ring that an arrival makes can be seen (s). */
export const RING_TIME = 0.5;
/** Things may be this far into its place (m). A line can be drawn right up against something, and that is no reason to wait for ever. */
const SLACK = 0.05;

const LAG_STEPS = Math.round(LAG * 60);

/** What Echoes needs of the game. */
interface Board {
  readonly world: World;
  readonly drawn: DrawnShape[];
}

/** An echo on its way. */
export interface Echo {
  /** The shape that it is the echo of. */
  readonly of: DrawnShape;
  /** Its line, on the board. A single point means a dot. */
  readonly line: Vec[];
  /** When it is due, by the steps of the attempt. */
  readonly due: number;
  /** Where along the line there is something in the way, since it was due. */
  stuck: Vec | null;
  /** The line a little slimmer, to try the place with. */
  readonly probes: Array<{ shape: Shape; at: Vec }>;
  /** What was in the way from the start and can't move. The pen has been past it, so it can't be all that bad. */
  readonly minor: Set<Fixture>;
}

const AT_REST = new Transform(new Vec2(0, 0), 0);

export class Echoes {
  readonly coming: Echo[] = [];
  /** What has come lately, and when. */
  readonly rings: Array<{ line: Vec[]; at: number }> = [];
  /** How many have come, for the sound. */
  count = 0;
  /** The step that the latest one came at, for hints. */
  last = 0;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** Physics steps of the attempt. */
  private steps = 0;

  constructor(
    private readonly board: Board,
    /** Whether something keeps lines out. */
    private readonly solid: (f: Fixture) => boolean,
    /** Puts it on the board. */
    private readonly land: (solid: { body: Body; points: Vec[] }, half: number) => void,
  ) {}

  /** The latest shape on the board has been drawn along this line. */
  hear(line: Vec[], ink: InkChoice): void {
    if (ink !== 'echo') return;
    this.expect(this.board.drawn[this.board.drawn.length - 1], line, this.steps + LAG_STEPS);
  }

  private expect(of: DrawnShape, line: Vec[], due: number): void {
    const echo: Echo = { of, line, due, stuck: null, probes: probesOf(line, halfOf(of), dotOf(of)), minor: new Set() };
    this.blocked(echo, (f) => {
      if (f.getBody().isStatic()) echo.minor.add(f);
      return false;
    });
    this.coming.push(echo);
  }

  /** 0..1, how much of its wait is over. */
  progress({ due }: Echo): number {
    return Math.min(1, Math.max(0, 1 - (due - this.steps) / LAG_STEPS));
  }

  /** True while there is one that only needs time, so the board has not settled yet, however quiet it is. */
  get pending(): boolean {
    return this.coming.some((e) => e.due > this.steps);
  }

  /** True while there is something to see that goes on by itself. */
  get showing(): boolean {
    return this.pending || this.rings.some(({ at }) => this.time - at < RING_TIME);
  }

  /** First thing in a step, so that an echo is there for all of it, as if it had been drawn just before. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    if (!running) return;
    for (const echo of [...this.coming]) {
      if (echo.due > this.steps) continue;
      echo.stuck = this.blocked(echo, (f) => !echo.minor.has(f));
      if (!echo.stuck) this.come(echo);
    }
    this.steps++;
  }

  private come(echo: Echo): void {
    const { line } = echo;
    this.coming.splice(this.coming.indexOf(echo), 1);
    const { world, drawn } = this.board;
    // With the pen of the shape it is the echo of.
    const { pen } = echo.of;
    if (line.length < 2) this.land(buildDot(world, line[0], 'echo', pen), dotOf(pen));
    else this.land(buildLine(world, line, 'echo', pen), halfOf(pen));
    // Not something the player drew.
    drawn[drawn.length - 1].half = true;
    if (pen) drawn[drawn.length - 1].pen = pen;
    this.rings.push({ line, at: this.time });
    if (this.rings.length > 6) this.rings.shift();
    this.count++;
    this.last = this.steps;
  }

  /** The first place along the line where something is in the way that `minds` says matters. */
  private blocked(echo: Echo, minds: (f: Fixture) => boolean): Vec | null {
    const { line, probes } = echo;
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    const near: Fixture[] = [];
    const far = Math.max(DOT_R, dotOf(echo.of));
    const box = new AABB(new Vec2(Math.min(...xs) - far, Math.min(...ys) - far), new Vec2(Math.max(...xs) + far, Math.max(...ys) + far));
    this.board.world.queryAABB(box, (f) => {
      if (!near.includes(f) && this.solid(f)) near.push(f);
      return true;
    });
    if (!near.length) return null;
    const room = new AABB();
    for (const { shape, at } of probes) {
      shape.computeAABB(room, AT_REST, 0);
      for (const f of near) {
        const theirs = f.getShape();
        const xf = f.getBody().getTransform();
        for (let i = 0; i < theirs.getChildCount(); i++) {
          if (AABB.testOverlap(room, f.getAABB(i)) && testOverlap(shape, 0, theirs, i, AT_REST, xf) && minds(f)) return at;
        }
      }
    }
    return null;
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. What has been taken off it takes its echo along. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Echoes;
    this.steps = old.steps;
    this.time = old.time;
    this.count = old.count;
    this.rings.push(...old.rings);
    for (const { of, line, due } of old.coming) {
      const now = of.gone ? of : this.board.drawn.find((d) => d.body === twin(of.body));
      if (now) this.expect(now, line, due);
    }
  }
}

function probesOf(line: Vec[], half: number, dot: number): Echo['probes'] {
  if (line.length < 2) return [{ shape: new CircleShape(new Vec2(line[0][0], line[0][1]), dot - SLACK), at: line[0] }];
  return line.slice(1).flatMap((b, i) => {
    const a = line[i];
    const at: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const shape = new BoxShape(Math.max(dist(a, b) / 2, 0.005), half - SLACK, new Vec2(at[0], at[1]), Math.atan2(b[1] - a[1], b[0] - a[0]));
    return [{ shape, at }, { shape: new CircleShape(new Vec2(b[0], b[1]), half - SLACK), at: b }];
  });
}

/** What a screen reader is told about it. */
export const describeEcho = () => `What you draw with echo ink comes a second time after ${LAG} seconds, in the same place, or as soon as there is room for it there.`;

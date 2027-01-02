import { BoxShape, CircleShape, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import { DEG, centroid, dist, pathLength, turnAngle } from './geometry';
import { INK_CHOICES } from './inks';
import { paceIn } from './moon';
import { dotInk, dotOf, halfOf, inkRate } from './nibs';
import { ownScale } from './turns';
import type { InkChoice, PenId, Vec } from './types';

/** The player's lines: how thick they are, what they cost, and how one becomes a solid shape. Rope is made in rope.ts. */

/** Thickness of a drawn line, in metres. Mass of a drawn shape is proportional to its length. */
export const STROKE_W = 0.16;
export const DOT_R = 0.13;
export const HALF = STROKE_W / 2;
/** The least ink any shape uses, and what a dot costs: the length of line that weighs the same, about 0.33 m. */
export const DOT_INK = (Math.PI * DOT_R ** 2) / STROKE_W;
/** With another pen than the usual one it is by weight: a metre of thin line is half a metre of ink, and a thick one two (nibs.ts). */
export const inkCost = (line: Vec[], pen?: PenId) => Math.max(dotInk(pen), pathLength(line) * inkRate(pen));
/** Joints that bend less than this don't need a rounding circle; the two boxes already overlap. */
export const SHARP_TURN = 22 * DEG;
export const DRAWN_DAMPING = 0.05;

/** Everything a drawn shape is made of: one body, or the links of a rope. */
export const bodiesOf = (d: { body: Body; links?: Body[] }): Body[] => d.links ?? [d.body];

/** A body, and its line in the body's own frame. A single point means a dot. */
interface Solid {
  body: Body;
  points: Vec[];
}

function solidAt(world: World, [x, y]: Vec, ink: InkChoice): Body {
  const { damping, gravityScale } = INK_CHOICES[ink];
  return world.createBody({
    type: 'dynamic',
    position: new Vec2(x, y),
    angularDamping: DRAWN_DAMPING,
    linearDamping: damping * paceIn(world),
    gravityScale,
  });
}

/** `pen` is the pen it was drawn with, on levels with `pens`: a small dot, the usual one, or a big one. */
export function buildDot(world: World, at: Vec, ink: InkChoice, pen: PenId = 'normal'): Solid {
  const { friction, restitution } = INK_CHOICES[ink];
  const body = solidAt(world, at, ink);
  body.createFixture({ shape: new CircleShape(dotOf(pen)), density: 1, friction, restitution });
  return { body, points: [[0, 0]] };
}

export function buildLine(world: World, line: Vec[], ink: InkChoice, pen: PenId = 'normal'): Solid {
  const { friction, restitution } = INK_CHOICES[ink];
  const c = centroid(line);
  const body = solidAt(world, c, ink);
  const points = line.map(([x, y]) => [x - c[0], y - c[1]] as Vec);
  shapeLine(body, points, { friction, restitution }, halfOf(pen));
  return { body, points };
}

/** Give a body the outline and the weight of a line. `points` are in its own frame, and `half` is half its width (nibs.ts). */
export function shapeLine(body: Body, points: Vec[], mat: { friction: number; restitution: number }, half = HALF): void {
  const segments: Fixture[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    // Round the ends and the sharp corners so lines slide over edges instead of snagging.
    // Gentle bends are skipped: every fixture costs collision work on every step.
    const isEnd = i === 0 || i === points.length - 1;
    if (isEnd || turnAngle(points[i - 1], a, points[i + 1]) > SHARP_TURN) {
      body.createFixture({ shape: new CircleShape(new Vec2(a[0], a[1]), half), density: 0, ...mat });
    }
    if (i === points.length - 1) break;
    const b = points[i + 1];
    const len = dist(a, b);
    if (len < 1e-4) continue;
    const middle = new Vec2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    // Created weightless on purpose: giving each fixture density here would make the
    // engine recompute the whole body's mass after every one (quadratic in line length).
    segments.push(
      body.createFixture({
        shape: new BoxShape(len / 2, half, middle, Math.atan2(b[1] - a[1], b[0] - a[0])),
        density: 0,
        ...mat,
      }),
    );
  }
  for (const f of segments) f.setDensity(1);
  body.resetMassData();
}

/** A drawn body once more, in another world: as heavy, in the same place, moving the same way. */
export function copyBody(world: World, from: Body): Body {
  // In free play that world can be on the moon.
  const change = paceIn(world) / paceIn(from.getWorld());
  const body = world.createBody({
    type: 'dynamic',
    linearDamping: from.getLinearDamping() * change,
    angularDamping: from.getAngularDamping(),
    gravityScale: ownScale(from),
  });
  const weights: Array<[Fixture, number]> = [];
  for (let f = from.getFixtureList(); f; f = f.getNext()) {
    // Weightless at first, for the same reason as in buildLine.
    const fixture = body.createFixture({
      shape: f.getShape(),
      density: 0,
      friction: f.getFriction(),
      restitution: f.getRestitution(),
      filterGroupIndex: f.getFilterGroupIndex(),
    });
    weights.push([fixture, f.getDensity()]);
  }
  for (const [f, density] of weights) f.setDensity(density);
  body.resetMassData();
  moveLike(body, from);
  return body;
}

/** Put a body where another one is, moving as it does. */
export function moveLike(body: Body, from: Body): void {
  body.setTransform(from.getPosition(), from.getAngle());
  body.setLinearVelocity(from.getLinearVelocity());
  body.setAngularVelocity(from.getAngularVelocity());
  if (body.isDynamic()) body.setAwake(from.isAwake());
}

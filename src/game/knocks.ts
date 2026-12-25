import type { Body, Contact, ContactImpulse, Vec2Value } from 'planck';

/** How hard things knock into each other, read off the physics engine. Shared by eggs and crates. */

/** Springy things take this share off a knock... */
const SPRINGY_SOFTENS = 0.5;
/** ...and this much bounce makes a thing springy. */
const SPRINGY = 0.5;
/** Contacts slower than this don't bounce (planck's own threshold), so there is no bounce to discount. */
const BOUNCE_MIN = 1;

/** What one contact did during one step. */
export interface Knock {
  /** Points from the contact's body A to its body B. */
  normal: Vec2Value;
  /** Where they touch, near enough. */
  at: Vec2Value;
  /** The middle of where they touch, going by how hard they do in each place. */
  mid: Vec2Value;
  /** Momentum exchanged along the normal and across it, just as it was. */
  push: number;
  grip: number;
  /** Divide `push` by this to take off any bounce and springiness. */
  bounce: number;
  /** How fast the two were closing, springiness taken off. */
  speed: number;
}

/** How fast the two sides of a contact are closing. Ask in `pre-solve`: afterwards they no longer are. */
export function closingSpeed(contact: Contact): number | null {
  const a = contact.getFixtureA().getBody();
  const b = contact.getFixtureB().getBody();
  const m = contact.getWorldManifold(null);
  if (!m) return null;
  let speed = 0;
  for (let i = 0; i < contact.getManifold().pointCount; i++) {
    const va = a.getLinearVelocityFromWorldPoint(m.points[i]);
    const vb = b.getLinearVelocityFromWorldPoint(m.points[i]);
    speed = Math.max(speed, (va.x - vb.x) * m.normal.x + (va.y - vb.y) * m.normal.y);
  }
  return speed;
}

/** Ask in `post-solve`. `speed` is the closing speed, and `springy` says if what does the hitting is. */
export function readKnock(contact: Contact, impulse: ContactImpulse, speed: number, springy: boolean): Knock | null {
  const m = contact.getWorldManifold(null);
  if (!m) return null;
  let push = 0;
  let grip = 0;
  const mid = { x: 0, y: 0 };
  const { normalImpulses, tangentImpulses } = impulse;
  for (let i = 0; i < contact.getManifold().pointCount; i++) {
    push += normalImpulses[i];
    mid.x += m.points[i].x * normalImpulses[i];
    mid.y += m.points[i].y * normalImpulses[i];
    grip += tangentImpulses[i];
  }
  if (push > 0) [mid.x, mid.y] = [mid.x / push, mid.y / push];
  // A bounce adds to the momentum exchanged, but the harder landing is not the livelier one.
  let bounce = speed > BOUNCE_MIN ? 1 + contact.getRestitution() : 1;
  if (springy) {
    bounce /= SPRINGY_SOFTENS;
    speed *= SPRINGY_SOFTENS;
  }
  return { normal: m.normal, at: m.points[0], mid, push, grip, bounce, speed };
}

/** Is that side of the contact a trampoline (one of `springs`), or something else with a lot of bounce? */
export function isSpringy(contact: Contact, side: Body, springs: Set<Body>): boolean {
  const f = contact.getFixtureA().getBody() === side ? contact.getFixtureA() : contact.getFixtureB();
  return springs.has(side) || f.getRestitution() >= SPRINGY;
}

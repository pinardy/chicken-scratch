import type { Body } from 'planck';
import type { InkChoice, InkId } from './types';

/** How a drawn shape behaves once it is solid. Weight is always proportional to length, whatever the ink. */
export interface InkPhysics {
  friction: number;
  /** Springiness against things that move. The engine uses the bouncier of the two surfaces. */
  restitution: number;
  /** Springiness against things that are fixed, when that differs. */
  landing?: number;
  /** 1 falls, a negative number floats up. The pull (or lift) is this times the shape's weight. */
  gravityScale: number;
  /** Air resistance. */
  damping: number;
}

export const NORMAL_INK: InkPhysics = { friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 };

const INKS: Record<InkId, InkPhysics & { label: string; blurb: string }> = {
  bouncy: {
    label: 'Bouncy ink',
    blurb: 'hens and eggs bounce off',
    friction: 0.5,
    restitution: 0.85,
    // A trampoline that hops away from where it was drawn is no use, so it lands softly itself.
    landing: 0.2,
    gravityScale: 1,
    damping: 0,
  },
  ice: {
    label: 'Ice ink',
    blurb: 'next to no grip, so things slide',
    // Friction between two surfaces is the square root of their product, so this has to be tiny to count.
    friction: 0.0005,
    restitution: 0.05,
    gravityScale: 1,
    damping: 0,
  },
  balloon: {
    label: 'Balloon ink',
    blurb: 'floats; more ink lifts more',
    friction: 0.5,
    restitution: 0.05,
    // Just under three metres of line hold up a full-size hen. The damping keeps the climb to a gentle drift.
    gravityScale: -1.5,
    damping: 4,
  },
  // How it bends and ties is in rope.ts.
  rope: { label: 'Rope ink', blurb: 'floppy; its ends tie on', friction: 0.5, restitution: 0, gravityScale: 1, damping: 0 },
  // How it holds on is in honey.ts.
  honey: { label: 'Honey ink', blurb: 'sticks to what it touches', friction: 1, restitution: 0, gravityScale: 1, damping: 0 },
  // How long it lasts is in vanish.ts.
  vanish: { label: 'Vanishing ink', blurb: 'gone after 4 seconds', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },
  // How it conducts is in circuits.ts.
  copper: { label: 'Copper ink', blurb: 'carries electricity', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },
  // How it stretches is in elastic.ts.
  elastic: { label: 'Elastic ink', blurb: 'its ends hold on, and it pulls', friction: 0.5, restitution: 0, gravityScale: 1, damping: 0 },
  // How it flies is in glider.ts.
  glider: { label: 'Glider ink', blurb: 'sails the way you draw it', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },
  // When it comes, and when it has to wait, is in echo.ts.
  echo: { label: 'Echo ink', blurb: 'comes again 3 seconds later', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },
  // What it pulls, and how hard, is in magnetInk.ts.
  magnet: { label: 'Magnet ink', blurb: 'pulls iron towards it', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },

  // How it grows is in sprout.ts.
  sprout: { label: 'Growing ink', blurb: 'keeps growing the way you drew it', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },

  // What goes in where and comes out where is in portals.ts.
  portal: { label: 'Portal ink', blurb: 'in at one line, out at its partner', friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 },

  // How it sags and dries is in clay.ts.
  clay: { label: 'Clay ink', blurb: 'sags while it is soft, then dries hard', friction: 0.6, restitution: 0, gravityScale: 1, damping: 0 },

  // How it turns is in motorInk.ts.
  motor: { label: 'Motor ink', blurb: 'turns the way you draw it', friction: 0.9, restitution: 0.05, gravityScale: 1, damping: 0 },
};

/** Every ink a player can be handed. The normal kind only needs a name where there are others to tell it from. */
export const INK_CHOICES: Record<InkChoice, InkPhysics & { label: string; blurb: string }> = {
  normal: { label: 'Plain ink', blurb: 'heavy, with a good grip', ...NORMAL_INK },
  ...INKS,
};

/** All of them, in the order they are offered in. */
export const INK_IDS = Object.keys(INK_CHOICES) as InkChoice[];

/** The inks whose lines are chains of links that tie on: rope, and elastic. */
export const isRope = (ink?: InkChoice): boolean => ink === 'rope' || ink === 'elastic';
/** The inks whose lines are chains of links at first, or for good, and take three rounds to a step: those, and clay. */
export const isChain = (ink?: InkChoice): boolean => isRope(ink) || ink === 'clay';

/**
 * How springy a new contact is, where bouncy ink makes that differ from the bouncier of the two surfaces.
 * Bouncy ink springs off whatever drops onto it, but when it is the one arriving it lands softly, so that
 * it can be laid across other shapes as well as on the floor. Balloons never spring off: they press up
 * against a bouncy line and carry it. Two bouncy shapes bounce, as they do on levels with nothing else.
 */
export function springOf(a: Body, inkA: InkChoice | undefined, b: Body, inkB: InkChoice | undefined): number | undefined {
  if ((inkA === 'bouncy') === (inkB === 'bouncy')) return undefined;
  const [mat, other, otherInk] = inkA === 'bouncy' ? [a, b, inkB] : [b, a, inkA];
  const arriving = otherInk !== undefined && mat.getLinearVelocity().length() >= other.getLinearVelocity().length();
  return other.isStatic() || otherInk === 'balloon' || arriving ? INKS.bouncy.landing : undefined;
}

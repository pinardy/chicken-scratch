import type { InkId } from './types';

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

export const INKS: Record<InkId, InkPhysics & { label: string; blurb: string }> = {
  bouncy: {
    label: 'Bouncy ink',
    blurb: 'springs hens off it',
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
};

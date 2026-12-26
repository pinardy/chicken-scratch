import type { RefObject } from 'react';
import { LEGS, STOPS, stopsDone, type Arrival } from '../game/journey';
import { LEVELS } from '../game/levels';
import type { Progress } from '../game/storage';
import { HenPicture, useOutfit } from './Hen';

/** The parts of the journey that are seen outside its own screen, which is only fetched when it is opened. */

/** A ribbon rosette, for a leg that is done. */
export const Rosette = ({ size = 44 }: { size?: number }) => (
  <svg className="rosette" width={size} height={size} viewBox="0 0 44 44" aria-hidden strokeLinejoin="round">
    <path d="m15 24-5 17 7-3 4 5 3-15zM29 24l5 17-7-3-4 5-3-15z" fill="#96291f" stroke="#5a1a12" strokeWidth="1.5" />
    <path
      d="m22 2 4 3.4 5.1-1 1.8 4.9 4.9 1.8-1 5.1L40 20l-3.2 4 1 5-4.9 1.8-1.8 4.9-5.1-1L22 38l-4-3.3-5.1 1-1.8-4.9L6.2 29l1-5L4 20l3.2-3.8-1-5.1 4.9-1.8 1.8-4.9 5.1 1z"
      fill="#b5392c"
      stroke="#5a1a12"
      strokeWidth="1.5"
    />
    <circle cx="22" cy="20" r="10.5" fill="#fff6e3" stroke="#5a1a12" strokeWidth="1.5" />
    <path d="m16.8 20.2 3.7 3.9 6.9-8" fill="none" stroke="#2b1a12" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

interface SignProps {
  progress: Progress;
  /** Nothing has been played yet, on the journey or in the barn. */
  isNew: boolean;
  button: RefObject<HTMLButtonElement | null>;
  onOpen: () => void;
}

/** The sign on the barn. For somebody new it is the place to start, and later on it is one of several. */
export function JourneySign({ progress, isNew, button, onOpen }: SignProps) {
  const outfit = useOutfit();
  const done = stopsDone(progress);
  return (
    <button className={`henhouse-sign journey-sign${isNew ? ' journey-sign-new' : ''}`} ref={button} onClick={onOpen}>
      {done === STOPS.length ? <Rosette size={52} /> : <HenPicture outfit={outfit} size={isNew ? 84 : 56} />}
      <span className="henhouse-sign-text">
        <strong>{isNew ? 'Start the journey' : 'The journey'}</strong>
        <span>{isNew ? `${STOPS.length} levels, one new idea at a time` : done === STOPS.length ? `All ${done} stops solved` : `${done} of ${STOPS.length} stops solved`}</span>
      </span>
    </button>
  );
}

/** On the win card: what the win did for the journey, when there is something to tell. */
export function JourneyNote({ arrival: { next, leg, end, skipped } }: { arrival: Arrival }) {
  if (end) {
    return (
      <div className="journey-note journey-note-leg">
        <Rosette size={64} />
        <p>
          <strong>That was the whole journey!</strong>
          <span>
            All {STOPS.length} stops are solved. {LEVELS.length - STOPS.length} more levels are waiting in the barn.
          </span>
        </p>
      </div>
    );
  }
  if (leg !== null) {
    return (
      <div className="journey-note journey-note-leg">
        <Rosette size={56} />
        <p>
          <strong>{LEGS[leg].name}: done!</strong>
          <span>{skipped ? `Next is stop ${next! + 1}, which you left for later.` : leg + 1 < LEGS.length && `Next up: ${LEGS[leg + 1].name}.`}</span>
        </p>
      </div>
    );
  }
  return skipped ? (
    <div className="journey-note">
      <p>Next is stop {next! + 1}, which you left for later.</p>
    </div>
  ) : null;
}

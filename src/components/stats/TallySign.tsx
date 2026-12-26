import type { RefObject } from 'react';
import '../../styles/tally-sign.css';

/** The way to the tally board, in the free corner beside the roof: strokes in fives, as they are chalked up on a barn door. */
export const TallySign = ({ button, onOpen }: { button: RefObject<HTMLButtonElement | null>; onOpen: () => void }) => (
  <button className="btn tally-sign" ref={button} onClick={onOpen}>
    <svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4.5 3.5 4 16.5M9 3.5l-.3 13M13.3 3.5l.2 13M17.5 3.5l.5 13M1.5 13.5 20.5 6" />
    </svg>
    Tally board
  </button>
);

import type { ReactNode } from 'react';
import type { Season } from '../game/types';

const PETALS = [0, 72, 144, 216, 288];
const RAYS = [0, 60, 120];

/** Cut out of paper, in a square of 20 by 20 around the middle. */
const MARKS: Record<Season, ReactNode> = {
  spring: (
    <>
      {PETALS.map((a) => (
        <ellipse key={a} cy="-5" rx="3.4" ry="4.4" transform={`rotate(${a})`} fill="#f6b3c8" />
      ))}
      <circle r="2.6" fill="#f0c24f" />
    </>
  ),
  summer: (
    <>
      {[...RAYS, 30, 90, 150].map((a) => (
        <path key={a} d="M-1.7 0 0-9.5 1.7 0 0 9.5Z" transform={`rotate(${a})`} fill="#f0c24f" />
      ))}
      <circle r="4.8" fill="#8a5a2b" />
    </>
  ),
  autumn: (
    <>
      <path d="M-6 8C-9 0-4-8 8-9 9 2 3 9-6 8Z" fill="#d9782f" />
      <path d="M-8.5 9.5C-4 5 0 0 4.5-5M-2.5 3.5 3 3.2M-1-1.5-1.8-4.5" fill="none" stroke="#7a3d14" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  winter: (
    <g fill="none" stroke="#dff3fc" strokeWidth="1.9" strokeLinecap="round">
      {RAYS.map((a) => (
        <path key={a} d="M0-9V9M-2.8-8 0-5.4 2.8-8M-2.8 8 0 5.4 2.8 8" transform={`rotate(${a})`} />
      ))}
    </g>
  ),
};

/** A flower, a sunflower, a leaf or a snowflake: the season a level is set in. Only for show. */
export function SeasonMark({ season }: { season: Season }) {
  return (
    <svg className="season-mark" viewBox="-13 -13 26 26" aria-hidden>
      <circle r="13" />
      {MARKS[season]}
    </svg>
  );
}

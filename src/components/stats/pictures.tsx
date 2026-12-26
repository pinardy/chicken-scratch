import type { ReactNode } from 'react';
import { TO_THE_POND } from '../../stats/words';
import type { Cause } from '../../stats/store';

/* The tally board's pictures, cut from the same paper as the stickers. All are decoration: what they show is said beside them. */

const O = '#2b1a12';
const CREAM = '#fff6e3';
const RED = '#b5392c';
const STRAW = '#f0c24f';
const ORANGE = '#e8852b';
const SKY = '#b9e3f3';
const BLUE = '#6dbde6';
const GRASS = '#79b466';
const PINK = '#f5a3bd';

const CAUSE_ART: Record<Cause, ReactNode> = {
  fox: (
    <>
      <path d="M6 5l5 5h10l5-5v12L16 28 6 17z" fill={ORANGE} />
      <path d="M8 18.5 16 28l8-9.5-5 1-3 3-3-3z" fill={CREAM} />
      <path d="M11 15.5v.1M21 15.5v.1M16 24.5v.1" strokeWidth="3" />
    </>
  ),
  egg: (
    <>
      <path d="M4 25c4-3 20-3 24 0-2 4-22 4-24 0z" fill={STRAW} />
      <path d="M7 16c0-7 4-12 9-12s9 5 9 12l-3.5-2.5-2.5 4-3-4.5-3 4.5-2.5-4z" fill={CREAM} />
    </>
  ),
  storm: <path d="M18 3 7 18h7l-2 11 12-16h-7.5z" fill={STRAW} />,
  fire: (
    <>
      <path d="M16 3c2 5 9 8 9 16a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 2.5 4.5C14 11 13 7 16 3z" fill={RED} />
      <path d="M16 16c1 3 4 4 4 7.5a4 4 0 0 1-8 0c0-3 3-4 4-7.5z" fill={STRAW} />
    </>
  ),
  water: <path d="M16 3c4 7 9 11 9 17a9 9 0 0 1-18 0c0-6 5-10 9-17z" fill={BLUE} />,
  pig: (
    <>
      <path d="M6 5c4 0 6 2 7 4h6c1-2 3-4 7-4 0 4-1 6-3 8 2 9-2 15-7 15S7 22 9 13C7 11 6 9 6 5z" fill={PINK} />
      <ellipse cx="16" cy="20" rx="5.5" ry="4" fill="#fbd0dc" />
      <path d="M14 20v.1M18 20v.1M11.5 13.5v.1M20.5 13.5v.1" strokeWidth="2.6" />
    </>
  ),
  dog: (
    <>
      <path d="M9 9c3-3 11-3 14 0l1 9c0 6-4 10-8 10s-8-4-8-10z" fill={CREAM} />
      <path d="M9 8C5 7 3 11 4 17l4 2zM23 8c4-1 6 3 5 9l-4 2z" fill={O} />
      <path d="M12.5 15v.1M19.5 15v.1" strokeWidth="3" />
      <path d="M14 20h4l-2 2.5z" fill={O} />
    </>
  ),
  other: (
    <>
      <path d="M5 19c-1-4 3-6 5-5 1-5 9-6 11-1 4-1 7 2 6 5 1 4-3 6-6 5-2 3-7 3-9 0-4 1-7-1-7-4z" fill={CREAM} />
      <path d="M11 18.5v.1M16 18.5v.1M21 18.5v.1" strokeWidth="2.8" />
    </>
  ),
};

/** What put an end to a try. */
export const CausePicture = ({ cause }: { cause: Cause }) => (
  <svg viewBox="0 0 32 32" width="32" height="32" stroke={O} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden>
    {CAUSE_ART[cause]}
  </svg>
);

/** There, or back again, for the ink to go along. */
const way = (y: number, back: boolean) => {
  const [a, b] = back ? [246, 80] : [80, 246];
  const at = (t: number) => (a + (b - a) * t).toFixed(1);
  return `M${a} ${y}C${at(0.12)} ${y - 11} ${at(0.22)} ${y - 9} ${at(0.32)} ${y}S${at(0.55)} ${y + 9} ${at(0.65)} ${y}S${at(0.88)} ${y - 9} ${b} ${y}`;
};

/** The barn, the pond, and as many lines from one to the other as there is ink for, up to a few. */
export function InkTrip({ metres }: { metres: number }) {
  const lengths = Math.min(4, metres / TO_THE_POND);
  return (
    <svg className="tb-trip" viewBox="0 0 320 104" stroke={O} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden>
      <path d="M0 0h320v104H0z" fill={SKY} stroke="none" />
      <path d="M0 40c40-12 90-8 150-2s120-8 170 0v66H0z" fill={GRASS} stroke="none" />
      <ellipse cx="277" cy="73" rx="36" ry="19" fill={BLUE} />
      <path d="M256 70c5-4 9-4 14 0M276 80c5-4 9-4 14 0" stroke={CREAM} />
      <path d="M12 88V50L20 32l20-12 20 12 8 18v38z" fill={RED} />
      <path d="M8 52 18 31l22-14 22 14 10 21" strokeWidth="3.5" />
      <path d="M30 88V62h20v26zM30 62l20 26M50 62 30 88" fill="#8a2b20" stroke={CREAM} strokeWidth="1.6" />
      {[0, 1, 2, 3]
        .filter((i) => lengths > i)
        .map((i) => {
          const part = Math.min(1, lengths - i);
          const line = { d: way(52 + i * 13, i % 2 === 1), pathLength: 100, ...(part < 1 && { strokeDasharray: `${100 * part} 200` }) };
          return (
            <g key={i}>
              <path {...line} strokeWidth="6.5" />
              <path {...line} stroke={CREAM} strokeWidth="3.5" />
            </g>
          );
        })}
    </svg>
  );
}

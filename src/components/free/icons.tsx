import type { ReactNode } from 'react';

/** Free play's own icons, in the same round-capped stroke as the others. */
const icon = (paths: ReactNode) => () => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {paths}
  </svg>
);

export const HoldIcon = icon(<path d="M7 4.5v11M13 4.5v11" strokeWidth={3} />);
/** A snail, for taking it slowly. */
export const SlowIcon = icon(
  <path d="M2.5 16h12.2c1.6 0 2.4-1 2.4-2.6V8.6m0 0 1.4-2.4M17.1 8.6l-1.6-2.4M13.4 11a4.7 4.7 0 1 0-9.4 0c0 2 1.2 3.6 3 4.6m3.6-4.4a2 2 0 1 0-2 2" />,
);
export const BoardsIcon = icon(<path d="M3.5 3.5h5.2v5.2H3.5zM11.3 3.5h5.2v5.2h-5.2zM3.5 11.3h5.2v5.2H3.5zM11.3 11.3h5.2v5.2h-5.2z" />);
export const TurnIcon = ({ way }: { way: 1 | -1 }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={way === 1 ? undefined : { transform: 'scaleX(-1)' }}>
    <path d="M4.2 7.2A6.4 6.4 0 1 1 3.6 11M4 3.2v4.2h4.2" />
  </svg>
);
/** A note that goes down or up. */
export const NoteIcon = ({ way }: { way: 1 | -1 }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <ellipse cx="5.6" cy="14.6" rx="2.6" ry="2" fill="currentColor" />
    <path d={way === 1 ? 'M8.2 14.6V3.6M14.5 5v9M11.8 11.4l2.7 2.8 2.7-2.8' : 'M8.2 14.6V3.6M14.5 14.2v-9M11.8 7.8 14.5 5l2.7 2.8'} />
  </svg>
);
export const BiggerIcon = icon(<path d="M10 4v12M4 10h12" />);
export const SmallerIcon = icon(<path d="M4 10h12" />);
export const CloseIcon = icon(<path d="m5 5 10 10M15 5 5 15" />);

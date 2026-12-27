import type { ReactNode } from 'react';

/** The editor's icons, in the same round-capped stroke as the game's. */
const icon = (paths: ReactNode) => () => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {paths}
  </svg>
);

export const UndoIcon = icon(<path d="M7 4 3.5 7.5 7 11M4 7.5h8a4.3 4.3 0 0 1 0 8.6H8" />);
export const RedoIcon = icon(<path d="m13 4 3.5 3.5L13 11m3-3.5H8a4.3 4.3 0 0 0 0 8.6h4" />);
export const PlayIcon = icon(<path d="M6 3.8v12.4L16 10z" fill="currentColor" />);
export const TrashIcon = icon(<path d="M3.5 5.5h13M8 5.3V3.5h4v1.8M5 5.8l.8 10.7h8.4L15 5.8M8.4 9v4.3M11.6 9v4.3" />);
export const CopyIcon = icon(<path d="M7 7h9.5v9.5H7zM13 6.7V3.5H3.5V13h3.2" />);
export const EditIcon = icon(<path d="m4 16 .8-3.6L13.5 3.7l2.8 2.8-8.7 8.7zM11.5 5.7l2.8 2.8" />);
/** A sheet with a pencil at work on it. */
export const RemixIcon = icon(<path d="M9.5 4.5h-6v12h12v-6M8.2 12.1l.6-2.9 6.6-6.6 2.3 2.3-6.6 6.6z" />);
export const ShareIcon = icon(<path d="M10 12.5V3M6.5 6 10 2.8 13.5 6M5 9.5H3.8v7.3h12.4V9.5H15" />);
export const SaveIcon = icon(<path d="M10 3v9.5M6.5 9.5 10 12.8l3.5-3.3M3.8 14v2.8h12.4V14" />);
export const PlusIcon = icon(<path d="M10 4v12M4 10h12" />);
export const DoneIcon = icon(<path d="m4 10.5 4 4 8-9" />);

export const ZoneIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden>
    <rect x="8" y="9" width="28" height="26" fill="rgba(255,250,240,0.6)" stroke="#fffaf0" strokeWidth="5" />
    <rect x="8" y="9" width="28" height="26" fill="none" stroke="#b5392c" strokeWidth="2.6" strokeDasharray="6 4" />
  </svg>
);

export const WireIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" stroke="#3a4654">
    <path d="M7 8h30v28H7z" fill="rgba(58,70,84,0.14)" strokeWidth="2.4" />
    <path d="m7 16 5-3 5 3 5-3 5 3 5-3 5 3M12 13V8M22 13V8M32 13V8M7 22l5 3 5-3 5 3 5-3 5 3 5-3M7 16v6M17 16v6M27 16v6M37 16v6M12 25v6M22 25v6M32 25v6m-25 3 5-3 5 3 5-3 5 3 5-3 5 3" strokeWidth="1.5" />
  </svg>
);

export const FlipIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 10q3.8 5 7.5 0 3.8 5 7.5 0 3.8 5 7.5 0 3.8 5 7.5 0v28H7z" fill="rgba(122,74,190,0.22)" />
    <path d="M7 10q3.8 5 7.5 0 3.8 5 7.5 0 3.8 5 7.5 0 3.8 5 7.5 0" stroke="#5a2f9c" strokeWidth="2.4" />
    <path d="M7 14v24h30V14" stroke="#5a2f9c" strokeWidth="2.6" strokeDasharray="0.1 5" />
    <path d="M22 32V20m-5.5 5L22 19.5l5.5 5.5" stroke="#5a2f9c" strokeWidth="2.8" />
  </svg>
);

/** An area with a hen's footprint in it. */
export const PlaceIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect x="8" y="9" width="28" height="26" fill="rgba(240,194,79,0.28)" stroke="#8a6a18" strokeWidth="2.6" strokeDasharray="6 4" />
    <path d="M22 29V16M22 24l-6-6M22 24l6-6" stroke="#5a4310" strokeWidth="2.8" />
  </svg>
);

/** A line in the player's own ink, with a pin at its end. */
export const SketchIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 31q6-16 13-9t13-9" stroke="#3a2418" strokeWidth="7" />
    <path d="M9 31q6-16 13-9t13-9" stroke="#fffaf0" strokeWidth="3.4" />
    <circle cx="35" cy="13" r="4.6" fill="#b5392c" stroke="#2b1a12" strokeWidth="1.8" />
  </svg>
);

export const MudIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 18q9-3 16 0t16 0v18H6z" fill="#6b4729" stroke="#2f1d12" strokeWidth="2.2" />
    <path d="M6 18q9-3 16 0t16 0v5q-3 6-6 0t-6 1-6 0-7 1-7-1z" fill="#94693f" stroke="#2f1d12" strokeWidth="1.6" />
    <path d="M13 17a4 4 0 0 1 8 0M27 18a3 3 0 0 1 6 0" fill="#a87c50" stroke="#2f1d12" strokeWidth="1.8" />
  </svg>
);

export const PondIcon = () => (
  <svg viewBox="0 0 44 44" aria-hidden fill="none" strokeLinecap="round">
    <path d="M6 17c4-3 7 3 11 0s7 3 11 0 6 2 10 0v18H6z" fill="#5fb0da" stroke="#23648c" strokeWidth="2.2" />
    <path d="M12 25c3-2 5 2 8 0M23 29c3-2 5 2 8 0" stroke="#e6f5ff" strokeWidth="2" />
  </svg>
);

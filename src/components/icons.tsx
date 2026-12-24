import { useId } from 'react';

/** Small inline icons, drawn in the same round-capped stroke as the game's ink. */
const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const BackIcon = () => (
  <svg {...base}>
    <path d="M12 4 6 10l6 6" />
  </svg>
);

export const RestartIcon = () => (
  <svg {...base}>
    <path d="M4 10a6 6 0 1 0 2-4.5" />
    <path d="M4 3.5v3.2h3.2" />
  </svg>
);

export const HintIcon = () => (
  <svg {...base}>
    <path d="M7.5 13.5c-1.4-1-2.3-2.4-2.3-4.1a4.8 4.8 0 0 1 9.6 0c0 1.7-.9 3.1-2.3 4.1" />
    <path d="M8 16.5h4" />
  </svg>
);

/** A pushpin. Hollow once it has been used. */
export const PinIcon = ({ left }: { left: boolean }) => (
  <svg width={18} height={18} viewBox="0 0 20 20" aria-hidden className={left ? 'pin pin-left' : 'pin'}>
    <path d="M10 12v6.2" />
    <circle cx="10" cy="7" r="5.2" />
  </svg>
);

export const LetGoIcon = () => (
  <svg {...base}>
    <path d="M10 3v12" />
    <path d="m5 10.5 5 5 5-5" />
  </svg>
);

export const LockIcon = () => (
  <svg {...base}>
    <rect x="4.5" y="9" width="11" height="8" rx="1.5" />
    <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
  </svg>
);

export const SoundIcon = ({ on }: { on: boolean }) => (
  <svg {...base}>
    <path d="M3.5 8v4h2.8l3.7 3V5L6.3 8z" />
    {on ? (
      <>
        <path d="M13 7.5a3.5 3.5 0 0 1 0 5" />
        <path d="M15 5.5a6.3 6.3 0 0 1 0 9" />
      </>
    ) : (
      <path d="m13 8 4 4m0-4-4 4" />
    )}
  </svg>
);

export const MusicIcon = ({ on }: { on: boolean }) => (
  <svg {...base}>
    <path d="M7.5 14.5V5l8-1.5V13" />
    <circle cx="5.5" cy="14.5" r="2" />
    <circle cx="13.5" cy="13" r="2" />
    {!on && <path d="m3 3 14 14" />}
  </svg>
);

/** The round hen from the game board. Used beside the title and in every solved stall. */
export function Mascot() {
  // Several hens can be on screen at once, so each needs its own clip-path id.
  const clip = useId();
  return (
    <svg className="mascot" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden>
      <defs>
        <clipPath id={clip}>
          <circle r="1" />
        </clipPath>
      </defs>
      <circle r="1" fill="#fff6e3" />
      <g clipPath={`url(#${clip})`}>
        <ellipse cx="-0.05" cy="0.52" rx="0.62" ry="0.42" fill="#e9d9b8" />
        <circle cx="-0.2" cy="-0.84" r="0.2" fill="#b5392c" />
        <circle cx="0.1" cy="-0.93" r="0.2" fill="#b5392c" />
        <circle cx="0.38" cy="-0.8" r="0.2" fill="#b5392c" />
        <path d="M0.5 -0.22 0.97 -0.03 0.5 0.14z" fill="#f0c24f" />
        <ellipse cx="0.52" cy="0.3" rx="0.09" ry="0.15" fill="#b5392c" />
        <circle cx="0.22" cy="-0.3" r="0.12" fill="#2b1a12" />
        <circle cx="0.26" cy="-0.34" r="0.045" fill="#fff" />
        <path
          d="M-0.66 0.17A0.36 0.36 0 0 0 -0.02 0.21"
          fill="none"
          stroke="#c9b48a"
          strokeWidth="0.08"
          strokeLinecap="round"
        />
      </g>
      <circle r="1" fill="none" stroke="#c9b48a" strokeWidth="0.05" />
    </svg>
  );
}

export function Star({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className={on ? 'star star-on' : 'star'}>
      <path d="M10 1.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L10 14.4l-5.1 2.8 1.1-5.6L1.8 7.7l5.7-.7z" />
    </svg>
  );
}

export function Stars({ count, size }: { count: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} on={count >= n} size={size} />
      ))}
    </span>
  );
}

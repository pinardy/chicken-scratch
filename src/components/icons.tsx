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

/** On the sign that leads to the next level. */
export const PlayIcon = () => (
  <svg className="play-icon" viewBox="0 0 40 40" aria-hidden strokeLinejoin="round">
    <circle cx="20" cy="20" r="18" fill="#b5392c" stroke="#5a3421" strokeWidth="3" />
    <path d="M15.5 12.5v15l12-7.5z" fill="#fff6e3" stroke="#fff6e3" strokeWidth="3" />
  </svg>
);

export const HintIcon = () => (
  <svg {...base}>
    <path d="M7.5 13.5c-1.4-1-2.3-2.4-2.3-4.1a4.8 4.8 0 0 1 9.6 0c0 1.7-.9 3.1-2.3 4.1" />
    <path d="M8 16.5h4" />
  </svg>
);

/** Up, or down, on a board that is taller than the screen. */
export const LookIcon = ({ down }: { down?: boolean }) => (
  <svg {...base}>
    <path d={down ? 'M4.5 7.5l5.5 5.5 5.5-5.5' : 'M4.5 12.5L10 7l5.5 5.5'} />
  </svg>
);

/** A magnifying glass, for finding a level. */
export const FindIcon = () => (
  <svg {...base}>
    <circle cx="8.8" cy="8.8" r="5.3" />
    <path d="m12.9 12.9 4 4" />
  </svg>
);

export const ClearIcon = () => (
  <svg {...base}>
    <path d="m5.5 5.5 9 9m0-9-9 9" />
  </svg>
);

/** The way back to the last flag. */
export const FlagIcon = () => (
  <svg {...base}>
    <path d="M6 17V3" />
    <path d="M6 3.5h9.5l-2.6 3.2 2.6 3.2H6" fill="currentColor" />
  </svg>
);

/** Two arrowheads, filled in while time flies. */
export const FastIcon = ({ on }: { on: boolean }) => (
  <svg {...base} fill={on ? 'currentColor' : 'none'}>
    <path d="M3 5v10l7-5zM10.5 5v10l7-5z" />
  </svg>
);

/** A play button, going round again. */
export const ReplayIcon = () => (
  <svg {...base}>
    <path d="M16.8 10a6.8 6.8 0 1 1-2.2-5" />
    <path d="M15.3 1.8v3.6h-3.6" />
    <path d="M8.4 7.4v5.2l4-2.6z" fill="currentColor" strokeWidth={1.4} />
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

/** The sign for the player's own levels: a hammer over a half-built ramp. */
export const WorkshopIcon = () => (
  <svg className="workshop-icon" viewBox="0 0 60 60" aria-hidden strokeLinejoin="round" strokeLinecap="round">
    <path d="M5 53h50L5 34z" fill="#f0c24f" stroke="#5a3421" strokeWidth="3" />
    <path d="M14 53V37.5M25 53V41.7M36 53v-7.3" stroke="#a87c16" strokeWidth="2.5" fill="none" />
    <path d="M27 34 45 13" stroke="#5a3421" strokeWidth="8.5" />
    <path d="M27 34 45 13" stroke="#fff6e3" strokeWidth="4" />
    <path d="m35 6 6-3 13 11-1 7-6 1L34 11z" fill="#b5392c" stroke="#5a3421" strokeWidth="3" />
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

export const VibrationIcon = () => (
  <svg {...base}>
    <rect x="6.5" y="3.5" width="7" height="13" rx="1.8" />
    <path d="M3.4 7.5v5M16.6 7.5v5" />
  </svg>
);

/** A breeze. */
export const MotionIcon = () => (
  <svg {...base}>
    <path d="M2.5 8h9a2.3 2.3 0 1 0-2.2-3" />
    <path d="M2.5 11.8h12a2.2 2.2 0 1 1-2.1 2.9" />
    <path d="M2.5 15.6h5" />
  </svg>
);

/** A luggage tag: the game, to take along. */
export const TagIcon = () => (
  <svg {...base}>
    <path d="M2.8 6h9.4l5 4-5 4H2.8z" />
    <circle cx="12.3" cy="10" r="1" />
  </svg>
);

export const GearIcon = () => (
  <svg {...base}>
    <circle cx="10" cy="10" r="2.4" />
    <path d="m8.7 2.5-.5 2-1.6.9-2-.6-1.3 2.3 1.5 1.4v1.9l-1.5 1.4 1.3 2.3 2-.6 1.6.9.5 2h2.6l.5-2 1.6-.9 2 .6 1.3-2.3-1.5-1.4V8.5l1.5-1.4-1.3-2.3-2 .6-1.6-.9-.5-2z" />
  </svg>
);

export function Star({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className={on ? 'star star-on' : 'star'}>
      <path d="M10 1.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L10 14.4l-5.1 2.8 1.1-5.6L1.8 7.7l5.7-.7z" />
    </svg>
  );
}

/** What a level's extra challenge earns. Hollow until then. */
export const FeatherIcon = ({ on, size = 18 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className={on ? 'feather feather-on' : 'feather'}>
    <path className="feather-vane" d="M5 15C3.2 9.6 7.4 3.2 17.6 1.8 18 6 17 9 15 11l-2.6.2 1.2 1.3C11.3 15 8 16 5 15z" />
    <path className="feather-quill" d="M2 18.3 12.3 7.2" />
  </svg>
);

export function Stars({ count, size }: { count: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} on={count >= n} size={size} />
      ))}
    </span>
  );
}

export const GoldenEggIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className="golden-egg">
    <path d="M10 1.8c3.4 0 6.2 5.2 6.2 9.4a6.2 6.4 0 0 1-12.4 0C3.8 7 6.6 1.8 10 1.8z" fill="#f2b632" stroke="#7d4a05" strokeWidth="1.6" />
    <path d="M7.9 5.6C7 7 6.5 8.6 6.5 10" fill="none" stroke="#fff0b0" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** The sign for free play: a chick in mid-air over a trampoline. */
export const ToysIcon = () => (
  <svg className="workshop-icon" viewBox="0 0 60 60" aria-hidden strokeLinejoin="round" strokeLinecap="round">
    <path d="m12 45-4 10m40-10 4 10" stroke="#5a3421" strokeWidth="4" />
    <path d="M5 44c9 5 41 5 50 0" fill="none" stroke="#5a3421" strokeWidth="8" />
    <path d="M6 43.5c9 4.5 39 4.5 48 0" fill="none" stroke="#b5392c" strokeWidth="3.6" />
    <path d="M14 35v-6m32 6v-6M30 41v-3" stroke="#a87c16" strokeWidth="2.5" />
    <circle cx="30" cy="20" r="14" fill="#f0c24f" stroke="#5a3421" strokeWidth="3" />
    <path d="m43 17 8 3.5-8 3.5z" fill="#e07b2c" stroke="#5a3421" strokeWidth="2.4" />
    <circle cx="36" cy="16.5" r="2.4" fill="#2b1a12" />
    <path d="M18 19c0 7 9 9 12 3" fill="none" stroke="#a87c16" strokeWidth="2.6" />
  </svg>
);

export const FairIcon = () => (
  <svg className="workshop-icon" viewBox="0 0 60 60" aria-hidden strokeLinejoin="round" strokeLinecap="round">
    <path d="M12 28v26M48 28v26" stroke="#5a3421" strokeWidth="4" />
    <path d="M10 40h40v14H10z" fill="#c98f4c" stroke="#5a3421" strokeWidth="3" />
    <path d="M6 26 14 9h32l8 17z" fill="#fff4dc" stroke="#5a3421" strokeWidth="3" />
    <path d="M6 26 14 9h7l-5 17zM25.5 26 27.5 9h6l2 17zM44 26 39.5 9H46l8 17z" fill="#b5392c" />
    <path d="M6 26a4.8 4.8 0 0 0 9.6 0 4.8 4.8 0 0 0 9.6 0 4.8 4.8 0 0 0 9.6 0 4.8 4.8 0 0 0 9.6 0 4.8 4.8 0 0 0 9.6 0z" fill="#f0c24f" stroke="#5a3421" strokeWidth="2.6" />
  </svg>
);

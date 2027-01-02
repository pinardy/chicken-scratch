import { INK_CHOICES } from '../game/inks';
import { inkLook } from '../game/render/theme';
import type { InkChoice } from '../game/types';

const SQUIGGLE = 'M4 12C8 3 12 3 16 9S24 16 29 6';
/** The swatch is drawn at this many pixels per metre of ink. */
const SCALE = 40;
/** Ink that doesn't last runs out from one end to the other. */
const FADING = '11 2.5 6 3 3.5 3.5 1.5 99';

/** A squiggle of ink, as it looks on the board. */
export function InkSwatch({ ink }: { ink: InkChoice }) {
  const { edge, fill, shine } = inkLook(ink);
  return (
    <svg width="33" height="18" viewBox="0 0 33 18" fill="none" strokeLinecap="round" aria-hidden>
      <path d={SQUIGGLE} stroke={edge} strokeWidth="7" />
      <path d={SQUIGGLE} stroke={fill} strokeWidth="4.4" {...(ink === 'vanish' && { strokeDasharray: FADING, strokeLinecap: 'butt' })} />
      {shine && ink !== 'vanish' && (
        <path
          d={SQUIGGLE}
          stroke={shine.color}
          strokeWidth={shine.width * SCALE}
          strokeDasharray={shine.dash.map((n) => n * SCALE).join(' ')}
        />
      )}
      {ink === 'glider' && <path d="M31.5 1.5L22 5.5L26.5 7.5L29.5 12Z" fill="#fff" stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />}
      {ink === 'clay' && <path d="M12 10.5C14.5 13.5 14.3 17 12 17S9.5 13.5 12 10.5Z" fill="#7b3f26" stroke={edge} strokeWidth="1" />}
      {ink === 'sprout' && <path d="M26.5 8.5C25 5 27.5 2 31.5 1.5C32 5.5 30 8.5 26.5 8.5Z" fill="#ffd76a" stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />}
      {ink === 'portal' && <path d="M16.5 2V12M13.5 11L16.5 16L19.5 11Z" fill="#fffaf0" stroke="#fffaf0" strokeWidth="2" strokeLinejoin="round" />}
      {ink === 'motor' && <circle cx="16" cy="9" r="4.2" fill="#f0b93a" stroke={edge} strokeWidth="1.5" />}
    </svg>
  );
}

/** Says which ink a level is drawn with, and what it does. */
export function InkChip({ ink }: { ink: InkChoice }) {
  const { label, blurb } = INK_CHOICES[ink];
  return (
    <p className="ink-chip">
      <InkSwatch ink={ink} />
      <span>
        <strong>{label}:</strong> {blurb}
      </span>
    </p>
  );
}

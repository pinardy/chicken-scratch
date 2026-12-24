import { INKS } from '../game/inks';
import { INK_LOOKS } from '../game/render/theme';
import type { InkId } from '../game/types';

const SQUIGGLE = 'M4 12C8 3 12 3 16 9S24 16 29 6';
/** The swatch is drawn at this many pixels per metre of ink. */
const SCALE = 40;

/** Says which special ink a level is drawn with, and what it does. */
export function InkChip({ ink }: { ink: InkId }) {
  const { label, blurb } = INKS[ink];
  const { edge, fill, shine } = INK_LOOKS[ink];
  return (
    <p className="ink-chip">
      <svg width="33" height="18" viewBox="0 0 33 18" fill="none" strokeLinecap="round" aria-hidden>
        <path d={SQUIGGLE} stroke={edge} strokeWidth="7" />
        <path d={SQUIGGLE} stroke={fill} strokeWidth="4.4" />
        {shine && (
          <path
            d={SQUIGGLE}
            stroke={shine.color}
            strokeWidth={shine.width * SCALE}
            strokeDasharray={shine.dash.map((n) => n * SCALE).join(' ')}
          />
        )}
      </svg>
      <span>
        <strong>{label}:</strong> {blurb}
      </span>
    </p>
  );
}

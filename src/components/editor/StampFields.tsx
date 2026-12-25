import { MOST } from '../../editor/limits';
import { STAMP_IDS, stampName } from '../../game/stamps';
import type { InkChoice, LevelDef, StampId } from '../../game/types';
import { StampPicture } from '../StampTray';
import { Check } from './fields';

/** The tray without one of these, or with one more, in the order of the pictures so that the same ones lie together. */
function setCount(tray: StampId[], id: StampId, n: number): StampId[] {
  return STAMP_IDS.flatMap((k) => Array<StampId>(k === id ? n : tray.filter((t) => t === k).length).fill(k));
}

function withStamps(level: LevelDef, stamps: StampId[] | undefined): LevelDef {
  const { stamps: _, inkLimit, ...rest } = level;
  // They are all given out ready-made, so there is no ink to run out of.
  return stamps ? { ...rest, stamps } : { ...rest, ...(inkLimit !== undefined && { inkLimit }) };
}

/** Ready-made shapes instead of drawing: which, and how many of each. */
export function StampFields({ level, ink, onChange }: { level: LevelDef; ink: InkChoice; onChange: (level: LevelDef, tag?: string) => void }) {
  const tray = level.stamps ?? [];
  const full = tray.length >= MOST.stamps;
  return (
    <>
      <Check label="Ready-made shapes only" on={tray.length > 0} onChange={(on) => onChange(withStamps(level, on ? ['stick'] : undefined))} />
      <p className="field-note">
        {!tray.length
          ? 'Instead of drawing, the player gets a tray of shapes to turn and put in place.'
          : full
            ? `That is as many as fit in the tray: ${tray.length}.`
            : `Nothing can be drawn. Each shape can be used once. There is room for ${MOST.stamps - tray.length} more.`}
      </p>
      {tray.length > 0 && (
        <ul className="stamp-fields" aria-label="Shapes in the tray">
          {STAMP_IDS.map((id) => {
            const n = tray.filter((k) => k === id).length;
            const last = n === 1 && tray.length === 1;
            return (
              <li key={id} data-on={n > 0 || undefined}>
                <StampPicture id={id} ink={ink} size={44} />
                <span>{stampName(id)}</span>
                <div className="stamp-stepper">
                  {/* Not `disabled`, which would drop the keyboard focus. */}
                  <button type="button" className="btn" aria-label={`One ${id} less`} aria-disabled={!n || last} onClick={() => n && !last && onChange(withStamps(level, setCount(tray, id, n - 1)))}>
                    −
                  </button>
                  <output aria-label={`${stampName(id)}: ${n}`}>{n}</output>
                  <button type="button" className="btn" aria-label={`One ${id} more`} aria-disabled={full} onClick={() => !full && onChange(withStamps(level, setCount(tray, id, n + 1)))}>
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

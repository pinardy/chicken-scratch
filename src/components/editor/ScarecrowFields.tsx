import { NUM } from '../../editor/limits';
import { REACH } from '../../game/scarecrows';
import type { LevelDef, PieceDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many scarecrows the player has to put down. */
export function ScarecrowFields({ level, onChange }: Props) {
  const { scarecrows, ...rest } = level;
  return (
    <>
      <Check label="Scarecrows to put down" on={scarecrows !== undefined} onChange={(on) => onChange(on ? { ...rest, scarecrows: 1 } : rest)} />
      {scarecrows !== undefined && (
        <>
          <Slider label="Scarecrows" value={scarecrows} min={NUM.scarecrows.min} max={NUM.scarecrows.max} step={1} show={String} onChange={(v) => onChange({ ...level, scarecrows: v }, 'scarecrows')} />
          <p className="field-note">The player taps where each is to stand, on level ground and not behind chicken wire. A fox on his round turns back {REACH} m from it, a fox who can&rsquo;t get away runs off, and a crow takes nothing that lies so near.</p>
        </>
      )}
    </>
  );
}

/** One that stands there from the start: how far it scares, and whether it can be knocked over. */
export function ScarecrowPieceFields({ p, onChange }: { p: PieceDef; onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void }) {
  return (
    <>
      <Slider label="Scares as far as" value={p.scarecrow!} min={NUM.scarecrowReach.min} max={NUM.scarecrowReach.max} step={0.5} show={(v) => `${v} m`} onChange={(v) => onChange((q) => ({ ...q, scarecrow: v }), 'scarecrow')} />
      <Check
        label="Nailed to the board"
        on={Boolean(p.fixed)}
        onChange={(on) =>
          onChange((q) => {
            const { fixed: _fixed, ...loose } = q;
            return on ? { ...loose, fixed: true } : loose;
          }, 'fixed')
        }
      />
      <p className="field-note">{p.fixed ? 'It stays up whatever happens.' : 'It stands by itself. Once something knocks it over, it scares nobody.'} Foxes keep out of its ring, and crows take nothing from inside it.</p>
    </>
  );
}

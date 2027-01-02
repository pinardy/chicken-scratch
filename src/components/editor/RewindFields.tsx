import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may send something back to where it was. */
export function RewindFields({ level, onChange }: Props) {
  const { rewinds, ...rest } = level;
  return (
    <>
      <Check label="Rewind" on={rewinds !== undefined} onChange={(on) => onChange(on ? { ...rest, rewinds: 1 } : rest)} />
      {rewinds !== undefined && <Slider label="Rewinds" value={rewinds} min={NUM.rewinds.min} max={NUM.rewinds.max} step={1} show={String} onChange={(v) => onChange({ ...level, rewinds: v }, 'rewinds')} />}
      {rewinds !== undefined && <p className="field-note">A tap sends one loose thing back to where it was three seconds ago, as fast as it was then. Time spent lying still is left out. Everything else carries on.</p>}
    </>
  );
}

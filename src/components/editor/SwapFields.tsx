import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may have two things change places. */
export function SwapFields({ level, onChange }: Props) {
  const { swaps, ...rest } = level;
  return (
    <>
      <Check label="Swap" on={swaps !== undefined} onChange={(on) => onChange(on ? { ...rest, swaps: 1 } : rest)} />
      {swaps !== undefined && <Slider label="Times" value={swaps} min={NUM.swaps.min} max={NUM.swaps.max} step={1} show={String} onChange={(v) => onChange({ ...level, swaps: v }, 'swaps')} />}
      {swaps !== undefined && <p className="field-note">The player taps two loose things, and they change places. Each keeps its own speed. Nothing goes in or out of a shut cage.</p>}
    </>
  );
}

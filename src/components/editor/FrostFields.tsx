import { NUM } from '../../editor/limits';
import { LASTS } from '../../game/frost';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may freeze a pond over. */
export function FrostFields({ level, onChange }: Props) {
  const { frosts, ...rest } = level;
  return (
    <>
      <Check label="Frost" on={frosts !== undefined} onChange={(on) => onChange(on ? { ...rest, frosts: 1 } : rest)} />
      {frosts !== undefined && <Slider label="Times" value={frosts} min={NUM.frosts.min} max={NUM.frosts.max} step={1} show={String} onChange={(v) => onChange({ ...level, frosts: v }, 'frosts')} />}
      {frosts !== undefined && (
        <p className="field-note">
          A tap freezes one pond for {LASTS} seconds: solid, slippery, and whatever floats is stuck. A tap on the ice thaws it early.
          {!level.water?.length && !level.flood && ' There is no water on this board yet.'}
        </p>
      )}
    </>
  );
}

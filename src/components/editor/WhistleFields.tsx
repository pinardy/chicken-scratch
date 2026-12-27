import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may have something hold still. */
export function WhistleFields({ level, onChange }: Props) {
  const { whistles, ...rest } = level;
  return (
    <>
      <Check label="Whistle" on={whistles !== undefined} onChange={(on) => onChange(on ? { ...rest, whistles: 1 } : rest)} />
      {whistles !== undefined && <Slider label="Times" value={whistles} min={NUM.whistles.min} max={NUM.whistles.max} step={1} show={String} onChange={(v) => onChange({ ...level, whistles: v }, 'whistles')} />}
      <p className="field-note">Whatever the player taps holds still for three seconds.</p>
    </>
  );
}

import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';
import { seconds } from './GoalPanel';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** Whether there is fog, and how long there is to look before it comes in. */
export function FogFields({ level, onChange }: Props) {
  const { fog, ...rest } = level;
  return (
    <>
      <Check label="Fog" on={fog !== undefined} onChange={(on) => onChange(on ? { ...rest, fog: 5 } : rest)} />
      {fog !== undefined && <Slider label="Comes in after" value={fog} min={NUM.fog.min} max={NUM.fog.max} step={0.5} show={seconds} onChange={(v) => onChange({ ...level, fog: v }, 'fog')} />}
      <p className="field-note">
        {fog === undefined
          ? 'The player gets a look at the board, and then has to draw from memory.'
          : 'It hides the board until things start to move. Lanterns, fires and light bulbs that are on keep it away, as something to go by. It comes in when you try the level.'}
      </p>
    </>
  );
}

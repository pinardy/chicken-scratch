import { NUM } from '../../editor/limits';
import { REACH, WIDTH } from '../../game/gusts';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** As measured on the farm (tests/gust.test.ts). */
const LIFT = 2;

/** How many times the player may have the wind blow. */
export function GustFields({ level, onChange }: Props) {
  const { gusts, ...rest } = level;
  return (
    <>
      <Check label="Gust" on={gusts !== undefined} onChange={(on) => onChange(on ? { ...rest, gusts: 1 } : rest)} />
      {gusts !== undefined && <Slider label="Gusts" value={gusts} min={NUM.gusts.min} max={NUM.gusts.max} step={1} show={String} onChange={(v) => onChange({ ...level, gusts: v }, 'gusts')} />}
      {gusts !== undefined && <p className="field-note">A swipe across the board, and the wind blows that way for a moment: a lane {WIDTH} m wide and {REACH} m long, hard enough to lift a hen about {LIFT} m.</p>}
    </>
  );
}

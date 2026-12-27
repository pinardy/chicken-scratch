import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may cut through what they have drawn. */
export function KnifeFields({ level, onChange }: Props) {
  const { knives, ...rest } = level;
  return (
    <>
      <Check label="Knife" on={knives !== undefined} onChange={(on) => onChange(on ? { ...rest, knives: 1 } : rest)} />
      {knives !== undefined && <Slider label="Cuts" value={knives} min={NUM.knives.min} max={NUM.knives.max} step={1} show={String} onChange={(v) => onChange({ ...level, knives: v }, 'knives')} />}
      <p className="field-note">The player can cut through what they have drawn, with a swipe across it.</p>
    </>
  );
}

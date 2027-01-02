import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may make a second one of something. */
export function CloneFields({ level, onChange }: Props) {
  const { clones, ...rest } = level;
  return (
    <>
      <Check label="Double" on={clones !== undefined} onChange={(on) => onChange(on ? { ...rest, clones: 1 } : rest)} />
      {clones !== undefined && <Slider label="Times" value={clones} min={NUM.clones.min} max={NUM.clones.max} step={1} show={String} onChange={(v) => onChange({ ...level, clones: v }, 'clones')} />}
      {clones !== undefined && <p className="field-note">The player taps something loose, and a second one appears on the side they tap. Anything of hay, wood, metal, ice, snow, glass or jelly will do, and keys and drawn lines, but nothing alive, no eggs and no baskets. Goals count either of the two.</p>}
    </>
  );
}

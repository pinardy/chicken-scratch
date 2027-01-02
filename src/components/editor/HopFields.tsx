import { NUM } from '../../editor/limits';
import { HOP_HEIGHT, isHopper } from '../../game/hop';
import type { LevelDef } from '../../game/types';
import { Check, Slider } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag?: string) => void;
}

/** How many times the player may have a hen hop. Only hens can, so it says when there is none. */
export function HopFields({ level, onChange }: Props) {
  const { hops, ...rest } = level;
  return (
    <>
      <Check label="Hop" on={hops !== undefined} onChange={(on) => onChange(on ? { ...rest, hops: 1 } : rest)} />
      {hops !== undefined && <Slider label="Hops" value={hops} min={NUM.hops.min} max={NUM.hops.max} step={1} show={String} onChange={(v) => onChange({ ...level, hops: v }, 'hops')} />}
      {hops !== undefined && <p className="field-note">{level.pieces.some(isHopper) ? `A tap on a hen makes her hop ${HOP_HEIGHT} m up. She keeps rolling the way she was going.` : 'Only a hen can hop, and there is none on the board yet.'}</p>}
    </>
  );
}

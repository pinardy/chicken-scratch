import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { canPlace } from '../../game/placing';
import type { LevelDef } from '../../game/types';
import { Check, Choice } from './fields';

interface Props {
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

/** Which piece the player puts somewhere in the area, and the star that it has to touch on its way for the third star. */
export function PlacingFields({ level, onChange }: Props) {
  const placing = level.placing!;
  return (
    <>
      <Choice
        label="For"
        options={level.pieces.filter(canPlace).map((p) => ({ value: p.id, label: cap(nameOf(level, p)) }))}
        value={placing.piece}
        onChange={(piece) => onChange({ ...level, placing: { ...placing, piece } }, 'placing')}
      />
      <Check
        label="Star on the way"
        on={placing.star !== undefined}
        onChange={(on) => {
          const { star: _, ...rest } = placing;
          onChange({ ...level, placing: on ? { ...rest, star: [Math.min(9.5, placing.x + placing.w + 0.5), Math.max(0.5, placing.y - 0.5)] } : rest }, 'placing star');
        }}
      />
      <p className="field-note">
        {placing.star ? 'Drag it to where the piece should pass on its way. Touching it earns the third star.' : 'There is nothing to draw, so the third star comes with the win. With a star on the board it has to be earned.'}
      </p>
    </>
  );
}

import { patch } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Choice } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What a patch of mushrooms does. Its size and angle are like any other piece's. */
export function MushroomFields({ p, onChange }: Props) {
  return (
    <>
      <Choice
        label="They make things"
        options={[
          { value: 'shrink', label: 'Half as big' },
          { value: 'grow', label: 'Twice as big' },
        ]}
        value={p.mushroom!}
        onChange={(mushroom) => onChange((q) => patch(q, { mushroom }), 'mushroom')}
      />
      <p className="field-note">Works once on anything loose that touches the haze, drawn lines too, and again after it has been away. Nothing gets smaller than half or bigger than double, or bigger than there is room for.</p>
    </>
  );
}

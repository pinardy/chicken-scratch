import { NUM } from '../../editor/limits';
import { resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a drop of ink. */
export function InkDropFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'ball') return null;
  return (
    <>
      <Slider label="Enough for" value={p.inkDrop!} min={NUM.inkDrop.min} max={NUM.inkDrop.max} step={0.5} show={(v) => `${v} m of line`} onChange={(inkDrop) => onChange((q) => ({ ...q, inkDrop }), 'inkDrop')} />
      <Slider label="Size" value={p.shape.r * 2} min={NUM.radius.min * 2} max={1.2} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <p className="field-note">It fills up the pot as soon as something that moves touches it. The pen stops at it. It needs limited ink: without that, all the drops go.</p>
    </>
  );
}

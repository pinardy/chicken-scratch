import { NUM } from '../../editor/limits';
import { resize } from '../../editor/ops';
import { fitScale } from '../../editor/scales';
import { LEVEL, SENSE } from '../../game/scales';
import type { PieceDef } from '../../game/types';
import { Slider, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** How much too much in one pan the scales still call level, in metres of line. */
const FINE = Math.round(SENSE * Math.tan((LEVEL * Math.PI) / 180) * 100) / 100;

/** What can be set about a pair of scales. */
export function ScaleFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box' || !p.scale) return null;
  const { arm, drop } = p.scale;
  const set = (next: { arm?: number; drop?: number }, tag: string) => onChange((q) => fitScale({ ...q, scale: { ...q.scale!, ...next } }), tag);
  return (
    <>
      <Slider label="Arms" value={arm} min={NUM.scaleArm.min} max={NUM.scaleArm.max} step={0.1} show={m} onChange={(v) => set({ arm: v }, 'arm')} />
      <Slider label="Strings" value={drop} min={NUM.scaleDrop.min} max={NUM.scaleDrop.max} step={0.1} show={m} onChange={(v) => set({ drop: v }, 'drop')} />
      <Slider label="Post height" value={p.shape.h} min={0.5} max={12} step={0.05} show={m} onChange={(h) => onChange((q) => fitScale(resize(q, { h })), 'h')} />
      <Slider label="Post width" value={p.shape.w} min={0.2} max={1.5} step={0.05} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <p className="field-note">
        The tags under the pans say what each holds, in metres of plain line. The scales hang level when both hold the same to within {FINE} m, and nothing on them touches the ground or is held by it.
      </p>
    </>
  );
}

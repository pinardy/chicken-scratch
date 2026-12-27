import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a hot-air balloon. */
export function AirshipFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'cup') return null;
  const { lift, cools } = p.soars!;
  return (
    <>
      <Slider label="Carries" value={lift} min={NUM.lift.min} max={NUM.lift.max} step={0.5} show={(v) => `${v} m of line`} onChange={(v) => onChange((q) => ({ ...q, soars: { ...q.soars!, lift: v } }), 'lift')} />
      <Slider label="Stays hot for" value={cools} min={NUM.cools.min} max={NUM.cools.max} step={0.5} show={seconds} onChange={(v) => onChange((q) => ({ ...q, soars: { ...q.soars!, cools: v } }), 'cools')} />
      <Slider label="Width" value={p.shape.w} min={0.8} max={4} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.5} max={3} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">Fire in the tray or right under the basket heats it, and up it goes: the less there is in it, the faster. A hen weighs as much as 4 m of line. Once it is cold it sinks again.</p>
    </>
  );
}

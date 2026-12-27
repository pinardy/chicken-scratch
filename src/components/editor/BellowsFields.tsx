import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  gravity: number;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a pair of bellows. */
export function BellowsFields({ p, gravity, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const set = (change: Partial<NonNullable<PieceDef['bellows']>>, tag: string) => onChange((q) => ({ ...q, bellows: { ...q.bellows!, ...change } }), tag);
  return (
    <>
      <p className="field-note">What lands on them squeezes out one gust: the heavier and the further it falls, the stronger. Under a metre of line does nothing. Once it is gone they fill again.</p>
      <Choice
        label="Nozzle on the"
        options={[
          { value: true, label: 'Left' },
          { value: false, label: 'Right' },
        ]}
        value={Boolean(p.bellows!.left)}
        onChange={(left) => set({ left }, 'left')}
      />
      <Slider label="Strength" value={p.bellows!.force} min={3} max={NUM.bellowsForce.max} step={1} show={(v) => (v > gravity ? `${v}, lifts a hen` : `${v}`)} onChange={(force) => set({ force }, 'force')} />
      <Slider label="Reaches" value={p.bellows!.reach} min={NUM.bellowsReach.min} max={NUM.bellowsReach.max} step={0.5} show={m} onChange={(reach) => set({ reach }, 'reach')} />
      <Slider label="Width" value={p.shape.w} min={0.6} max={4} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.4} max={2} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

import { NUM } from '../../editor/limits';
import { patch, resize, setPiece } from '../../editor/ops';
import type { LevelDef, PieceDef } from '../../game/types';
import { WorkedBy } from './GateFields';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

/** What can be set about a silo. */
export function SiloFields({ level, p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { grains, every, first = 0 } = p.silo!;
  const { w, h } = p.shape;
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  // Left out if it starts at once, as in what comes out of a link.
  const pour = (next: { grains?: number; every?: number; first?: number }, tag: string) =>
    set((q) => {
      const { first: at, ...rest } = { ...q.silo!, ...next };
      return { ...q, silo: { ...rest, ...(at ? { first: at } : {}) } };
    }, tag);
  return (
    <>
      <Slider label="Holds" value={grains} min={NUM.grains.min} max={NUM.grains.max} step={1} show={(v) => `${v} ${v === 1 ? 'grain' : 'grains'}`} onChange={(v) => pour({ grains: v }, 'grains')} />
      <Slider label="One every" value={every} min={NUM.grainEvery.min} max={2} step={0.05} show={(v) => `${Number(v.toFixed(2))} s`} onChange={(v) => pour({ every: v }, 'every')} />
      <Slider label="First after" value={first} min={0} max={20} step={0.5} show={(v) => (v === 0 ? 'at once' : seconds(v))} onChange={(v) => pour({ first: v }, 'first')} />
      {level.pieces.some((q) => q.button) ? (
        <WorkedBy level={level} p={p} label="Pours while pressed" onChange={onChange} />
      ) : (
        <p className="field-note">With a button it only pours while that is down. Add one, and they are joined up at once.</p>
      )}
      <Slider label="Width" value={w} min={0.5} max={4} step={0.1} show={m} onChange={(v) => set((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={h} min={0.5} max={5} step={0.1} show={m} onChange={(v) => set((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

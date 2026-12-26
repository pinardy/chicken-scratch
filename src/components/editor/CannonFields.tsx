import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import { speedOf } from '../../game/cannon';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  gravity: number;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a cannon. How far a line flies says more than how fast it leaves. */
export function CannonFields({ p, gravity, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { power, fuse } = p.cannon!;
  const { w, h } = p.shape;
  const far = (v: number, metres: number) => (speedOf(v, metres) ** 2 / gravity).toFixed(1);
  const set = (next: Partial<NonNullable<PieceDef['cannon']>>, tag: string) => onChange((q) => ({ ...q, cannon: { ...q.cannon!, ...next } }), tag);
  return (
    <>
      <Slider label="Power" value={power} min={NUM.cannonPower.min} max={NUM.cannonPower.max} step={0.5} show={(v) => `1 m flies ${far(v, 1)} m`} onChange={(v) => set({ power: v }, 'power')} />
      <Slider label="Fuse" value={fuse} min={NUM.cannonFuse.min} max={NUM.cannonFuse.max} step={0.1} show={seconds} onChange={(v) => set({ fuse: v }, 'fuse')} />
      <Slider label="Length" value={w} min={1} max={3} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Width" value={h} min={0.8} max={2} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">
        It fires whatever gets into its mouth, up to {m(w)} long. The heavier the load, the less far it flies: at this power two metres of line get {far(power, 2)} m, and a hen {far(power, 4)} m, if it points up at 45°.
      </p>
    </>
  );
}

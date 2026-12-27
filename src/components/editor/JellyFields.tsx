import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a jelly. */
export function JellyFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  return (
    <>
      <Slider label="Wobbles" value={p.jelly!} min={NUM.jelly.min} max={NUM.jelly.max} step={0.5} show={(v) => (v < 3.5 ? 'a little' : v < 7 ? 'a good deal' : 'like mad')} onChange={(v) => onChange((q) => ({ ...q, jelly: v }), 'jelly')} />
      <Slider label="Width" value={p.shape.w} min={0.4} max={5} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.4} max={4} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

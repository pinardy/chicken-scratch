import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a zip line. Where its wire ends is dragged on the board. */
export function CableFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  return (
    <>
      <Slider label="Height" value={p.shape.h} min={0.5} max={12} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <p className="field-note">Drag the knob to where the wire should end. A gondola runs along it.</p>
    </>
  );
}

/** What can be set about a gondola. */
export function GondolaFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'cup') return null;
  return (
    <>
      <Slider label="Wheel above it" value={p.hangs!} min={NUM.hangs.min} max={NUM.hangs.max} step={0.1} show={m} onChange={(v) => onChange((q) => ({ ...q, hangs: v }), 'hangs')} />
      <Slider label="Width" value={p.shape.w} min={0.8} max={4} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.5} max={3} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">It rolls along a zip line, or along whatever is drawn.</p>
    </>
  );
}

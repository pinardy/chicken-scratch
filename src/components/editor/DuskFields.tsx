import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a firefly. */
export function FireflyFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'ball') return null;
  return (
    <>
      <Slider label="Size" value={p.shape.r * 2} min={NUM.radius.min * 2} max={1.2} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <p className="field-note">For levels with day and night. By night it lights whatever can burn, as a flame does. Birds can touch it safely, and water puts it out for good. By day it is nothing.</p>
    </>
  );
}

/** What can be set about a flower that opens by day or by night. */
export function BloomFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  return (
    <>
      <Choice
        label="Open"
        options={[
          { value: 'day' as const, label: 'By day' },
          { value: 'night' as const, label: 'By night' },
        ]}
        value={p.blooms!}
        onChange={(blooms) => onChange((q) => ({ ...q, blooms }), 'blooms')}
      />
      <Slider label="Width" value={p.shape.w} min={0.4} max={6} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Thickness" value={p.shape.h} min={0.2} max={2} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">For levels with day and night. While it is open it holds things up, and while it is closed they fall past it. If something is in its place, it waits until that has gone before it opens.</p>
    </>
  );
}

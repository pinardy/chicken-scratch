import { NUM } from '../../editor/limits';
import { resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a whirlwind. How far it goes is dragged on the board. */
export function WhirlFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { speed, lifts } = p.whirl!;
  const set = (next: Partial<NonNullable<PieceDef['whirl']>>, tag: string) => onChange((q) => ({ ...q, whirl: { ...q.whirl!, ...next } }), tag);
  return (
    <>
      <Slider label="Speed" value={speed} min={NUM.whirlSpeed.min} max={NUM.whirlSpeed.max} step={0.1} show={(v) => (v === 0 ? 'stays put' : `${Number(v.toFixed(1))} m/s`)} onChange={(v) => set({ speed: v }, 'speed')} />
      <Slider label="Picks up" value={lifts} min={NUM.whirlLifts.min} max={20} step={0.5} show={(v) => `${m(v)} of line${v === 4 ? ', a hen' : ''}`} onChange={(v) => set({ lifts: v }, 'lifts')} />
      <Slider label="Width" value={p.shape.w} min={0.5} max={4} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={1} max={10} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <p className="field-note">It goes to and fro between here and the knob, and lets go of everything where it turns round. Whatever is loose and heavier than that turns it round early, and so does anything pinned.</p>
    </>
  );
}

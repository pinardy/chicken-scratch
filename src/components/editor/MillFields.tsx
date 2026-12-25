import { patch, resize } from '../../editor/ops';
import { LIFTS } from '../../game/mills';
import type { PieceDef, ShapeDef } from '../../game/types';
import { NeedsPower } from './CircuitFields';
import { Choice, Slider, deg, m } from './fields';

interface Props {
  p: PieceDef;
  s: Extract<ShapeDef, { kind: 'mill' }>;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be changed about a windmill. */
export function MillFields({ p, s, onChange }: Props) {
  const turn = p.turn ?? 60;
  const way = turn < 0 ? -1 : 1;
  const set = (change: Partial<PieceDef>, tag: string) => onChange((q) => patch(q, change), tag);
  // Turned by the angle between two sails it looks just the same.
  const gap = 360 / s.sails;
  const start = (((p.angle ?? 0) % gap) + gap) % gap;
  return (
    <>
      <Choice
        label="Turns"
        options={[
          { value: -1, label: 'Clockwise' },
          { value: 1, label: 'The other way' },
        ]}
        value={way}
        onChange={(w) => set({ turn: w * Math.abs(turn) }, 'way')}
      />
      <Slider label="Speed" value={Math.abs(turn)} min={15} max={360} step={5} show={(v) => `${Number((360 / v).toFixed(1))} s a turn`} onChange={(v) => set({ turn: way * v }, 'turn')} />
      <Slider label="Sails" value={s.sails} min={2} max={6} step={1} show={String} onChange={(sails) => set({ shape: { ...s, sails } }, 'sails')} />
      <Slider label="Length" value={s.r} min={0.6} max={4} step={0.05} show={m} onChange={(r) => onChange((q) => resize(q, { w: 2 * r }), 'r')} />
      <Slider label="Starts at" value={Math.round(start)} min={0} max={Math.round(gap)} step={1} show={deg} onChange={(a) => set({ angle: a % gap || undefined }, 'angle')} />
      <NeedsPower p={p} set={set} />
      <p className="field-note">It lifts up to {LIFTS} metres of line. Anything heavier, or wedged in its way, stops it. So does a shelf.</p>
    </>
  );
}

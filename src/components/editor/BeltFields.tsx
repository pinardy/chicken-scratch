import { patch, resize, setPiece } from '../../editor/ops';
import { BELT_GRIP } from '../../game/belts';
import type { LevelDef, PieceDef } from '../../game/types';
import { NeedsPower } from './CircuitFields';
import { Choice, Slider, Turned, m } from './fields';
import { WorkedBy } from './GateFields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

/** Steeper than this (degrees) plain things slide back down a belt. */
const STEEPEST = (Math.atan(Math.sqrt(BELT_GRIP * 0.5)) * 180) / Math.PI;

export function BeltFields({ level, p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { w, h } = p.shape;
  const speed = p.belt!;
  const way = Math.sign(speed);
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  const slope = Math.abs(p.angle ?? 0);
  return (
    <>
      <Choice
        label="Carries"
        // Clockwise is clockwise however it is turned.
        options={[
          { value: -1, label: 'To the left' },
          { value: 1, label: 'To the right' },
        ]}
        value={way}
        onChange={(v) => set((q) => ({ ...q, belt: v * Math.abs(speed) }), 'way')}
      />
      <Slider label="Speed" value={Math.abs(speed)} min={0.5} max={5} step={0.1} show={(v) => `${Number(v.toFixed(1))} m/s`} onChange={(v) => set((q) => ({ ...q, belt: way * v }), 'speed')} />
      {level.pieces.some((q) => q.button) ? (
        <WorkedBy level={level} p={p} label="Turned round by" onChange={onChange} />
      ) : (
        <p className="field-note">A button can turn it round. Add one, and they are joined up at once.</p>
      )}
      <NeedsPower p={p} set={(change, tag) => set((q) => patch(q, change), tag)} />
      <Slider label="Length" value={w} min={0.8} max={10} step={0.1} show={m} onChange={(v) => set((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Thickness" value={h} min={0.3} max={2} step={0.05} show={m} onChange={(v) => set((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
      {Math.min(slope, 180 - slope) > STEEPEST - 3 && <p className="field-note">Too steep to carry much: things slide back down.</p>}
    </>
  );
}

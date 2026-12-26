import { patch, resize } from '../../editor/ops';
import { NUM } from '../../editor/limits';
import { STIFF } from '../../game/turnstile';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, deg, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const WAYS = [
  { value: 0, label: 'Up' },
  { value: 90, label: 'Left' },
  { value: 180, label: 'Down' },
  { value: -90, label: 'Right' },
];
const SOLID: Record<number, string> = {
  0: 'It carries what lands on top. What comes from below goes through.',
  90: 'A door: things get through to the left, and never back.',
  180: 'A trapdoor: things fall through, and never come back up.',
  [-90]: 'A door: things get through to the right, and never back.',
};

/** What can be changed about a one-way platform. */
export function OnewayFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const angle = p.angle ?? 0;
  const way = angle === -180 ? 180 : angle;
  return (
    <>
      <Choice label="Lets things" options={WAYS} value={way} onChange={(a) => onChange((q) => patch(q, { angle: a || undefined }), 'way')} />
      <p className="field-note">{SOLID[way] ?? 'The dark plank is the side that carries. The chevrons show the way through.'}</p>
      <Slider label="Length" value={p.shape.w} min={0.6} max={10} step={0.05} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(a) => onChange((q) => patch(q, { angle: a }), 'angle')} />
    </>
  );
}

/** What can be changed about a turnstile. */
export function TurnstileFields({ p, onChange }: Props) {
  const { shape: s } = p;
  if (s.kind !== 'mill') return null;
  const set = (change: Partial<PieceDef>, tag: string) => onChange((q) => patch(q, change), tag);
  // Turned by the angle between two arms it looks just the same.
  const gap = 360 / s.sails;
  const start = (((p.angle ?? 0) % gap) + gap) % gap;
  return (
    <>
      <Choice
        label="Turns"
        options={[
          { value: 'right', label: 'Clockwise' },
          { value: 'left', label: 'The other way' },
        ]}
        value={p.ratchet!}
        onChange={(ratchet) => set({ ratchet }, 'way')}
      />
      <Slider label="Arms" value={s.sails} min={NUM.sails.min} max={NUM.sails.max} step={1} show={String} onChange={(sails) => set({ shape: { ...s, sails } }, 'sails')} />
      <Slider label="Length" value={s.r} min={NUM.millR.min} max={NUM.millR.max} step={0.05} show={m} onChange={(r) => onChange((q) => resize(q, { w: 2 * r }), 'r')} />
      <Slider label="Starts at" value={Math.round(start)} min={0} max={Math.round(gap)} step={1} show={deg} onChange={(a) => set({ angle: a % gap || undefined }, 'angle')} />
      <p className="field-note">Nothing drives it. {STIFF * 100} centimetres of line on the tip of an arm will push it round, but no weight turns it back.</p>
    </>
  );
}

import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What a new engine turns at (degrees a second). */
const USUAL = 120;

/** What can be changed about a tractor: how long it is, and what its engine does, if it has one. */
export function TractorFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'tractor') return null;
  const drives = p.drives ?? 0;
  // Wheels that turn clockwise roll to the right.
  const way = drives > 0 ? -1 : 1;
  const set = (v: number, tag: string) => onChange((q) => patch(q, { drives: v || undefined }), tag);
  return (
    <>
      <Choice
        label="It has"
        options={[
          { value: true, label: 'An engine' },
          { value: false, label: 'None: a trailer' },
        ]}
        value={drives !== 0}
        onChange={(on) => {
          if (on !== (drives !== 0)) set(on ? -USUAL : 0, 'driven');
        }}
      />
      <p className="field-note">
        {drives
          ? 'Players draw its wheels, one round each axle. It drives off when it has both, or three seconds after the first. Big wheels are fast and get over steps, but the biggest stall on a steep slope.'
          : 'Players draw its wheels, one round each axle. Then it rolls wherever it is pushed or pulled.'}
      </p>
      {drives !== 0 && (
        <>
          <Choice
            label="Drives to the"
            options={[
              { value: -1, label: 'Left' },
              { value: 1, label: 'Right' },
            ]}
            value={way}
            onChange={(to) => set(-to * Math.abs(drives), 'way')}
          />
          <Slider label="Engine" value={Math.abs(drives)} min={30} max={NUM.turn.max} step={5} show={(v) => `${Number((360 / v).toFixed(1))} s a turn of the wheels`} onChange={(v) => set(-way * v, 'drives')} />
        </>
      )}
      <Slider label="Length" value={p.shape.w} min={NUM.tractorW.min} max={NUM.tractorW.max} step={0.05} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(a) => onChange((q) => patch(q, { angle: a }), 'angle')} />
    </>
  );
}

import { NUM } from '../../editor/limits';
import { resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, Turned, m } from './fields';
import { seconds } from './GoalPanel';

type Change = (change: (p: PieceDef) => PieceDef, tag: string) => void;
const size = (p: PieceDef, onChange: Change) => (
  <Slider label="Size" value={p.shape.kind === 'box' ? p.shape.w : 0.7} min={0.5} max={1.6} step={0.05} show={m} onChange={(w) => onChange((q) => resize(q, { w, h: w }), 'w')} />
);

/** What can be set about a spotlight. */
export function SpotlightFields({ p, onChange }: { p: PieceDef; onChange: Change }) {
  return (
    <>
      <p className="field-note">Its beam bounces off the lines that are drawn and off metal. It goes through glass and ice, and everything else stops it. On a board with a spotlight, a line that is all but straight becomes straight.</p>
      <Slider label="Beam" value={p.beam!} min={NUM.beam.min} max={NUM.beam.max} step={1} show={(v) => `${v} m long`} onChange={(beam) => onChange((q) => ({ ...q, beam }), 'beam')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => ({ ...q, angle }), 'angle')} />
      {size(p, onChange)}
    </>
  );
}

/** What can be set about a sunflower bud. */
export function BudFields({ p, onChange }: { p: PieceDef; onChange: Change }) {
  return (
    <>
      <p className="field-note">It opens once a beam has been on it for long enough. The seconds add up: light that comes and goes counts as well.</p>
      <Slider label="Opens after" value={p.bud!} min={NUM.bud.min} max={NUM.bud.max} step={0.1} show={(v) => `${seconds(v)} of light`} onChange={(bud) => onChange((q) => ({ ...q, bud }), 'bud')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => ({ ...q, angle }), 'angle')} />
      {size(p, onChange)}
    </>
  );
}

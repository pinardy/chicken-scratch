import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import { REACH } from '../../game/climb';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Choice, Slider, Turned, m } from './fields';

/** What can be set about a pot with a vine in it, and about a watering can. */

interface Props {
  p: PieceDef;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const width = (p: PieceDef) => ('w' in p.shape ? p.shape.w : 1);

export function VineFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">Water from a can, a geyser, a pond or a flood wakes it. By itself it gets no higher than {REACH} metre. It climbs along whatever keeps still.</p>
      <Slider label="Length" value={p.vine ?? 5} min={NUM.vine.min} max={NUM.vine.max} step={0.5} show={m} onChange={(vine) => onChange((q) => ({ ...q, vine }), 'vine')} />
      <Slider label="Width of the pot" value={width(p)} min={0.6} max={2} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

export function CanFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">It pours while it is tipped towards its spout. The water falls straight down, and wets the first thing below.</p>
      <Choice
        label="Spout"
        options={[
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ]}
        value={p.faces ?? 'right'}
        onChange={(side) => onChange((q) => ({ ...q, faces: side === 'left' ? 'left' : undefined }), 'faces')}
      />
      <Slider label="Pours for" value={p.pours ?? 3} min={NUM.pours.min} max={NUM.pours.max} step={0.5} show={seconds} onChange={(pours) => onChange((q) => ({ ...q, pours }), 'pours')} />
      <Slider label="Size" value={width(p)} min={0.7} max={2} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

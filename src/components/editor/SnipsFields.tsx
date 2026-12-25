import { patch, resize } from '../../editor/ops';
import { NUM } from '../../editor/limits';
import { gripOf, jawsOf } from '../../game/snips';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be changed about a pair of scissors. */
export function SnipsFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { every, first = every } = p.snips!;
  // Left out where they are the same, as in what comes out of a link.
  const beat = (next: { every: number; first: number }) => ({ every: next.every, ...(next.first === next.every ? {} : { first: next.first }) });
  const { rivet, tip } = jawsOf(p);
  return (
    <>
      <Slider
        label="Snap every"
        value={every}
        min={NUM.snips.min}
        max={NUM.snips.max}
        step={0.1}
        show={seconds}
        // As long as nobody says otherwise, the first is a beat like any other.
        onChange={(v) => onChange((q) => patch(q, { snips: beat({ every: v, first: q.snips!.first ?? v }) }), 'every')}
      />
      <Slider label="First after" value={first} min={NUM.snips.min} max={NUM.snips.max} step={0.1} show={seconds} onChange={(v) => onChange((q) => patch(q, { snips: beat({ every, first: v }) }), 'first')} />
      <Slider label="Cuts" value={tip - rivet} min={0.4} max={4} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { w: widthFor(q, v) }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">They cut any line drawn across the dashes, and nothing else. Only the handles are solid.</p>
    </>
  );
}

/** How long they have to be for blades of this length: the handles come on top. */
const widthFor = (p: PieceDef, blades: number): number => blades + Math.min(blades, gripOf(p));

import { NUM } from '../../editor/limits';
import { TWIG } from '../../game/walkers';
import type { PieceDef } from '../../game/types';
import { Choice, Slider } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** Which way a sleepwalking hen goes, and how fast. */
export function WalkFields({ p, onChange }: Props) {
  const speed = Math.abs(p.walks!);
  const way = Math.sign(p.walks!);
  return (
    <>
      <Choice
        label="Walks"
        options={[
          { value: -1, label: 'To the left' },
          { value: 1, label: 'To the right' },
        ]}
        value={way}
        onChange={(to) => onChange((q) => ({ ...q, walks: to * speed }), 'way')}
      />
      <Slider label="Speed" value={speed} min={0.2} max={NUM.walks.max} step={0.1} show={(v) => `${Number(v.toFixed(1))} m/s`} onChange={(v) => onChange((q) => ({ ...q, walks: way * v }), 'walks')} />
      <p className="field-note">She walks up slopes of up to 55 degrees and steps of a fifth of a metre, and falls off every edge. What is steeper turns her round. Something loose and lighter than {TWIG} metre of line she pushes along.</p>
    </>
  );
}

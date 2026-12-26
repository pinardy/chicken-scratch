import { NUM } from '../../editor/limits';
import { HIVE_W, resize } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, m } from './fields';
import { seconds } from './GoalPanel';

/** What can be set about a bee hive. */
export function HiveFields({ p, onChange }: { p: PieceDef; onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void }) {
  return (
    <>
      <p className="field-note">Whatever bumps into it wakes the bees. They push the nearest bird along, away from them, and scare foxes off. They would rather have honey ink.</p>
      <Slider label="Bees stay out" value={p.bees!} min={NUM.bees.min} max={NUM.bees.max} step={0.5} show={seconds} onChange={(bees) => onChange((q) => ({ ...q, bees }), 'bees')} />
      <Slider label="Size" value={p.shape.kind === 'box' ? p.shape.w : 1} min={HIVE_W.min} max={HIVE_W.max} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
    </>
  );
}

import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { NUM } from '../../editor/limits';
import type { LevelDef, PieceDef } from '../../game/types';
import { Choice, Slider } from './fields';

interface Props {
  p: PieceDef;
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What he would go for of his own accord comes first in the list: the corn, then the baskets, then the birds. */
const rank = (q: PieceDef) => (q.shape.kind === 'star' ? 0 : q.shape.kind === 'cup' ? 1 : q.shape.kind === 'ball' && !q.rival ? 2 : q.rival ? 4 : 3);

/** How fast a rival rooster walks, and what he is after. */
export function RivalFields({ p, level, onChange }: Props) {
  const { speed, to } = p.rival!;
  const others = level.pieces.filter((q) => q.id !== p.id).sort((a, b) => rank(a) - rank(b));
  return (
    <>
      <Choice
        label="Is after"
        options={others.map((q) => ({ value: q.id, label: cap(nameOf(level, q)) }))}
        value={to}
        onChange={(id) => onChange((q) => ({ ...q, rival: { ...q.rival!, to: id } }), 'rival to')}
      />
      <Slider label="Speed" value={speed} min={NUM.rivalSpeed.min} max={NUM.rivalSpeed.max} step={0.1} show={(v) => `${Number(v.toFixed(1))} m/s`} onChange={(v) => onChange((q) => ({ ...q, rival: { ...q.rival!, speed: v } }), 'rival')} />
      <p className="field-note">If he touches it, the level is lost. He walks round nothing and jumps over nothing: a line that stands in his way holds him up.</p>
    </>
  );
}

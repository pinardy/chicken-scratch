import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { NUM } from '../../editor/limits';
import { loosened, matesFor } from '../../editor/ops';
import type { LevelDef, PieceDef } from '../../game/types';
import { Check, Choice, Slider, m } from './fields';

interface Props {
  p: PieceDef;
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** Which hen she is tied to, and how long the string is. Nothing to see where there is nobody to tie her to. */
export function YokeFields({ p, level, onChange }: Props) {
  const held = level.pieces.find((q) => q.yoke?.to === p.id);
  if (held) return <p className="field-note">{`She is tied to ${nameOf(level, held)}. The string is among what can be set there.`}</p>;
  const mates = matesFor(level, p.id);
  if (!mates.length) return null;
  return (
    <>
      <Choice
        label="Tied to"
        options={[{ value: '', label: 'Nobody' }, ...mates.map((q) => ({ value: q.id, label: cap(nameOf(level, q)) }))]}
        value={p.yoke?.to ?? ''}
        onChange={(to) => onChange((q) => (to ? { ...q, yoke: { length: q.yoke?.length ?? 2, to } } : loosened(q)), 'yoke to')}
      />
      {p.yoke && (
        <>
          <Slider label="String" value={p.yoke.length} min={NUM.yokeLength.min} max={NUM.yokeLength.max} step={0.1} show={m} onChange={(length) => onChange((q) => ({ ...q, yoke: { ...q.yoke!, length } }), 'yoke')} />
          <Check label="Thrown over the top" on={Boolean(p.yoke.over)} onChange={(on) => onChange((q) => ({ ...q, yoke: { to: q.yoke!.to, length: q.yoke!.length, ...(on && { over: true }) } }), 'yoke over')} />
          <p className="field-note">{p.yoke.over ? 'The string starts out over whatever stands between the two of them.' : 'The string starts out straight from one to the other. If it is too short for that, it is as long as it has to be.'}</p>
        </>
      )}
    </>
  );
}

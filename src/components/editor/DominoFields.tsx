import { MOST } from '../../editor/limits';
import { patch, resize, rowFrom, setPiece } from '../../editor/ops';
import type { LevelDef, PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

const MORE = 5;

/** What can be changed about a domino. One by itself is no use, so most of all it can be made into a row. */
export function DominoFields({ level, p, onChange }: Props) {
  const { w, h } = p.shape.kind === 'box' ? p.shape : { w: 0.3, h: 1.2 };
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  const left = MOST.dominoes - level.pieces.filter((q) => q.skin === 'domino').length;
  const right = rowFrom(level, p.id, 1, MORE);
  const back = rowFrom(level, p.id, -1, MORE);
  const row = (made: typeof right, way: 'right' | 'left') => (
    // Every press is a step of its own to undo.
    <button type="button" className="btn field" disabled={!made.added} onClick={() => onChange(made.level, `${p.id} row ${way} ${level.pieces.length}`)}>
      {made.added ? `${made.added} more to the ${way}` : `No room to the ${way}`}
    </button>
  );
  return (
    <>
      <p className="field-note">Knocks over the next one, if that stands less than its own height away. Leave a gap as wide as two dominoes are thick, or they hold each other up.</p>
      {row(right, 'right')}
      {row(back, 'left')}
      {left <= MORE && <p className="field-note">{left ? `There is room for ${left} more.` : 'That is as many as there can be.'}</p>}
      <Slider label="Height" value={h} min={0.5} max={4} step={0.05} show={m} onChange={(v) => set((q) => resize(q, { h: v }), 'h')} />
      <Slider label="Thickness" value={w} min={0.15} max={1} step={0.05} show={m} onChange={(v) => set((q) => resize(q, { w: v }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
      <Choice
        label="Weight"
        options={[
          { value: 0.4, label: 'Light' },
          { value: 1, label: 'Normal' },
          { value: 2.5, label: 'Heavy' },
        ]}
        value={(p.density ?? 1) < 0.65 ? 0.4 : (p.density ?? 1) > 1.6 ? 2.5 : 1}
        onChange={(density) => set((q) => ({ ...q, density }), 'density')}
      />
    </>
  );
}

import { patch, resize } from '../../editor/ops';
import { localBox } from '../../editor/shapes';
import { KEY_SIGNS } from '../../game/keys';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const SIGNS = KEY_SIGNS.map((name, i) => ({ value: i + 1, label: name[0].toUpperCase() + name.slice(1) }));
const ENDS = [{ value: 'left' as const, label: 'Left' }, { value: 'right' as const, label: 'Right' }];

/** What can be set about a key, a locked door or a cage: above all, which goes with which. */
export function KeyFields({ p, onChange }: Props) {
  const b = localBox(p.shape);
  const by = p.key ? 'key' : p.locked ? 'locked' : 'cage';
  const most = p.key ? 2 : 6;
  return (
    <>
      <Choice label="Sign" options={SIGNS} value={p[by]!} onChange={(n) => onChange((q) => ({ ...q, [by]: n }), 'sign')} />
      <p className="field-note">{p.key ? 'It opens every door and cage with the same sign, as soon as it touches one, and is never used up.' : p.cage ? 'A key with the same sign opens it, as soon as they touch. Then all of it is gone, floor and all, and what was in it falls.' : 'A key with the same sign opens it, as soon as they touch.'}</p>
      <Slider label={p.shape.kind === 'ball' ? 'Size' : 'Width'} value={b.x1 - b.x0} min={p.cage ? 0.6 : 0.4} max={most} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      {p.shape.kind !== 'ball' && <Slider label="Height" value={b.y1 - b.y0} min={p.cage ? 0.6 : 0.2} max={most} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />}
      {/* `faces` is the end with the plate. */}
      {p.key && p.shape.kind === 'box' && <Choice label="Ring on the" options={ENDS} value={p.faces === 'left' ? 'right' : 'left'} onChange={(end) => onChange((q) => ({ ...q, faces: end === 'right' ? 'left' : undefined }), 'faces')} />}
      {p.shape.kind !== 'ball' && <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />}
    </>
  );
}

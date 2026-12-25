import { patch } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Choice } from './fields';

type Coat = NonNullable<PieceDef['coat']> | 'none';

const COATS: Array<{ value: Coat; label: string }> = [
  { value: 'none', label: 'Nothing' },
  { value: 'ice', label: 'Ice' },
  { value: 'snow', label: 'Snow' },
];

const ABOUT: Record<Coat, string | null> = {
  none: null,
  ice: 'Nothing gets a grip on ice. What isn\u2019t held in place slides off.',
  snow: 'Snowballs grow as they roll over it.',
};

/** What lies on a shelf or a slope that is nailed down. What has a coat can't burn. */
export function CoatField({ p, onChange }: { p: PieceDef; onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void }) {
  const coat = p.coat ?? 'none';
  return (
    <>
      <Choice label="Covered in" options={COATS} value={coat} onChange={(c) => onChange((q) => patch(q, c === 'none' ? { coat: undefined } : { coat: c, burns: undefined }), 'coat')} />
      {ABOUT[coat] && <p className="field-note">{ABOUT[coat]}</p>}
    </>
  );
}

/** Whether this is something that can have a coat. */
export const takesCoat = (p: PieceDef): boolean => Boolean(p.fixed) && (p.shape.kind === 'box' || p.shape.kind === 'poly');

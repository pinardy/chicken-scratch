import type { PieceDef, Talent } from '../../game/types';
import { Choice } from './fields';

interface Props {
  p: PieceDef;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const TALENT_LABELS: Array<{ value: Talent | 'none'; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'heavy', label: 'Barbell' },
  { value: 'feather', label: 'Feather' },
  { value: 'sticky', label: 'Honey boots' },
];

const ABOUT: Record<Talent, string> = {
  heavy: 'Five times the weight. Thin planks, thin lines, glass and ice break as soon as she touches them.',
  feather: 'A tenth of the weight. Wind throws her about, she floats, and she presses no buttons and breaks nothing.',
  sticky: 'She clings to the first thing she touches, for two seconds. After a moment in the air she can do it again.',
};

/** What is special about a hen (talents.ts). */
export function TalentField({ p, onChange }: Props) {
  return (
    <>
      <Choice
        label="Talent"
        options={TALENT_LABELS}
        value={p.talent ?? 'none'}
        onChange={(talent) =>
          onChange((q) => {
            const { talent: _, ...rest } = q;
            return talent === 'none' ? rest : { ...rest, talent };
          }, 'talent')
        }
      />
      {p.talent && <p className="field-note">{ABOUT[p.talent]}</p>}
    </>
  );
}

import { PEN_IDS, PEN_NAMES } from '../../game/nibs';
import type { LevelDef, PenId } from '../../game/types';
import { Check } from './fields';

interface Props {
  level: LevelDef;
  onChange: (level: LevelDef, tag?: string) => void;
}

const LABELS: Record<PenId, string> = { normal: 'The usual pen', thin: PEN_NAMES.thin, thick: PEN_NAMES.thick };

/** What the note under the boxes says: what the ticked pens do, and what the player gets to do about it. */
function noteOf(level: LevelDef): string {
  const pens = level.pens ?? [];
  if (!pens.length) return 'Other pens to draw with: a thin line is half as heavy and snaps under a hard knock, a thick one is twice as heavy and needs more room.';
  if (level.stamps) return 'Ready-made shapes are all of one thickness, so the pens do nothing while the level has those.';
  const what = [
    pens.includes('thin') && 'A thin line is half as wide and heavy, costs half the ink, and snaps in two under a hard knock.',
    pens.includes('thick') && 'A thick line is twice as wide and heavy, costs twice the ink, and needs more room.',
  ].filter(Boolean);
  const how = pens.length > 1 ? 'The player picks one for each shape, and starts with the first that is ticked.' : pens[0] === 'normal' ? 'With the usual pen alone the level is as it always was.' : 'With one pen ticked, everything is drawn with it.';
  return [...what, how].join(' ');
}

/** Which pens the player may pick from. None ticked is the level as it always was. */
export function PenFields({ level, onChange }: Props) {
  const { pens = [], ...rest } = level;
  return (
    <>
      {PEN_IDS.map((pen) => (
        <Check
          key={pen}
          label={`Pens: ${LABELS[pen].toLowerCase()}`}
          on={pens.includes(pen)}
          onChange={(on) => {
            const next = PEN_IDS.filter((k) => (k === pen ? on : pens.includes(k)));
            onChange(next.length ? { ...rest, pens: next } : rest);
          }}
        />
      ))}
      <p className="field-note">{noteOf(level)}</p>
    </>
  );
}

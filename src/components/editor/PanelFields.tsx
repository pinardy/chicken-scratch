import { cutOf } from '../../game/panels';
import type { LevelDef } from '../../game/types';
import { Check, Choice } from './fields';

interface Props {
  level: LevelDef;
  onChange: (level: LevelDef, tag?: string) => void;
}

/** Two boards or three that take the same line. */
export function PanelFields({ level, onChange }: Props) {
  const { panels, ...rest } = level;
  // Shapes that come ready-made and a piece to put somewhere have the board to themselves.
  if (level.stamps?.length || level.placing) return null;
  const cut = cutOf(level);
  return (
    <>
      <Check
        label="Several boards, one line"
        on={cut !== null}
        onChange={(on) => {
          // A board is cut up or has a mirror down the middle, not both.
          const { mirror: _, ...whole } = rest;
          onChange(on ? { ...whole, panels: { n: panels?.n ?? 2, ...(panels?.stacked && { stacked: true }) } } : rest);
        }}
      />
      {cut && panels && (
        <>
          <Choice
            label="Boards"
            options={[
              { value: 2 as const, label: 'Two' },
              { value: 3 as const, label: 'Three' },
            ]}
            value={panels.n}
            onChange={(n) => onChange({ ...level, panels: { ...panels, n } })}
          />
          <Check label="One above the other" on={Boolean(panels.stacked)} onChange={(on) => onChange({ ...level, panels: { n: panels.n, ...(on && { stacked: true }) } })} />
        </>
      )}
      <p className="field-note">
        {cut
          ? `A frame cuts the board into ${cut.n === 2 ? 'two' : 'three'}, each ${cut.room.toFixed(1)} m ${cut.axis ? 'high' : 'wide'}, and the same place on the next is ${cut.step} m ${cut.axis ? 'up' : 'along'}. What the player draws on one lands on every board and counts once, and it has to fit on all of them. Put a hen and a goal on each.`
          : 'A frame cuts the board into two or three small ones, and whatever is drawn on one lands in the same place on the others.'}
      </p>
    </>
  );
}

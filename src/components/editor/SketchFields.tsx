import { cap } from '../../editor/goals';
import { setSketch } from '../../editor/sketchLines';
import { INK_IDS } from '../../game/inks';
import type { InkChoice, LevelDef } from '../../game/types';
import { Choice } from './fields';

interface Props {
  level: LevelDef;
  i: number;
  /** The next drag on the board is the new line. */
  drawing: boolean;
  onDraw: () => void;
  onChange: (level: LevelDef, tag: string) => void;
}

const HOLDS = [
  { value: 'free', label: 'Nothing' },
  { value: 'middle', label: 'A pin in the middle' },
  { value: 'ends', label: 'Pins at both ends' },
] as const;
type Hold = (typeof HOLDS)[number]['value'];

const NOTES: Record<Hold, string> = {
  free: 'It hangs there until everything starts, and then it falls.',
  middle: 'It turns round the pin, like a seesaw.',
  ends: 'It stays where it is.',
};

/** A line that is on the board from the start: what it is drawn with, and what holds it up. */
export function SketchFields({ level, i, drawing, onDraw, onChange }: Props) {
  const line = level.sketch![i];
  const hold: Hold = line.held ?? 'free';
  return (
    <>
      <p className="field-note">It is there from the start, and doesn’t count as a shape.</p>
      <button type="button" className={`btn btn-add${drawing ? ' btn-on' : ''}`} aria-pressed={drawing} onClick={onDraw}>
        {drawing ? 'Now draw it on the board' : 'Draw it by hand'}
      </button>
      <Choice<Hold>
        label="Held by"
        options={[...HOLDS]}
        value={hold}
        onChange={(to) => {
          const { held: _, ...rest } = line;
          onChange(setSketch(level, i, to === 'free' ? rest : { ...rest, held: to }), `sketch ${i} held`);
        }}
      />
      <p className="field-note">{NOTES[hold]}</p>
      <Choice<InkChoice>
        label="Ink"
        // Nobody draws it, so it has no echo.
        options={INK_IDS.filter((ink) => ink !== 'echo').map((ink) => ({ value: ink, label: cap(ink) }))}
        value={line.ink ?? 'normal'}
        onChange={(ink) => {
          const { ink: _, ...rest } = line;
          onChange(setSketch(level, i, ink === 'normal' ? rest : { ...rest, ink }), `sketch ${i} ink`);
        }}
      />
      {line.ink === 'bouncy' && line.held && <p className="field-note">On pins alone it gives way instead of bouncing. Put something fixed right beneath it.</p>}
    </>
  );
}

import type { RefObject } from 'react';
import { SCENES } from '../../free/scenes';
import type { LevelDef } from '../../game/types';
import { Thumb } from '../editor/MyLevels';
import { PaperDialog } from '../PaperDialog';

interface Props {
  from: RefObject<HTMLElement | null>;
  board: RefObject<HTMLElement | null>;
  /** Whether there is anything on the board to do something with. */
  lines: boolean;
  pieces: boolean;
  moon: boolean;
  storm: boolean;
  daynight: boolean;
  onScene: (level: LevelDef) => void;
  onSurprise: () => void;
  onWipe: () => void;
  onMoon: () => void;
  onStorm: () => void;
  onDayNight: () => void;
  onLevel: () => void;
  onClose: () => void;
}

/** Other boards to play on, and what to do with this one. */
export function BoardsSheet({ from, board, lines, pieces, moon, storm, daynight, onScene, onSurprise, onWipe, onMoon, onStorm, onDayNight, onLevel, onClose }: Props) {
  /** Done with the sheet. The focus goes to the board, so that Space is Play and not this sheet again. */
  const then = (what: () => void) => () => {
    what();
    onClose();
    board.current?.focus({ preventScroll: true });
  };
  return (
    <PaperDialog title="Boards" className="boards" from={from} onClose={onClose}>
      <ul className="scenes">
        {SCENES.map((s) => (
          <li key={s.id}>
            <button type="button" className="scene" onClick={then(() => onScene(s.level))}>
              <Thumb level={s.level} width={84} />
              <span>{s.title}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="scene" onClick={then(onSurprise)}>
            <span className="scene-surprise" aria-hidden>
              ?
            </span>
            <span>Surprise me</span>
          </button>
        </li>
      </ul>
      <div className="boards-more">
        <button type="button" className="btn" onClick={then(onMoon)}>
          {moon ? 'Back to the farm' : 'Take it all to the moon'}
        </button>
        <button type="button" className="btn" onClick={then(onStorm)}>
          {storm ? 'Clear the sky' : 'Bring on a thunderstorm'}
        </button>
        <button type="button" className="btn" onClick={then(onDayNight)}>
          {daynight ? 'Always day again' : 'Let night fall now and then'}
        </button>
        {lines && (
          <button type="button" className="btn" onClick={then(onWipe)}>
            Rub out the lines
          </button>
        )}
        {pieces && (
          <button type="button" className="btn" onClick={onLevel}>
            Make a level of it
          </button>
        )}
      </div>
      {lines && pieces && <p className="boards-note">A level starts with a clean board, so your lines stay here.</p>}
    </PaperDialog>
  );
}

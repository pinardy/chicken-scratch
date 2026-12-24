import type { MouseEvent } from 'react';
import type { HintNote as Note } from './useHint';

interface Props {
  note: Note;
  onClose: () => void;
}

/** Put the focus on what is left once the button that had it goes, but only for those who use a keyboard. */
function keepFocus(e: MouseEvent, selector: string): void {
  if (e.detail === 0) document.querySelector<HTMLElement>(selector)?.focus();
}

/** A hint, pinned to the board like a scrap of paper, with the way on to the next one. Lines can be drawn through all but its buttons. */
export function HintNote({ note, onClose }: Props) {
  const { text, spoken, next, below } = note;
  return (
    <div className={`board-note board-note-hint${below ? ' board-note-below' : ''}`}>
      <p role="status">
        {text}
        {spoken && <span className="hidden-text"> {spoken}</span>}
      </p>
      <div className="hint-actions">
        {next && (
          <button
            className="note-btn"
            onClick={(e) => {
              keepFocus(e, '.hint-close');
              next.go();
            }}
          >
            {next.label}
          </button>
        )}
        <button
          className="note-btn hint-close"
          onClick={(e) => {
            keepFocus(e, '.btn-hint');
            onClose();
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
}

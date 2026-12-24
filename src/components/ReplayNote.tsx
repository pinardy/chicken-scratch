import { ReplayIcon } from './icons';

/** On the board while a win is shown again. All of it is the button that ends the replay. */
export function ReplayNote({ onStop }: { onStop: () => void }) {
  return (
    <button className="board-note replay-note" onClick={onStop} title="Stop the replay (Esc)" aria-label="Stop the replay" autoFocus>
      <ReplayIcon />
      Replay
      <span className="replay-stop">Stop</span>
    </button>
  );
}

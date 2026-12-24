import type { NextUp } from '../game/whatsLeft';
import { PlayIcon } from './icons';

const WORDS: Record<NextUp['why'], string> = {
  start: 'Start',
  solve: 'Continue',
  stars: 'Go for three stars',
  feather: 'Go for a feather',
};

/** Straight to the level worth playing next. */
export function ContinueSign({ next, title, onPlay }: { next: NextUp; title: string; onPlay: (index: number) => void }) {
  return (
    <button
      className="henhouse-sign continue-sign"
      aria-label={`${WORDS[next.why]}: Level ${next.index + 1}, ${title}`}
      onClick={() => onPlay(next.index)}
    >
      <PlayIcon />
      <span className="henhouse-sign-text">
        <strong>{WORDS[next.why]}</strong>
        <span>
          Level {next.index + 1}, <span className="continue-title">{title}</span>
        </span>
      </span>
    </button>
  );
}

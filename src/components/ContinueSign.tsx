import type { NextUp } from '../game/whatsLeft';
import { PlayIcon } from './icons';

const WORDS: Record<NextUp['why'], string> = {
  start: 'Start',
  solve: 'Continue',
  stars: 'Go for three stars',
  feather: 'Go for a feather',
};

interface Props {
  why: NextUp['why'];
  /** Its number in the barn, or its place on the journey. */
  where: string;
  title: string;
  onPlay: () => void;
}

/** Straight to the level worth playing next. */
export function ContinueSign({ why, where, title, onPlay }: Props) {
  return (
    <button className="henhouse-sign continue-sign" aria-label={`${WORDS[why]}: ${where}, ${title}`} onClick={onPlay}>
      <PlayIcon />
      <span className="henhouse-sign-text">
        <strong>{WORDS[why]}</strong>
        <span>
          {where}, <span className="continue-title">{title}</span>
        </span>
      </span>
    </button>
  );
}

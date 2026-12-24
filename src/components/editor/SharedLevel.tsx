import { useEffect, useRef, useState } from 'react';
import type { Decoded } from '../../editor/codec';
import { newId, saveLevel, type Solve } from '../../editor/store';
import type { LevelDef } from '../../game/types';
import { CopyIcon, PlayIcon } from './icons';
import { Thumb } from './MyLevels';

interface Props {
  decoded: Decoded;
  /** Set once this visitor has solved it, so that a copy counts as solved too. */
  solved?: Solve;
  onPlay: () => void;
  onKept: () => void;
  onBarn: () => void;
}

const TROUBLE = {
  damaged: {
    title: 'This link is broken',
    text: 'Part of the level is missing or mixed up, probably from when the link was copied. Ask for it to be sent again.',
  },
  newer: {
    title: 'This level needs a newer game',
    text: 'It was made with a later version of Chicken Scratch than the one you have. Close the game, open it again while you are online, and try the link once more.',
  },
};

/** The front door for a level that came in a link. Its words are a stranger's, and are marked as such. */
export function SharedLevel({ decoded, solved, onPlay, onKept, onBarn }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBarn();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBarn]);

  const keep = (level: LevelDef) => {
    if (saveLevel({ id: newId(), level, solved })) onKept();
    else setFailed(true);
  };

  if (!decoded.ok) {
    const { title, text } = TROUBLE[decoded.why];
    return (
      <main className="select shared">
        <div className="shared-card">
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <p>{text}</p>
          <button className="btn btn-primary" onClick={onBarn}>
            Go to the barn
          </button>
        </div>
      </main>
    );
  }
  const { level } = decoded;
  return (
    <main className="select shared">
      <div className="shared-card">
        <h1 ref={heading} tabIndex={-1}>
          Someone made you a level
        </h1>
        <Thumb level={level} width={170} />
        <p className="shared-title">{level.title || 'Untitled'}</p>
        <p className="shared-by">Made by another player, words and all.</p>
        <div className="shared-actions">
          <button className="btn btn-primary" onClick={onPlay}>
            <PlayIcon />
            Play
          </button>
          <button className="btn" onClick={() => keep(level)}>
            <CopyIcon />
            Keep a copy
          </button>
          <button className="btn" onClick={onBarn}>
            Go to the barn
          </button>
        </div>
        {failed && (
          <p className="field-note field-warn" role="alert">
            It can’t be saved: the browser’s storage is full or switched off. Hold on to the link instead.
          </p>
        )}
      </div>
    </main>
  );
}

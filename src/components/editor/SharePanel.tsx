import { useMemo, useRef, useState } from 'react';
import { encodeLevel } from '../../editor/codec';
import { unfinished } from '../../editor/goals';
import { isSolved, type Solve } from '../../editor/store';
import type { LevelDef } from '../../game/types';
import { CopyIcon, PlayIcon, ShareIcon } from './icons';
import { shapes } from './LevelPanel';
import { seconds } from './GoalPanel';
import { LINK_PREFIX } from './place';
import { winsByItself } from './winsByItself';

interface Props {
  level: LevelDef;
  solved?: Solve;
  onTest: () => void;
  onGoals: () => void;
}

export const linkTo = (level: LevelDef) => location.origin + location.pathname + LINK_PREFIX + encodeLevel(level);

export function SharePanel({ level, solved, onTest, onGoals }: Props) {
  const problem = unfinished(level);
  const done = isSolved(level, solved);
  return (
    <div className="panel-body">
      <ol className="steps">
        <li className={problem ? 'todo' : 'ok'}>
          <span>Give it a goal</span>
          {problem && (
            <button type="button" className="btn" onClick={onGoals}>
              Pick one
            </button>
          )}
        </li>
        <li className={done ? 'ok' : 'todo'}>
          <span>
            {done ? `You solved it: ${shapes(solved.shapes)}, ${seconds(solved.time)}` : 'Solve it yourself'}
            {!done && <small>{solved ? 'It has changed since you last did.' : 'So your friends know it can be done.'}</small>}
          </span>
          {!done && !problem && (
            <button type="button" className="btn btn-primary" onClick={onTest}>
              <PlayIcon />
              Try it
            </button>
          )}
        </li>
      </ol>
      {done && !problem && <Link level={level} />}
    </div>
  );
}

/** The link, always in plain sight, with the quickest ways to pass it on beside it. */
function Link({ level }: { level: LevelDef }) {
  const link = useMemo(() => linkTo(level), [level]);
  const tooEasy = useMemo(() => winsByItself(level), [level]);
  const field = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid('Copied. Paste it to a friend.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setSaid('Your browser won’t copy it for us. Copy the link above by hand.');
    }
  };
  const share = async () => {
    try {
      await navigator.share({
        title: 'Chicken Scratch',
        text: level.title ? `I made you a Chicken Scratch level: “${level.title}”` : 'I made you a Chicken Scratch level',
        url: link,
      });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) await copy();
    }
  };

  return (
    <>
      {tooEasy && <p className="field-note field-warn">It wins by itself: any shape drawn anywhere is enough. You can still share it.</p>}
      <p className="field-note">The whole level is in this link. Anyone who opens it can play.</p>
      <input ref={field} className="link-field" readOnly value={link} aria-label="Link to this level" onFocus={(e) => e.target.select()} />
      <div className="link-actions">
        {typeof navigator.share === 'function' && (
          <button type="button" className="btn btn-primary" onClick={share}>
            <ShareIcon />
            Send to a friend
          </button>
        )}
        <button type="button" className={`btn${typeof navigator.share === 'function' ? '' : ' btn-primary'}`} onClick={copy}>
          <CopyIcon />
          Copy link
        </button>
      </div>
      <p className="field-note" role="status">
        {said}
      </p>
    </>
  );
}

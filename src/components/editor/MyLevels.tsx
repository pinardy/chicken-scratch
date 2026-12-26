import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { unfinished } from '../../editor/goals';
import { deleteLevel, isSolved, myLevels, newId, saveLevel, type MyLevel } from '../../editor/store';
import type { LevelDef } from '../../game/types';
import { BackIcon } from '../icons';
import { CopyIcon, EditIcon, PlayIcon, PlusIcon, ShareIcon, TrashIcon } from './icons';
import { RemixPick } from './RemixPick';
import { paintThumb } from './scene';

export function Thumb({ level, width }: { level: LevelDef; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => paintThumb(ref.current!, level, width), [level, width]);
  return <canvas ref={ref} className="thumb" style={{ width }} aria-hidden />;
}

interface Props {
  onNew: (id: string) => void;
  onEdit: (id: string, tab?: 'share') => void;
  onPlay: (id: string) => void;
  onBack: () => void;
}

/** The player's own levels: a workbench with one card for each. */
export function MyLevels({ onNew, onEdit, onPlay, onBack }: Props) {
  const [levels, setLevels] = useState(myLevels);
  const [doomed, setDoomed] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    // Another tab may be adding to them.
    const refresh = () => setLevels(myLevels());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (doomed) setDoomed(null);
      else onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, doomed]);

  const duplicate = ({ level, solved }: MyLevel) => {
    const title = level.title ? `${level.title.slice(0, 35)} copy` : '';
    setFailed(!saveLevel({ id: newId(), level: { ...level, title }, solved }));
    setLevels(myLevels());
  };
  const remove = (id: string) => {
    setFailed(!deleteLevel(id));
    setDoomed(null);
    setLevels(myLevels());
    heading.current?.focus({ preventScroll: true });
  };

  return (
    <main className="select henhouse">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Barn (Esc)">
        <BackIcon />
        Barn
      </button>

      <div className="coop">
        <header className="coop-roof">
          <h1 className="wordmark" ref={heading} tabIndex={-1}>
            My levels
          </h1>
        </header>

        <div className="coop-wall workbench">
          <button className="btn btn-new" onClick={() => onNew(newId())}>
            <PlusIcon />
            Build a new level
          </button>
          <RemixPick onMade={onEdit} onFull={() => setFailed(true)} />
          {failed && (
            <p className="field-note field-warn" role="alert">
              That can’t be saved: the browser’s storage is full or switched off.
            </p>
          )}
          {levels.length === 0 && (
            <p className="workbench-empty">
              Nothing here yet. Put a few things on the board, pick a goal, and see if a friend can work it out. Your levels
              are kept on this device.
            </p>
          )}
          <ul className="my-levels">
            {levels.map((mine) => {
              const { id, level, solved } = mine;
              const name = level.title || 'Untitled';
              const problem = unfinished(level);
              return (
                <li key={id} className="my-level">
                  <button className="my-level-open" onClick={() => onEdit(id)} aria-label={`Edit ${name}`}>
                    <Thumb level={level} width={92} />
                  </button>
                  <div className="my-level-text">
                    <h2>{name}</h2>
                    <p>{problem ? 'Needs a goal' : isSolved(level, solved) ? 'Solved, ready to share' : 'Not solved yet'}</p>
                    {doomed === id ? (
                      <div className="my-level-confirm" role="alertdialog" aria-label={`Delete ${name}?`}>
                        <strong>Delete it for good?</strong>
                        <button className="btn btn-danger" autoFocus onClick={() => remove(id)}>
                          Delete
                        </button>
                        <button className="btn" onClick={() => setDoomed(null)}>
                          Keep it
                        </button>
                      </div>
                    ) : (
                      <div className="my-level-actions">
                        <button className="btn" onClick={() => onEdit(id)} aria-label={`Edit ${name}`}>
                          <EditIcon />
                          Edit
                        </button>
                        <button className="btn" onClick={() => onPlay(id)} disabled={problem !== null} aria-label={`Play ${name}`}>
                          <PlayIcon />
                          Play
                        </button>
                        <button className="btn btn-icon" onClick={() => onEdit(id, 'share')} aria-label={`Share ${name}`} title="Share">
                          <ShareIcon />
                        </button>
                        <button className="btn btn-icon" onClick={() => duplicate(mine)} aria-label={`Duplicate ${name}`} title="Duplicate">
                          <CopyIcon />
                        </button>
                        <button className="btn btn-icon" onClick={() => setDoomed(id)} aria-label={`Delete ${name}`} title="Delete">
                          <TrashIcon />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="barn-ground" aria-hidden />
      </div>
    </main>
  );
}

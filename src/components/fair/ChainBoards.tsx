import { useMemo, useState, type FormEvent, type RefObject } from 'react';
import { CHAIN_BOARDS } from '../../fair/chain/boards';
import { MEDAL_NAMES, medalsFor } from '../../fair/chain/medals';
import { MOST_SEED, seedOf, type ChainLog } from '../../fair/chain/store';
import { Thumb } from '../editor/MyLevels';
import { PaperDialog } from '../PaperDialog';
import { Medal, points } from './ChainCard';

interface Props {
  from: RefObject<HTMLElement | null>;
  log: ChainLog;
  /** The board the player is at. */
  now: string;
  onPick: (id: string) => void;
  /** The surprise board with this number, or any. */
  onSurprise: (seed?: number) => void;
  onClose: () => void;
}

/** All the boards there are, with what the player has done on them. */
export function ChainBoards({ from, log, now, onPick, onSurprise, onClose }: Props) {
  const [number, setNumber] = useState(() => `${seedOf(now) ?? ''}`);
  const seed = /^\d{1,4}$/.test(number.trim()) ? Number(number) : 0;
  const last = useMemo(() => Object.entries(log.best).filter(([id]) => seedOf(id)).slice(-4).reverse(), [log]);
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (seed) onSurprise(seed);
  };
  return (
    <PaperDialog title="Boards" className="boards chain-boards" from={from} onClose={onClose}>
      <ul className="scenes">
        {CHAIN_BOARDS.map((b) => {
          const best = log.best[b.id];
          const medals = medalsFor(b.id, best?.score ?? 0);
          return (
            <li key={b.id}>
              <button
                type="button"
                className="scene"
                aria-current={b.id === now || undefined}
                aria-label={`${b.title}. ${best ? `Best ${points(best.score)}${medals ? `, ${MEDAL_NAMES[medals - 1].toLowerCase()} medal` : ''}` : 'Not played yet'}`}
                onClick={() => onPick(b.id)}
              >
                <Thumb level={b} width={84} />
                <span>{b.title}</span>
                <span className="chain-boards-best">
                  {medals > 0 && <Medal of={medals} size={18} />}
                  {best ? points(best.score) : '\u2013'}
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" className="scene" onClick={() => onSurprise()}>
            <span className="scene-surprise" aria-hidden>
              ?
            </span>
            <span>Surprise board</span>
          </button>
        </li>
      </ul>
      <form className="chain-surprise" onSubmit={go}>
        <p>Every surprise board has a number, up to {points(MOST_SEED)}. Tell it to a friend, and they get the same board.</p>
        <label>
          Surprise board no.
          <input value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" maxLength={4} autoComplete="off" />
        </label>
        <button type="submit" className="btn" aria-disabled={!seed}>
          Go
        </button>
        {last.length > 0 && (
          <p className="chain-last">
            {last.map(([id, { score }]) => (
              <button key={id} type="button" className="btn" onClick={() => onPick(id)}>
                No. {seedOf(id)}: {points(score)}
              </button>
            ))}
          </p>
        )}
      </form>
    </PaperDialog>
  );
}

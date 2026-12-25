import { useCallback, useRef, useState } from 'react';
import { TOGETHER_IDS, loadDuo, solvedTogether } from '../../../fair/duo/best';
import type { DuoGame, Hand } from '../../../fair/duo/duoGame';
import { PENS } from '../../../fair/duo/pens';
import { TOGETHER, sharedStars, tallyOf } from '../../../fair/duo/togetherBoards';
import type { Table } from '../../../fair/duo/turns';
import { INK_CHOICES } from '../../../game/inks';
import { InkSwatch } from '../../InkChip';
import { Star } from '../../icons';
import { DuoTable } from './DuoTable';
import { PenMark } from './marks';

const metres = (m: number) => `${m.toFixed(1)} m`;
const RULES = { once: false };
const OWN = [0, 1] as const;

interface Props {
  /** Its number among the boards. */
  at: number;
  onNext: () => void;
  onBack: () => void;
}

/** Side by side: two pens, each with a part of the job, and one goal. */
export function Together({ at, onNext, onBack }: Props) {
  const board = TOGETHER[at];
  const { level, kits, par } = board;
  const [outcome, setOutcome] = useState<{ stars: number; before: number } | null>(null);
  const tries = useRef(0);

  const onEnd = useCallback(
    (game: DuoGame) => {
      tries.current++;
      if (game.status !== 'won') return setOutcome(null);
      const stars = sharedStars(board, game);
      const id = TOGETHER_IDS[at];
      const before = loadDuo().stars[id] ?? 0;
      solvedTogether(id, stars);
      setOutcome({ stars, before });
    },
    [board, at],
  );

  const about = (hand: Hand, game: DuoGame, now: boolean) => (
    <>
      <PenMark pen={hand} />
      <span className="duo-name">
        {PENS[hand].name}
        {now && <span className="hidden-text">, whose turn it is</span>}
      </span>
      <InkSwatch ink={kits[hand].ink} />
      <span className="duo-has">
        <span className="hidden-text">{INK_CHOICES[kits[hand].ink].label}, </span>
        {metres(Math.max(0, kits[hand].metres - game.used(hand)))}
        <span className="hidden-text"> left</span>
      </span>
    </>
  );

  const brief = ({ hand, turns, laid }: Table) => {
    const { ink, wire } = kits[hand];
    const { label, blurb } = INK_CHOICES[ink];
    const left = kits[hand].metres - laid.reduce((sum, s) => (s.hand === hand ? sum + s.cost : sum), 0);
    return (
      <>
        {turns > 1 && <p className="duo-over-to">Hand it over!</p>}
        <PenMark pen={hand} size={58} />
        <h2>{PENS[hand].name}’s turn</h2>
        <div id="duo-brief">
          <p className="duo-ink">
            <InkSwatch ink={ink} />
            <span>
              <strong>{label}:</strong> {blurb}
            </span>
          </p>
          <p>
            You have {metres(left)}.{wire && ' Stay out of the chicken wire: that part is for the other pen.'}
          </p>
          {turns === 1 && <p>Talk it over first. Nothing moves until you have both drawn.</p>}
        </div>
      </>
    );
  };

  const result = (game: DuoGame, again: () => void) => {
    const won = game.status === 'won';
    const { shapes, ink } = tallyOf(board, game);
    const last = at === TOGETHER.length - 1;
    return (
      <div className="sheet duo-result" role="dialog" aria-label={won ? 'You did it together' : 'Not this time'} aria-describedby="duo-result">
        {won && (
          <div className="sheet-stars" role="img" aria-label={`${outcome?.stars ?? 1} of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Star key={n} on={(outcome?.stars ?? 1) >= n} size={40} />
            ))}
          </div>
        )}
        <h2>{won ? 'You did it together!' : 'Not this time'}</h2>
        <div id="duo-result">
          {won ? (
            <ul className="checks">
              <li className="ok">Solved</li>
              <li className={shapes.ok ? 'ok' : 'miss'}>
                {shapes.had} {shapes.had === 1 ? 'shape' : 'shapes'} <span>{par.shapes} or fewer</span>
              </li>
              <li className={ink.ok ? 'ok' : 'miss'}>
                {metres(ink.had)} of ink <span>{metres(par.ink)} or less</span>
              </li>
            </ul>
          ) : (
            <p>
              {game.lostMessage} {tries.current >= 2 ? level.hint : 'The faint lines show what you drew.'}
            </p>
          )}
        </div>
        <div className="sheet-actions">
          <button className={won ? 'btn' : 'btn btn-primary'} onClick={again} autoFocus={!won}>
            Try again
          </button>
          {won && (
            <button className="btn btn-primary" onClick={last ? onBack : onNext} autoFocus>
              {last ? 'All boards' : 'Next board'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <DuoTable
      board={board}
      rules={RULES}
      pens={OWN}
      title={
        <>
          Board {at + 1} <span className="bar-title">{level.title}</span>
        </>
      }
      back="Two players"
      onBack={onBack}
      goal={() => level.goal}
      brief={brief}
      about={about}
      onEnd={onEnd}
      result={result}
      cheer={outcome && (outcome.stars > outcome.before ? (outcome.stars === 3 ? 'burst' : 'puff') : null)}
      restarts
    />
  );
}

import { useCallback, useState } from 'react';
import type { DuoGame, Hand } from '../../../fair/duo/duoGame';
import { ROUNDS_TO_WIN, boardIn, foxIn, henIn, scored, winnerOf, wonBy, type Match } from '../../../fair/duo/match';
import { PENS, type Pen } from '../../../fair/duo/pens';
import type { Table } from '../../../fair/duo/turns';
import { VERSUS, flippedBoard } from '../../../fair/duo/versusBoards';
import { INK_CHOICES } from '../../../game/inks';
import { InkSwatch } from '../../InkChip';
import { DuoTable } from './DuoTable';
import { PenMark, RolePicture } from './marks';

const RULES = { once: true };
const SIGNS = ['Fox: keep the hen out of the nest.', 'Hen: get her into the nest.'];

interface Props {
  match: Match;
  onScored: (match: Match) => void;
  /** Another match, once this one is over. */
  onNew: () => void;
  onBack: () => void;
}

/** Hen against fox: the fox draws first, the hen has the last word, and then it turns out. */
export function Versus({ match, onScored, onNew, onBack }: Props) {
  /** The match as it was before the round on screen, which stays there after it has been scored. */
  const [shown, setShown] = useState(match);
  const [henWon, setHenWon] = useState(false);
  const round = shown.rounds.length;
  const { board: at, flipped } = boardIn(shown, VERSUS.length);
  const board = flipped ? flippedBoard(at) : VERSUS[at];
  const pens = [foxIn(shown), henIn(shown)] as const;

  const onEnd = useCallback(
    (game: DuoGame) => {
      const home = game.status === 'won';
      setHenWon(home);
      onScored(scored(shown, home));
    },
    [shown, onScored],
  );

  const nextRound = () => {
    setHenWon(false);
    setShown(match);
  };

  const about = (hand: Hand, _game: DuoGame, now: boolean) => {
    const pen = pens[hand];
    const won = wonBy(match, pen);
    return (
      <>
        <PenMark pen={pen} />
        <span className="duo-name">
          {PENS[pen].name}
          <span className="hidden-text">
            , the {hand ? 'hen' : 'fox'}
            {now && ', whose turn it is'}
          </span>
        </span>
        <RolePicture hand={hand} size={26} />
        <Pips won={won} />
      </>
    );
  };

  const brief = ({ hand, turns }: Table) => {
    const pen = pens[hand];
    const { ink, metres } = board.kits[hand];
    const { label, blurb } = INK_CHOICES[ink];
    return (
      <>
        <p className="duo-over-to">{turns > 1 ? 'Hand it over!' : `Round ${round + 1}`}</p>
        <div className="duo-who">
          <PenMark pen={pen} size={48} />
          <RolePicture hand={hand} size={56} />
        </div>
        <h2>{PENS[pen].name}’s turn</h2>
        <div id="duo-brief">
          <p>
            <strong>You are the {hand ? 'hen' : 'fox'}.</strong> {hand ? 'Get her into the nest all the same. You have the last word.' : 'Draw something that keeps her out of the nest. You can’t draw over it, or it would only want a lid.'}
          </p>
          <p className="duo-ink">
            <InkSwatch ink={ink} />
            <span>
              {ink === 'normal' ? `${metres} m of ink.` : `${metres} m of ${label.toLowerCase()}: ${blurb}.`}
              {round === 0 && turns === 1 && ' Pick a pen each. The fox changes every round.'}
            </span>
          </p>
        </div>
      </>
    );
  };

  const result = (game: DuoGame) => {
    const winner = pens[henWon ? 1 : 0];
    const champion = winnerOf(match);
    return (
      <div className="sheet duo-result" role="dialog" aria-label={champion === null ? `The round goes to ${PENS[winner].name}` : `${PENS[champion].name} wins the match`} aria-describedby="duo-result">
        <div className="duo-who">
          <PenMark pen={winner} size={48} />
          <RolePicture hand={henWon ? 1 : 0} size={56} />
        </div>
        <h2>{champion === null ? (henWon ? 'She is home!' : 'The fox did it!') : `${PENS[champion].name} wins the match!`}</h2>
        <div id="duo-result">
          <p>
            {henWon ? 'The hen is in the nest.' : game.lostMessage} {champion === null && `The round goes to ${PENS[winner].name}.`}
          </p>
          <Tally match={match} />
          {champion === null && <p>Now {PENS[foxIn(match)].name} is the fox{match.rounds.length % 2 ? ', and the board is the other way round' : ', on another board'}.</p>}
        </div>
        <div className="sheet-actions">
          {champion === null ? (
            <button className="btn btn-primary" onClick={nextRound} autoFocus>
              Next round
            </button>
          ) : (
            <>
              <button className="btn" onClick={onBack}>
                All done
              </button>
              <button className="btn btn-primary" onClick={onNew} autoFocus>
                Another match
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <DuoTable
      key={round}
      board={board}
      rules={RULES}
      pens={pens}
      title={
        <>
          Round {round + 1} <span className="bar-title">{board.level.title}</span>
        </>
      }
      back="Two players"
      onBack={onBack}
      goal={(hand) => (hand === null ? (henWon ? 'She is home!' : 'Will she get there?') : SIGNS[hand])}
      brief={brief}
      about={about}
      onEnd={onEnd}
      result={result}
      cheer={winnerOf(match) === null ? 'puff' : 'burst'}
    />
  );
}

/** A dot for every round it takes, filled in for each one won. */
function Pips({ won }: { won: number }) {
  return (
    <span className="duo-pips" role="img" aria-label={`${won} of ${ROUNDS_TO_WIN} rounds won`}>
      {Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (
        <i key={i} className={i < won ? 'on' : undefined} />
      ))}
    </span>
  );
}

function Tally({ match }: { match: Match }) {
  return (
    <p className="duo-tally">
      {([0, 1] as Pen[]).map((pen) => (
        <span key={pen}>
          <PenMark pen={pen} size={30} />
          <span className="hidden-text">{PENS[pen].name}</span> <b>{wonBy(match, pen)}</b>
        </span>
      ))}
    </p>
  );
}

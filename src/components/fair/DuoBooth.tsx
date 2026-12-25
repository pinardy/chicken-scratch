import { useCallback, useEffect, useState } from 'react';
import '../../styles/duo.css';
import { comesNext, loadDuo, wonMatch } from '../../fair/duo/best';
import { newMatch, nextFrom, winnerOf, type Match } from '../../fair/duo/match';
import { TOGETHER } from '../../fair/duo/togetherBoards';
import { DuoMenu } from './duo/DuoMenu';
import { Together } from './duo/Together';
import { Versus } from './duo/Versus';
import type { BoothProps } from './Fairground';

/** Which game is on, if any. The history entry carries it, so that Back leads to the choice between them, and a reload is no harm. */
type Place = { game: 'together'; board: number } | { game: 'versus' };

function placeNow(): Place | null {
  const at = (history.state as { duo?: { game?: unknown; board?: unknown } } | null)?.duo;
  if (at?.game === 'versus') return { game: 'versus' };
  if (at?.game !== 'together' || typeof at.board !== 'number' || !TOGETHER[at.board]) return null;
  return { game: 'together', board: at.board };
}

/** The match under way. It is there for as long as the page is, also after a visit to another booth. */
let underWay: Match | null = null;

function freshMatch(): Match {
  const log = loadDuo();
  // The hen is the easier part to begin with, so the pens take turns at that as well.
  return newMatch(log.matches % 2 ? 0 : 1, log.next);
}

/** Two players on one device: side by side, or hen against fox. */
export default function DuoBooth({ onBack }: BoothProps) {
  const [place, setPlace] = useState(placeNow);
  const [match, setMatch] = useState(() => (placeNow()?.game === 'versus' ? (underWay ??= freshMatch()) : underWay));
  /** Every match is a new screen. */
  const [number, setNumber] = useState(0);

  const put = useCallback((next: Match) => {
    underWay = next;
    setMatch(next);
  }, []);

  const enter = useCallback(
    (to: Place | null) => {
      // With Forward the player can come back to a match that is over by now.
      if (to?.game === 'versus' && (!underWay || winnerOf(underWay) !== null)) {
        put(freshMatch());
        setNumber((n) => n + 1);
      }
      setPlace(to);
    },
    [put],
  );

  useEffect(() => {
    const onPop = () => enter(placeNow());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [enter]);

  const go = useCallback(
    (to: Place, mode: 'pushState' | 'replaceState' = 'pushState') => {
      try {
        history[mode]({ ...(history.state as object | null), duo: to }, '');
      } catch {
        /* history unavailable (some embedded contexts): the buttons in here still work */
      }
      enter(to);
    },
    [enter],
  );

  const toMenu = useCallback(() => {
    if (placeNow()) history.back();
    else enter(null);
  }, [enter]);

  const newOne = useCallback(() => {
    put(freshMatch());
    setNumber((n) => n + 1);
  }, [put]);

  const onScored = useCallback(
    (next: Match) => {
      put(next);
      comesNext(nextFrom(next));
      const winner = winnerOf(next);
      if (winner !== null) wonMatch(winner);
    },
    [put],
  );

  if (place?.game === 'together') {
    const { board } = place;
    return <Together key={board} at={board} onNext={() => go({ game: 'together', board: board + 1 }, 'replaceState')} onBack={toMenu} />;
  }
  if (place?.game === 'versus' && match) return <Versus key={number} match={match} onScored={onScored} onNew={newOne} onBack={toMenu} />;

  return (
    <DuoMenu
      log={loadDuo()}
      match={match && winnerOf(match) === null && match.rounds.length ? match : null}
      onBoard={(board) => go({ game: 'together', board })}
      onMatch={(fresh) => {
        if (fresh) newOne();
        go({ game: 'versus' });
      }}
      onBack={onBack}
    />
  );
}

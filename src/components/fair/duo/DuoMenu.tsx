import { useEffect, useRef } from 'react';
import { TOGETHER_IDS, type DuoLog } from '../../../fair/duo/best';
import { ROUNDS_TO_WIN, wonBy, type Match } from '../../../fair/duo/match';
import { PENS } from '../../../fair/duo/pens';
import { TOGETHER } from '../../../fair/duo/togetherBoards';
import { BackIcon, Stars } from '../../icons';
import { PenMark, RolePicture } from './marks';

interface Props {
  log: DuoLog;
  /** A match that is not over yet. */
  match: Match | null;
  onBoard: (at: number) => void;
  onMatch: (fresh: boolean) => void;
  onBack: () => void;
}

/** Where two players pick what to play: together, or against each other. */
export function DuoMenu({ log, match, onBoard, onMatch, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  const next = TOGETHER_IDS.findIndex((id) => !log.stars[id]);

  return (
    <main className="select fair duo-menu">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Fairground (Esc)">
        <BackIcon />
        Fairground
      </button>
      <h1 className="wordmark" ref={heading} tabIndex={-1}>
        Two players
      </h1>
      <p className="duo-lead">
        One device and two pens. One of you is <PenMark pen={0} size={24} /> <strong>{PENS[0].name}</strong>, the other <PenMark pen={1} size={24} /> <strong>{PENS[1].name}</strong>. Hand
        it over when it is the other’s turn.
      </p>
      <div className="duo-games">
        <section className="duo-game" aria-labelledby="duo-together">
          <span className="duo-pair" aria-hidden>
            <PenMark pen={0} size={52} />
            <PenMark pen={1} size={52} />
          </span>
          <h2 id="duo-together">Side by side</h2>
          <p>Each pen can do only half the job, so make a plan. When you have both drawn, let go and see.</p>
          <button className="btn btn-primary" onClick={() => onBoard(Math.max(0, next))}>
            {next < 0 ? 'Play them again' : next === 0 ? 'Play' : `Go on at board ${next + 1}`}
          </button>
          <ol className="duo-boards">
            {TOGETHER.map(({ level }, at) => {
              const stars = log.stars[TOGETHER_IDS[at]] ?? 0;
              return (
                <li key={level.id}>
                  <button onClick={() => onBoard(at)}>
                    <b>{at + 1}</b>
                    <span>{level.title}</span>
                    <Stars count={stars} size={16} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="duo-game" aria-labelledby="duo-versus">
          <span className="duo-pair" aria-hidden>
            <RolePicture hand={1} size={60} />
            <RolePicture hand={0} size={64} />
          </span>
          <h2 id="duo-versus">Hen against fox</h2>
          <p>One wants the hen in the nest, the other wants to keep her out of it.</p>
          {match ? (
            <>
              <p className="duo-record">
                {PENS[0].name} {wonBy(match, 0)}, {PENS[1].name} {wonBy(match, 1)}.
              </p>
              <div className="duo-start">
                <button className="btn btn-primary" onClick={() => onMatch(false)}>
                  Go on with round {match.rounds.length + 1}
                </button>
                <button className="btn" onClick={() => onMatch(true)}>
                  New match
                </button>
              </div>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => onMatch(true)}>
              Play a match
            </button>
          )}
          <ul className="duo-rules">
            <li>The fox draws first, with little ink. The hen draws last, with more.</li>
            <li>Then it all runs. In the nest is a round for the hen, anything else is one for the fox.</li>
            <li>Nobody can draw close to the hen or the nest, and the fox can’t draw over the nest either.</li>
            <li>You change sides every round. Whoever wins {ROUNDS_TO_WIN} rounds first has won.</li>
          </ul>
          {log.matches > 0 && (
            <p className="duo-record">
              Matches won: {PENS[0].name} {log.wins[0]}, {PENS[1].name} {log.wins[1]}.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

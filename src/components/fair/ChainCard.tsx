import { useId } from 'react';
import { MEDALS, MEDAL_NAMES, medalsFor } from '../../fair/chain/medals';
import type { ChainScore, Link } from '../../fair/chain/score';
import type { Best } from '../../fair/chain/store';
import { FLOOR_BAND } from '../../game/render/theme';
import { BOARD_H, BOARD_W } from '../../game/types';
import { RestartIcon } from '../icons';

export const points = (n: number): string => n.toLocaleString('en');

/** One, two or three bars on it say which it is to those who can't tell the colours apart. */
export function Medal({ of, size, won = true }: { of: number; size: number; won?: boolean }) {
  return (
    <svg className={`medal medal-${won ? of : 'none'}`} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={won ? `${MEDAL_NAMES[of - 1]} medal` : `No ${MEDAL_NAMES[of - 1].toLowerCase()} medal yet`}>
      <path className="medal-ribbon" d="M6.5 1h4L12 5l1.5-4h4l-3 9h-5z" />
      <circle cx="12" cy="15" r="7.6" />
      {Array.from({ length: of }, (_, i) => (
        <path key={i} className="medal-bar" d={`M${12 + (i - (of - 1) / 2) * 3} 12v6`} />
      ))}
    </svg>
  );
}

interface Props {
  id: string;
  score: ChainScore;
  /** The best there was before this. */
  before?: Best;
  surprise: boolean;
  onLook: () => void;
  onAgain: () => void;
  onNext: () => void;
}

/** What the line was worth, once everything is at rest. */
export function ChainCard({ id, score, before, surprise, onLook, onAgain, onNext }: Props) {
  const { total, things, setOff, longest } = score;
  const told = useId();
  const medals = medalsFor(id, total);
  const links = longest?.n ?? 0;
  const beaten = total > (before?.score ?? 0);
  return (
    // Its label is what a screen reader says when the focus lands on Again, and the only time the score is told.
    <div className="sheet chain-card" role="dialog" aria-label={`Score ${points(total)}${medals ? `, ${MEDAL_NAMES[medals - 1].toLowerCase()} medal` : ''}`} aria-describedby={told}>
      <h2>{points(total)}</h2>
      <div id={told}>
        <p>
          {total === 0
            ? 'Nothing went off. Try somewhere else.'
            : `${setOff.size} of ${things} things set off${links > 1 ? `, ${links === 10 ? '10 or more' : links} in a chain` : ''}.`}
        </p>
        {total > 0 && (
          <p className="chain-best">{beaten ? (before ? `New best! It was ${points(before.score)}.` : 'Your first score here.') : `Your best is ${points(before!.score)}.`}</p>
        )}
      </div>
      {MEDALS[id] && (
        <ul className="chain-medals">
          {MEDALS[id].map((at, i) => (
            <li key={at} className={total >= at ? 'won' : undefined}>
              <Medal of={i + 1} size={38} won={total >= at} />
              <span>{points(at)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="chain-look">
        <button className="btn" onClick={onLook}>
          {links > 1 ? 'Show the chain' : 'Look at the board'}
        </button>
      </div>
      <div className="sheet-actions">
        <button className="btn btn-primary" onClick={onAgain} autoFocus>
          <RestartIcon />
          Again
        </button>
        <button className="btn" onClick={onNext} title="Next board (N)">
          {surprise ? 'Another board' : 'Next board'}
        </button>
      </div>
    </div>
  );
}

/** The longest chain, from one thing to the next, laid over the board. */
export function ChainTrace({ chain }: { chain: Link[] }) {
  // What sends another thing on is in there twice, before and after.
  const links = chain.filter((l, i) => i === 0 || l.n > chain[i - 1].n);
  if (links.length < 2) return null;
  const at = links.map((l) => [l.at[0], BOARD_H - l.at[1]]);
  const path = `M${at.map((p) => p.join(' ')).join('L')}`;
  return (
    <svg className="board-layer chain-trace" viewBox={`0 0 ${BOARD_W} ${BOARD_H + FLOOR_BAND}`} aria-hidden>
      <path className="chain-trace-edge" d={path} />
      <path d={path} />
      {at.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="0.3" />
          <text y="0.14">{links[i].n}</text>
        </g>
      ))}
    </svg>
  );
}

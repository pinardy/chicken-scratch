import type { LevelDef, Result } from '../game/types';
import { RestartIcon, Star } from './icons';

interface LostProps {
  level: LevelDef;
  onRestart: () => void;
}

/** Shown over the board when an attempt fails. */
export function LostSheet({ level, onRestart }: LostProps) {
  return (
    <div className="sheet" role="alertdialog" aria-label="Attempt over">
      <h2>{level.lost ?? 'That attempt is over.'}</h2>
      <div className="sheet-actions">
        <button className="btn btn-primary" onClick={onRestart} autoFocus>
          <RestartIcon />
          Restart
        </button>
      </div>
    </div>
  );
}

interface ResultProps {
  level: LevelDef;
  result: Result;
  newBest: boolean;
  onRestart: () => void;
  onBack: () => void;
  onNext?: () => void;
}

/** Shown over the board when the level is solved. */
export function ResultSheet({ level, result, newBest, onRestart, onBack, onNext }: ResultProps) {
  return (
    <div className="sheet" role="dialog" aria-label="Level solved">
      <div className="sheet-stars">
        {[1, 2, 3].map((n) => (
          <span key={n} className="pop" style={{ animationDelay: `${n * 140}ms` }}>
            <Star on={result.stars >= n} size={44} />
          </span>
        ))}
      </div>
      <h2>{newBest ? 'New best' : 'Solved'}</h2>
      <ul className="checks">
        <li className="ok">Goal reached</li>
        <li className={result.underShapes ? 'ok' : 'miss'}>
          {result.shapes} {result.shapes === 1 ? 'shape' : 'shapes'}
          <span>star at {level.par.shapes} or fewer</span>
        </li>
        <li className={result.underTime ? 'ok' : 'miss'}>
          {result.time.toFixed(1)} s<span>star at {level.par.time} s or less</span>
        </li>
      </ul>
      <div className="sheet-actions">
        <button className="btn" onClick={onRestart}>
          <RestartIcon />
          Restart
        </button>
        {onNext ? (
          <button className="btn btn-primary" onClick={onNext} autoFocus>
            Next level
          </button>
        ) : (
          <button className="btn btn-primary" onClick={onBack} autoFocus>
            All levels
          </button>
        )}
      </div>
    </div>
  );
}

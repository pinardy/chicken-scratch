import { useId, type ReactNode } from 'react';
import { isWorn, markSeen, nameInText, wear, type Item, type Reward } from '../game/flock';
import type { Bonus, LevelDef, Result } from '../game/types';
import { BonusCard } from './Bonus';
import { GoldenCard } from './GoldenEgg';
import { HenPicture, useOutfit, withItem } from './Hen';
import { UndoIcon } from './editor/icons';
import { FlagIcon, RestartIcon, Star } from './icons';

interface LostProps {
  message: string;
  onRestart: () => void;
  onUndo: () => void;
  /** What undo takes back. */
  undoLabel: string;
  /** Back to the last flag, if there is one up. */
  onFlag?: () => void;
  /** Ink golf: what either of them costs. */
  price?: string;
}

/** Shown over the board when an attempt fails. */
export function LostSheet({ message, onRestart, onUndo, undoLabel, onFlag, price }: LostProps) {
  return (
    <div className="sheet" role="alertdialog" aria-label="Attempt over">
      <h2>{message}</h2>
      {price && <p className="sheet-price">Either way it costs you {price}.</p>}
      <div className="sheet-actions">
        <button className="btn" onClick={onRestart}>
          <RestartIcon />
          Restart
        </button>
        <button className={`btn${onFlag ? '' : ' btn-primary'}`} onClick={onUndo} autoFocus={!onFlag}>
          <UndoIcon />
          {undoLabel}
        </button>
        {onFlag && (
          <button className="btn btn-primary" onClick={onFlag} autoFocus>
            <FlagIcon />
            Go on from the last flag
          </button>
        )}
      </div>
    </div>
  );
}

interface ResultProps {
  level: LevelDef;
  result: Result;
  newBest: boolean;
  /** To make the level a favourite, beside the heading. */
  heart?: ReactNode;
  reward: Reward | null;
  bonus?: Bonus;
  /** Whether the player had the feather for it before this attempt. */
  hadFeather: boolean;
  /** Something more to say about the win. */
  note?: ReactNode;
  /** More to do with the win, as small buttons above the main ones. */
  extras?: ReactNode;
  /** The win is only just in, so things may dance. */
  cheering?: boolean;
  onRestart: () => void;
  onBack: () => void;
  backLabel?: string;
  onNext?: () => void;
}

/** One newly unlocked breed or hat, with a button to put it on there and then. */
function Prize({ item }: { item: Item }) {
  const outfit = useOutfit();
  const worn = isWorn(item, outfit);
  const [verb, done] = item.kind === 'hat' ? ['Wear it', 'Wearing it'] : ['Pick her', 'Picked'];
  return (
    <div className="prize">
      <HenPicture outfit={withItem(outfit, item)} size={56} />
      <p>
        New {item.kind}
        <strong>{item.name}</strong>
      </p>
      <button
        className="btn"
        aria-disabled={worn}
        aria-label={worn ? undefined : `${verb}: ${item.name}`}
        // Enter anywhere else on this screen means "next level".
        onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()}
        onClick={() => {
          if (worn) return;
          wear(item);
          markSeen([item]);
        }}
      >
        {worn ? done : verb}
      </button>
    </div>
  );
}

/** Shown over the board when the level is solved. */
export function ResultSheet({ level, result, newBest, heart, reward, bonus, hadFeather, note, extras, cheering, onRestart, onBack, backLabel = 'All levels', onNext }: ResultProps) {
  const prizeId = useId();
  const bonusId = useId();
  const outfit = useOutfit();
  return (
    <div className="sheet" data-cheering={cheering || undefined} role="dialog" aria-label="Level solved" aria-describedby={`${bonus ? bonusId : ''} ${reward ? prizeId : ''}`.trim() || undefined}>
      <div className="sheet-stars">
        {[1, 2, 3].map((n) => (
          <span key={n} className="pop" style={{ animationDelay: `${n * 140}ms` }}>
            <Star on={result.stars >= n} size={44} />
          </span>
        ))}
        {result.stars === 3 && <HenPicture className="sheet-hen" outfit={outfit} size={50} />}
      </div>
      <div className="sheet-heading">
        <h2>{newBest ? 'New best' : 'Solved'}</h2>
        {heart}
      </div>
      <ul className="checks">
        <li className="ok">Goal reached</li>
        <li className={result.underShapes ? 'ok' : 'miss'}>
          {result.star === undefined ? `${result.shapes} ${result.shapes === 1 ? 'shape' : 'shapes'}` : `Star ${result.star ? 'touched' : 'missed'}`}
          <span>{level.placing && result.star === undefined ? 'nothing to draw here' : result.star === undefined ? `star at ${level.par.shapes} or fewer` : 'the one that hangs there'}</span>
        </li>
        <li className={result.underTime ? 'ok' : 'miss'}>
          {result.time.toFixed(1)} s<span>star at {level.par.time} s or less</span>
        </li>
      </ul>
      {bonus && <BonusCard id={bonusId} bonus={bonus} met={result.bonus === true} had={hadFeather} />}
      {result.golden && <GoldenCard />}
      {reward && (
        <div id={prizeId}>
          {reward.unlocked.map((item) => (
            <Prize key={item.id} item={item} />
          ))}
          {reward.unlocked.length === 0 && reward.next && (
            <p className="prize-next">
              {reward.next.toGo} more {reward.next.toGo === 1 ? 'star' : 'stars'} to the {nameInText(reward.next.item)}
            </p>
          )}
        </div>
      )}
      {note}
      {extras && <div className="sheet-extras">{extras}</div>}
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
            {backLabel}
          </button>
        )}
      </div>
    </div>
  );
}

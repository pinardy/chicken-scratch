import { useEffect, useRef } from 'react';
import { COURSE_NAMES, against, inkText, parTo, sum, type CourseId } from '../../../fair/golf/score';
import { cardText } from '../../../fair/golf/share';
import { HenPicture, useOutfit } from '../../Hen';
import { ShareIcon } from '../../editor/icons';
import { BackIcon } from '../../icons';
import { useShareText } from '../useShareText';
import { ScoreCard } from './ScoreCard';

interface Props {
  course: CourseId;
  titles: readonly string[];
  scores: readonly number[];
  best: readonly number[] | undefined;
  onNew: () => void;
  onBack: () => void;
}

/** The end of a round. */
export function FinalCard({ course, titles, scores, best, onNew, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const outfit = useOutfit();
  const total = sum(scores);
  const isBest = best?.every((score, hole) => score === scores[hole]);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const { share, said } = useShareText(() => cardText(course, scores));

  return (
    <main className="select fair golf-house">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Ink golf (Esc)">
        <BackIcon />
        Ink golf
      </button>
      <section className="golf-final" aria-labelledby="golf-final">
        <HenPicture className="golf-hen" outfit={outfit} size={64} />
        <h1 id="golf-final" ref={heading} tabIndex={-1}>
          {inkText(total)} <small>{against(total, parTo(course))}</small>
        </h1>
        <p>
          {COURSE_NAMES[course]}. {isBest ? 'Your best round yet!' : best ? `Your best round is ${inkText(sum(best))}.` : ''}
        </p>
        <ScoreCard course={course} titles={titles} scores={scores} />
        <div className="golf-start">
          <button className="btn" onClick={share}>
            <ShareIcon />
            Share
          </button>
          <button className="btn btn-primary" onClick={onNew}>
            Play again
          </button>
        </div>
        <p role="status">{said}</p>
      </section>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';

/** How many of the dominoes have fallen: a row of little ones under the goal, which lie down one after the other. */
export function DominoCount({ all, down }: { all: number; down: number }) {
  const [told, setTold] = useState('');
  const was = useRef(down);
  useEffect(() => {
    if (down === was.current) return;
    was.current = down;
    if (!down) return setTold('');
    // A whole row in a second or two is said once, when it is over.
    const wait = setTimeout(() => setTold(down === all ? 'All the dominoes are down.' : `${down} of ${all} dominoes are down.`), 700);
    return () => clearTimeout(wait);
  }, [down, all]);
  return (
    <>
      <p className="tile-count" data-done={down === all || undefined}>
        <span className="tile-row" aria-hidden>
          {Array.from({ length: all }, (_, i) => (
            <i key={i} data-down={i < down || undefined} />
          ))}
        </span>
        <span className="hidden-text">Dominoes down: </span>
        <span className="tile-sum">
          {down}/{all}
        </span>
      </p>
      <p className="hidden-text" role="status">
        {told}
      </p>
    </>
  );
}

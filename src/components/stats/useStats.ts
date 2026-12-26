import { useEffect, useRef, useState } from 'react';
import { loadProgress } from '../../game/storage';
import type { Status } from '../../game/types';
import type { Attempt } from '../../game/undo';
import { onAway, takeTime } from '../../stats/clock';
import { addStats } from '../../stats/store';
import { Visit } from '../../stats/visit';
import { modeOf } from '../../stickers/feats';

/** Keeps the tally board up to date with a level being played. `told` changes with every undo. */
export function useStats(game: Attempt, status: Status, told: string, custom?: Parameters<typeof modeOf>[0]): void {
  const [visit] = useState(() => new Visit(game.level.id, modeOf(custom), !Object.hasOwn(loadProgress(), game.level.id)));
  const lastTold = useRef(told);
  // At first sight, before it moves on.
  visit.see(game, told !== lastTold.current);

  useEffect(() => {
    lastTold.current = told;
  }, [told]);

  useEffect(() => {
    const save = () => {
      const more = visit.settle(game);
      if (more) addStats({ ...more, counts: { ...more.counts, time: takeTime() } });
    };
    if (status === 'won' || status === 'lost') save();
    const unhook = onAway(save);
    return () => {
      unhook();
      save();
    };
  }, [visit, game, status]);
}

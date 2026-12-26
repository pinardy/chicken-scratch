import { useEffect } from 'react';
import { runClock } from '../../stats/clock';
import { usePaused } from '../modal';

/** Counts the time that is spent on this board. */
export function usePlayClock(): void {
  const paused = usePaused();
  useEffect(() => (paused ? undefined : runClock()), [paused]);
}

import { useEffect, useState } from 'react';
import { dayOf } from '../game/daily/calendar';

export const today = () => dayOf(new Date());

/** Which day it is, kept right while the page stays open: past midnight, and when the clock or the time zone is changed. */
export function useToday(): number {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const look = () => setDay(today());
    // Timers run late in a page that is out of sight, so it also looks when the player comes back.
    const timer = setInterval(look, 30_000);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return day;
}

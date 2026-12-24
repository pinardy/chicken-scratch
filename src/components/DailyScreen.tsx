import { useCallback, useMemo, useRef, useState } from 'react';
import { dateText, loadLog, saveLog, withWin } from '../game/daily/calendar';
import { dailyLevel, rowOf } from '../game/daily/rows';
import { nameOf } from '../game/daily/twist';
import type { Result } from '../game/types';
import { DailyNote, type DailyPick } from './Daily';
import GameScreen from './GameScreen';
import { today, useToday } from './useToday';

/**
 * The daily puzzle, played in the real game. Its stars are kept in a book of their own (game/daily/calendar.ts), apart
 * from the player's progress. It stays the puzzle of the day it was opened on, also when midnight passes meanwhile.
 */
export default function DailyScreen({ pick, onBack }: { pick: DailyPick; onBack: () => void }) {
  const late = pick === 'yesterday';
  const [day] = useState(() => (late ? today() - 1 : today()));
  const now = useToday();
  const [log, setLog] = useState(loadLog);
  const latest = useRef(log);
  const level = useMemo(() => dailyLevel(day), [day]);

  const solved = useCallback(
    (_id: string, result: Result) => {
      latest.current = withWin(latest.current, day, result, late);
      saveLog(latest.current);
      setLog(latest.current);
    },
    [day, late],
  );

  return (
    <GameScreen
      level={level}
      custom={{
        label: late ? 'Yesterday' : 'Daily',
        back: 'Levels',
        daily: { date: dateText(day), twist: nameOf(rowOf(day).twist), note: <DailyNote log={log} day={day} today={now} late={late} /> },
      }}
      best={log.days[day]}
      onBack={onBack}
      onSolved={solved}
      reward={null}
    />
  );
}

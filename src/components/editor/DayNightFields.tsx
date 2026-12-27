import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Choice, Slider } from './fields';
import { seconds } from './GoalPanel';

type Sky = NonNullable<LevelDef['daynight']>;

/** How long a day and a night last, and which comes first. */
export function DayNightFields({ daynight, onChange }: { daynight: Sky; onChange: (daynight: Sky, tag: string) => void }) {
  const { day, night, from = 'day' } = daynight;
  // Left out for a level that begins by day, as in what comes out of a link.
  const sky = (day: number, night: number, from: 'day' | 'night'): Sky => ({ day, night, ...(from === 'night' ? { from } : {}) });
  return (
    <>
      <Choice
        label="Begins"
        options={[
          { value: 'day' as const, label: 'By day' },
          { value: 'night' as const, label: 'By night' },
        ]}
        value={from}
        onChange={(v) => onChange(sky(day, night, v), 'dayFrom')}
      />
      <Slider label="A day lasts" value={day} min={NUM.dayLasts.min} max={NUM.dayLasts.max} step={0.5} show={seconds} onChange={(v) => onChange(sky(v, night, from), 'day')} />
      <Slider label="A night lasts" value={night} min={NUM.dayLasts.min} max={NUM.dayLasts.max} step={0.5} show={seconds} onChange={(v) => onChange(sky(day, v, from), 'night')} />
    </>
  );
}

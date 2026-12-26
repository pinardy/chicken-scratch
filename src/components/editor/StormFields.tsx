import { NUM } from '../../editor/limits';
import type { LevelDef } from '../../game/types';
import { Slider } from './fields';
import { seconds } from './GoalPanel';

type Beat = NonNullable<LevelDef['storm']>;

/** When lightning strikes. */
export function StormFields({ storm, onChange }: { storm: Beat; onChange: (storm: Beat, tag: string) => void }) {
  const { every, first = every } = storm;
  // Left out where they are the same, as in what comes out of a link.
  const beat = (every: number, first: number): Beat => ({ every, ...(first === every ? {} : { first }) });
  return (
    <>
      <Slider label="Strikes every" value={every} min={NUM.storm.min} max={NUM.storm.max} step={0.5} show={seconds} onChange={(v) => onChange(beat(v, storm.first ?? v), 'stormEvery')} />
      <Slider label="First strike after" value={first} min={NUM.storm.min} max={NUM.storm.max} step={0.5} show={seconds} onChange={(v) => onChange(beat(every, v), 'stormFirst')} />
    </>
  );
}

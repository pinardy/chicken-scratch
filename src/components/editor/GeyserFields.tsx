import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import { beatOf, holdsDown } from '../../game/geyser';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  gravity: number;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a geyser. */
export function GeyserFields({ p, gravity, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { every, first = every, high } = p.geyser!;
  const set = (next: { every?: number; first?: number; lasts?: number; high?: number }, tag: string) =>
    onChange((q) => {
      const was = q.geyser!;
      const now = { every: was.every, first: was.first ?? was.every, lasts: was.lasts, high: was.high, ...next };
      // As long as nobody says otherwise, the first is a beat like any other. It is left out then, as in what comes out of a link.
      if (next.every && was.first === undefined) now.first = next.every;
      const { first: at, ...rest } = now;
      return { ...q, geyser: { ...rest, ...(at === now.every ? {} : { first: at }) } };
    }, tag);
  return (
    <>
      <Slider label="Shoots up to" value={high} min={NUM.geyserHigh.min} max={NUM.geyserHigh.max} step={0.1} show={m} onChange={(v) => set({ high: v }, 'high')} />
      <Slider label="Starts every" value={every} min={NUM.geyserEvery.min} max={NUM.geyserEvery.max} step={0.1} show={seconds} onChange={(v) => set({ every: v }, 'every')} />
      <Slider label="First after" value={first} min={NUM.geyserEvery.min} max={NUM.geyserEvery.max} step={0.1} show={seconds} onChange={(v) => set({ first: v }, 'first')} />
      <Slider
        label="Goes on for"
        value={beatOf(p.geyser!).lasts}
        min={NUM.geyserLasts.min}
        // There is always half a second between two jets.
        max={Math.min(NUM.geyserLasts.max, Number((every - 0.5).toFixed(1)))}
        step={0.1}
        show={seconds}
        onChange={(v) => set({ lasts: v }, 'lasts')}
      />
      <Slider label="Width" value={p.shape.w} min={0.6} max={4} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">It lifts anything lighter than about {Math.round(holdsDown(p, gravity))} metres of line. It puts out fires, melts ice and scares foxes off.</p>
    </>
  );
}

import { NUM } from '../../editor/limits';
import { patch, resize } from '../../editor/ops';
import { LIFTS, roomIn } from '../../game/bubbles';
import type { PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What can be set about a bubble wand. */
export function WandFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { every, first = every, size } = p.wand!;
  const set = (next: { every?: number; first?: number; size?: number }, tag: string) =>
    onChange((q) => {
      const was = q.wand!;
      // As long as nobody says otherwise, the first is a beat like any other. It is left out then, as in what comes out of a link.
      const { first: at = next.every ?? was.every, ...rest } = { ...was, ...next };
      return { ...q, wand: { ...rest, ...(at === rest.every ? {} : { first: at }) } };
    }, tag);
  const room = roomIn(size);
  return (
    <>
      <Slider label="Bubble size" value={size} min={NUM.wandSize.min} max={NUM.wandSize.max} step={0.05} show={m} onChange={(v) => set({ size: v }, 'size')} />
      <Slider label="Blows every" value={every} min={NUM.wandEvery.min} max={NUM.wandEvery.max} step={0.1} show={seconds} onChange={(v) => set({ every: v }, 'every')} />
      <Slider label="First after" value={first} min={NUM.wandEvery.min} max={NUM.wandEvery.max} step={0.1} show={seconds} onChange={(v) => set({ first: v }, 'first')} />
      <Slider label="Width" value={p.shape.w} min={0.4} max={3} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.4} max={2} step={0.1} show={m} onChange={(h) => onChange((q) => resize(q, { h }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">
        {room >= 0.45 ? 'There is room for a hen, a chick or an egg inside.' : room >= 0.35 ? 'There is room for a chick or an egg inside, but not for a hen.' : 'There is only room for very small things inside.'} A bubble
        carries no more than {Math.round(LIFTS)} metres of line would weigh. It bursts on anything drawn except bouncy ink.
      </p>
    </>
  );
}

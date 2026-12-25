import { patch, resize } from '../../editor/ops';
import { NUM } from '../../editor/limits';
import { powerOf } from '../../game/rockets';
import { BOARD_H, type PieceDef } from '../../game/types';
import { seconds } from './GoalPanel';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** What there is on this board (m/s^2). */
  gravity: number;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What a hen of the usual size weighs (kg). */
const HEN = Math.PI * 0.45 ** 2;

/** What can be changed about a rocket, apart from its weight. */
export function RocketFields({ p, gravity, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { w, h } = p.shape;
  const { climb, lifts } = powerOf(p, gravity);
  const hens = lifts / HEN;
  return (
    <>
      <Slider
        label="Strength"
        value={p.rocket!.push}
        min={NUM.rocketPush.min}
        max={NUM.rocketPush.max}
        step={1}
        show={(v) => (v > gravity ? `${v}` : `${v}, stays down`)}
        onChange={(push) => onChange((q) => patch(q, { rocket: { ...q.rocket!, push } }), 'push')}
      />
      <Slider label="Burns for" value={p.rocket!.lasts} min={NUM.rocketLasts.min} max={5} step={0.1} show={seconds} onChange={(lasts) => onChange((q) => patch(q, { rocket: { ...q.rocket!, lasts } }), 'lasts')} />
      <p className="field-note">
        {climb
          ? `By itself it flies ${climb > BOARD_H ? 'off the top of the board' : `about ${Math.round(climb)} m high`}, and it can just about lift ${hens < 0.75 ? 'something lighter than a hen' : `${Math.round(hens)} ${Math.round(hens) === 1 ? 'hen' : 'hens'}`}.`
          : 'Too weak to lift itself, but it can push things along.'}{' '}
        Any fire lights its fuse. The flame at its tail is hot.
      </p>
      <Slider label="Width" value={w} min={0.3} max={1.2} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={h} min={0.6} max={3} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

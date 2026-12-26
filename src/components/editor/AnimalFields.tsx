import { NUM } from '../../editor/limits';
import { RIM, patch, resize } from '../../editor/ops';
import { LID, tossHeight } from '../../game/mole';
import { SHY } from '../../game/herd';
import { HAND, carries, describeNap, loudness } from '../../game/hush';
import { TWIG } from '../../game/legs';
import { BOARD_H, BOARD_W, type PieceDef, type Vec } from '../../game/types';
import { seconds } from './GoalPanel';
import { Choice, Slider, Turned, m } from './fields';

/** What can be set about the goat, the crow, the mole, the pig, the dog and the sheep. */

interface Props {
  p: PieceDef;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const Size = ({ p, onChange, min, max }: Props & { min: number; max: number }) => (
  <Slider label="Size" value={'w' in p.shape ? p.shape.w : 1} min={min} max={max} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
);

const Faces = ({ p, onChange }: Props) => (
  <Choice
    label="Faces"
    options={[
      { value: 'left', label: 'Left' },
      { value: 'right', label: 'Right' },
    ]}
    value={p.faces ?? 'right'}
    onChange={(faces) => onChange((q) => ({ ...q, faces }), 'faces')}
  />
);

/** How far a hen gets on level ground, which says more than how fast she leaves. */
const reach = (v: number, gravity: number) => `${v} m/s, a hen flies ${((v * v) / gravity).toFixed(1)} m`;

export function GoatFields({ p, gravity, onChange }: Props & { gravity: number }) {
  return (
    <>
      <Slider label="Strength" value={p.butts ?? 8} min={NUM.butts.min} max={NUM.butts.max} step={0.5} show={(v) => reach(v, gravity)} onChange={(butts) => onChange((q) => ({ ...q, butts }), 'butts')} />
      <Faces p={p} onChange={onChange} />
      <Size p={p} onChange={onChange} min={NUM.goatW.min} max={NUM.goatW.max} />
    </>
  );
}

export function CrowFields({ p, onChange }: Props) {
  const [x, y] = p.drops ?? [p.x, p.y];
  const to = (drops: Vec, tag: string) => onChange((q) => ({ ...q, drops }), tag);
  return (
    <>
      <p className="field-note">He fetches small things that lie still and that he can see, shiny ones first, and lets go of them at the ring.</p>
      <Slider label="Ring across" value={x} min={RIM} max={BOARD_W - RIM} step={0.1} show={m} onChange={(v) => to([v, y], 'drops-x')} />
      <Slider label="Ring up" value={y} min={RIM} max={BOARD_H - RIM} step={0.1} show={m} onChange={(v) => to([x, v], 'drops-y')} />
      <Size p={p} onChange={onChange} min={NUM.crowW.min} max={NUM.crowW.max} />
    </>
  );
}

export function MoleFields({ p, gravity, onChange }: Props & { gravity: number }) {
  if (p.shape.kind !== 'box') return null;
  const { every, first = every, kick } = p.mole!;
  // The first time is left out where it is a beat like any other, as in what comes out of a link.
  const set = (next: { every?: number; first?: number; kick?: number }, tag: string) =>
    onChange((q) => {
      const was = q.mole!;
      const now = { every: was.every, first: was.first ?? was.every, kick: was.kick, ...next };
      if (next.every && (was.first ?? was.every) === was.every) now.first = next.every;
      return { ...q, mole: { every: now.every, ...(now.first === now.every ? {} : { first: now.first }), kick: now.kick } };
    }, tag);
  return (
    <>
      <Slider label="Pops up every" value={every} min={NUM.moleEvery.min} max={NUM.moleEvery.max} step={0.1} show={seconds} onChange={(v) => set({ every: v }, 'every')} />
      <Slider label="First after" value={first} min={NUM.moleEvery.min} max={NUM.moleEvery.max} step={0.1} show={seconds} onChange={(v) => set({ first: v }, 'first')} />
      <Slider
        label="Strength"
        value={kick}
        min={NUM.moleKick.min}
        max={NUM.moleKick.max}
        step={0.5}
        show={(v) => `${v} m/s, a hen flies ${tossHeight(v, -gravity).toFixed(1)} m up`}
        onChange={(v) => set({ kick: v }, 'kick')}
      />
      <Slider label="Width" value={p.shape.w} min={1} max={3} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">He throws whatever lies on his hole. More than {LID} metres of line on top keep him in.</p>
    </>
  );
}

export function PigFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">He goes for the nearest corn that he can walk to and eats it. Anything in his way that is heavier than {TWIG} metres of line stops him.</p>
      <Slider label="Speed" value={p.trots ?? 1.2} min={NUM.trots.min} max={NUM.trots.max} step={0.1} show={(v) => `${v.toFixed(1)} m/s`} onChange={(trots) => onChange((q) => ({ ...q, trots }), 'trots')} />
      <Faces p={p} onChange={onChange} />
      <Size p={p} onChange={onChange} min={NUM.pigW.min} max={NUM.pigW.max} />
    </>
  );
}

export function DogFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">Every line and every dot calls him to where it ends. He walks, and never jumps. Anything in his way that is heavier than {TWIG} metres of line stops him.</p>
      <Slider label="Speed" value={p.herds ?? 2.5} min={NUM.herds.min} max={NUM.herds.max} step={0.1} show={(v) => `${v.toFixed(1)} m/s`} onChange={(herds) => onChange((q) => ({ ...q, herds }), 'herds')} />
      <Faces p={p} onChange={onChange} />
      <Size p={p} onChange={onChange} min={NUM.dogW.min} max={NUM.dogW.max} />
    </>
  );
}

export function SleeperFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">A knock makes a ring, and if that reaches him, he wakes up. He hears a hen fall 2 metres from {carries(loudness(4, 2), p.naps ?? 4).toFixed(1)} metres away. Drops of less than {HAND} metres make no noise, and neither do hay, snow, honey, rope, elastic, balloons and popcorn.</p>
      <Slider label="Sleep" value={p.naps ?? 4} min={NUM.naps.min} max={NUM.naps.max} step={0.5} show={describeNap} onChange={(naps) => onChange((q) => ({ ...q, naps }), 'naps')} />
      <Faces p={p} onChange={onChange} />
      <Size p={p} onChange={onChange} min={NUM.dogW.min} max={NUM.dogW.max} />
    </>
  );
}

export function SheepFields({ p, onChange }: Props) {
  return (
    <>
      <p className="field-note">It keeps {SHY.toFixed(1)} metres away from any dog or fox on its level, and takes other sheep along. It waits a moment at an edge before it steps off. It floats.</p>
      <Slider label="Speed" value={p.shies ?? 2} min={NUM.shies.min} max={NUM.shies.max} step={0.1} show={(v) => `${v.toFixed(1)} m/s`} onChange={(shies) => onChange((q) => ({ ...q, shies }), 'shies')} />
      <Faces p={p} onChange={onChange} />
      <Size p={p} onChange={onChange} min={NUM.sheepW.min} max={NUM.sheepW.max} />
    </>
  );
}

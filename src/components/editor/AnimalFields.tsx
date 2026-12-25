import { NUM } from '../../editor/limits';
import { RIM, resize } from '../../editor/ops';
import { BOARD_H, BOARD_W, type PieceDef, type Vec } from '../../game/types';
import { Choice, Slider, m } from './fields';

/** What can be set about the goat and the crow. */

interface Props {
  p: PieceDef;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

const Size = ({ p, onChange, min, max }: Props & { min: number; max: number }) => (
  <Slider label="Size" value={'w' in p.shape ? p.shape.w : 1} min={min} max={max} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
);

/** How far a hen gets on level ground, which says more than how fast she leaves. */
const reach = (v: number, gravity: number) => `${v} m/s, a hen flies ${((v * v) / gravity).toFixed(1)} m`;

export function GoatFields({ p, gravity, onChange }: Props & { gravity: number }) {
  return (
    <>
      <Slider label="Strength" value={p.butts ?? 8} min={NUM.butts.min} max={NUM.butts.max} step={0.5} show={(v) => reach(v, gravity)} onChange={(butts) => onChange((q) => ({ ...q, butts }), 'butts')} />
      <Choice
        label="Faces"
        options={[
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ]}
        value={p.faces ?? 'right'}
        onChange={(faces) => onChange((q) => ({ ...q, faces }), 'faces')}
      />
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

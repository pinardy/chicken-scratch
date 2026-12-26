import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { HUB_W, patch, resize, setPiece, windUp } from '../../editor/ops';
import type { LevelDef, PieceDef } from '../../game/types';
import { NeedsPower } from './CircuitFields';
import { Choice, Slider, m } from './fields';
import { SignPicture } from './GateFields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

const NONE = '';
const USUAL = 60;

/** What can be changed about a hub. What it winds up can be set here, and on the gate as well. */
export function HubFields({ level, p, onChange }: Props) {
  const { turn, opens } = p.hub!;
  const way = turn < 0 ? -1 : 1;
  const gates = level.pieces.filter((q) => q.gate);
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  const spin = (v: number, tag: string) => set((q) => patch({ ...q, hub: { ...q.hub!, turn: v } }, v ? {} : { wired: undefined }), tag);
  return (
    <>
      <Choice
        label="It turns"
        options={[
          { value: true, label: 'By itself' },
          { value: false, label: 'Freely' },
        ]}
        value={turn !== 0}
        onChange={(on) => {
          if (on !== (turn !== 0)) spin(on ? USUAL : 0, 'driven');
        }}
      />
      <p className="field-note">
        {turn
          ? 'Players draw a wheel round it or a bar over it. A bigger wheel has a faster rim, but a weaker one.'
          : 'Players draw a wheel round it or a bar over it, and something has to turn that: another wheel, wind or a bird.'}
      </p>
      {turn !== 0 && (
        <>
          <Choice
            label="Which way"
            options={[
              { value: -1, label: 'Clockwise' },
              { value: 1, label: 'The other way' },
            ]}
            value={way}
            onChange={(w) => spin(w * Math.abs(turn), 'way')}
          />
          <Slider label="Speed" value={Math.abs(turn)} min={15} max={360} step={5} show={(v) => `${Number((360 / v).toFixed(1))} s a turn`} onChange={(v) => spin(way * v, 'turn')} />
        </>
      )}
      {gates.length === 0 ? (
        <p className="field-note">With a gate on the board, it can wind that open.</p>
      ) : (
        <>
          <Choice
            label="Winds up"
            options={[
              ...gates.map((g) => ({
                value: g.id,
                label: (
                  <>
                    <SignPicture level={level} of={g.id} /> {cap(nameOf(level, g))}
                  </>
                ),
              })),
              { value: NONE, label: 'Nothing' },
            ]}
            value={opens ?? NONE}
            onChange={(id) => set((q) => windUp(q, id || undefined), 'opens')}
          />
          {opens && <p className="field-note">The gate opens for as long as the hub goes round one way. It sinks back when that stops, and faster when it turns back.</p>}
        </>
      )}
      {turn !== 0 && <NeedsPower p={p} set={(change, tag) => set((q) => patch(q, change), tag)} />}
      <Slider label="Size" value={p.shape.kind === 'box' ? p.shape.w : HUB_W.min} min={HUB_W.min} max={HUB_W.max} step={0.05} show={m} onChange={(w) => set((q) => resize(q, { w }), 'w')} />
    </>
  );
}

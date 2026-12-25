import { useLayoutEffect, useRef } from 'react';
import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { pairNumber, shareRope } from '../../editor/liftLinks';
import { resize, setPiece, setTop } from '../../editor/ops';
import { lowestTop, topOf } from '../../game/lifts';
import { paintPairMark } from '../../game/render/lift';
import { MAX_DPR } from '../../game/render/theme';
import { BOARD_H, type LevelDef, type PieceDef } from '../../game/types';
import { Choice, Slider, m } from './fields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

const NONE = '';

/** The mark that both ends of a rope carry on the board. */
function MarkPicture({ pair }: { pair: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const px = Math.round(20 * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    const canvas = ref.current!;
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d')!;
    // One unit across, y up, like the board.
    ctx.setTransform(px, 0, 0, -px, px / 2, px / 2);
    paintPairMark(ctx, pair, 0.45);
  }, [pair]);
  return <canvas ref={ref} className="sign" aria-hidden />;
}

export function LiftFields({ level, p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const others = level.pieces.filter((q) => q.lift && q.id !== p.id);
  const marked = [p, ...others].filter((q) => q.lift!.to).length > 2;
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  return (
    <>
      {others.length === 0 ? (
        <p className="field-note">It stays where it hangs. Add another lift, and the two share a rope: the heavier side sinks, and the other goes up.</p>
      ) : (
        <Choice
          label="On one rope with"
          options={[
            ...others.map((q) => {
              const pair = marked ? pairNumber(level, q.id) : null;
              return {
                value: q.id,
                label: (
                  <>
                    {pair !== null && <MarkPicture pair={pair} />} {cap(nameOf(level, q))}
                  </>
                ),
              };
            }),
            { value: NONE, label: 'Nobody' },
          ]}
          value={p.lift!.to ?? NONE}
          onChange={(id) => onChange(shareRope(level, p.id, id || undefined), `${p.id} rope`)}
        />
      )}
      <Slider label="Wheel at" value={topOf(p)} min={Math.min(topOf(p), Math.ceil(lowestTop(p) * 10) / 10)} max={BOARD_H - 0.5} step={0.1} show={m} onChange={(top) => set((q) => setTop(q, top), 'top')} />
      <Slider label="Width" value={p.shape.w} min={0.6} max={5} step={0.05} show={m} onChange={(w) => set((q) => resize(q, { w }), 'w')} />
    </>
  );
}

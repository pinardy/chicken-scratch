import { useLayoutEffect, useRef } from 'react';
import { goesBothWays, leadTo, setBothWays } from '../../editor/burrowLinks';
import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { patch, resize, setPiece } from '../../editor/ops';
import { burrowSigns } from '../../game/burrows';
import { paintBurrowSign } from '../../game/render/burrow';
import { MAX_DPR } from '../../game/render/theme';
import type { LevelDef, PieceDef } from '../../game/types';
import { Check, Choice, Slider, Turned, m } from './fields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

const NONE = '';

/** The sign on the post beside a burrow, as on the board. */
function SignPicture({ n }: { n: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const px = Math.round(20 * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    const canvas = ref.current!;
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d')!;
    // One unit across, y up, like the board.
    ctx.setTransform(px, 0, 0, -px, px / 2, px / 2);
    paintBurrowSign(ctx, n, [0, 0], 0.47);
  }, [n]);
  return <canvas ref={ref} className="sign" aria-hidden />;
}

export function BurrowFields({ level, p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const others = level.pieces.filter((q) => q.burrow && q.id !== p.id);
  const signs = burrowSigns(level.pieces);
  const { to } = p.burrow!;
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  return (
    <>
      {others.length === 0 ? (
        <p className="field-note">It needs another burrow to lead to. Add one, and they are joined up at once.</p>
      ) : (
        <Choice
          label="Leads to"
          options={[
            ...others.map((q) => {
              const n = signs.get(q.id)?.outOf;
              return {
                value: q.id,
                label: (
                  <>
                    {n != null && <SignPicture n={n} />} {cap(nameOf(level, q))}
                  </>
                ),
              };
            }),
            { value: NONE, label: 'Nowhere' },
          ]}
          value={to ?? NONE}
          onChange={(id) => onChange(leadTo(level, p.id, id || undefined), `${p.id} to`)}
        />
      )}
      {to && <Check label="Works both ways" on={goesBothWays(level, p.id)} onChange={(on) => onChange(setBothWays(level, p.id, on), `${p.id} both`)} />}
      <Slider label="Width" value={p.shape.w} min={0.8} max={5} step={0.1} show={m} onChange={(w) => set((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

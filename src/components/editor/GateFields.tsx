import { useLayoutEffect, useRef } from 'react';
import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { patch, resize, setPiece, windUp, wire, worked } from '../../editor/ops';
import { DEFAULT_LOAD } from '../../game/gates';
import { sign } from '../../game/render/gates';
import { MAX_DPR } from '../../game/render/theme';
import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from '../../game/types';
import { NeedsPower } from './CircuitFields';
import { Check, Choice, Slider, Turned, m } from './fields';

interface Props {
  level: LevelDef;
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
}

const NONE = '';

/** The sign a gate or belt and its buttons carry, as on the board. */
export function SignPicture({ level, of }: { level: LevelDef; of: string }) {
  // Every gate has a sign, but a belt only with a button.
  const n = worked(level).filter((q) => q.gate || q.id === of || level.pieces.some((b) => b.button?.opens === q.id)).findIndex((q) => q.id === of);
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const px = Math.round(20 * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    const canvas = ref.current!;
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d')!;
    // One unit across, y up, like the board.
    ctx.setTransform(px, 0, 0, -px, px / 2, px / 2);
    sign(ctx, n, [0, 0], 0.47, false);
  }, [n]);
  return <canvas ref={ref} className="sign" aria-hidden />;
}

/** What a button opens can be set from either end: here, and in the list of buttons on the gate. */
export function ButtonFields({ level, p, onChange }: Props) {
  const gates = worked(level);
  const { opens, load = DEFAULT_LOAD, stays = false } = p.button!;
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  return (
    <>
      {gates.length === 0 ? (
        <p className="field-note">It needs a gate to open, a belt to turn round or a silo to let run. Add one, and they are joined up at once.</p>
      ) : (
        <Choice
          label={gates.every((g) => g.gate) ? 'Opens' : 'Works'}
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
          onChange={(id) => set((q) => wire(q, id || undefined), 'opens')}
        />
      )}
      <Slider
        label="Takes"
        value={load}
        min={0.5}
        max={12}
        step={0.5}
        // A hen of the usual size weighs as much as 4 m of line.
        show={(v) => `${m(v)} of line${v === 4 ? ', a hen' : ''}`}
        onChange={(v) => set((q) => ({ ...q, button: { ...q.button, load: v } }), 'load')}
      />
      <Check
        label="Stays down"
        on={stays}
        onChange={(on) =>
          set((q) => {
            const { stays: _, ...rest } = q.button!;
            return { ...q, button: on ? { ...rest, stays: true } : rest };
          }, 'stays')
        }
      />
      <Slider label="Width" value={p.shape.kind === 'box' ? p.shape.w : 1} min={0.6} max={5} step={0.1} show={m} onChange={(w) => set((q) => resize(q, { w }), 'w')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

const WAYS: Array<{ value: string; label: string; way: Vec }> = [
  { value: 'up', label: 'Up', way: [0, 1] },
  { value: 'down', label: 'Down', way: [0, -1] },
  { value: 'left', label: 'Left', way: [-1, 0] },
  { value: 'right', label: 'Right', way: [1, 0] },
];

/** The buttons that work this piece, to be switched on and off. Null if the level has none. */
export function WorkedBy({ level, p, label, onChange }: Props & { label: string }) {
  const buttons = level.pieces.filter((q) => q.button);
  if (buttons.length === 0) return null;
  return (
    <Choice
      label={label}
      options={buttons.map((b) => ({
        value: b.id,
        label: (
          <>
            {b.button!.opens && <SignPicture level={level} of={b.button!.opens} />} {cap(nameOf(level, b))}
          </>
        ),
      }))}
      value={buttons.filter((b) => b.button!.opens === p.id).map((b) => b.id)}
      onChange={(id) => onChange(setPiece(level, id, (b) => wire(b, b.button!.opens === p.id ? undefined : p.id)), `${p.id} by`)}
    />
  );
}

/** The same for the hubs that wind up a gate. */
function WoundBy({ level, p, onChange }: Props) {
  const hubs = level.pieces.filter((q) => q.hub);
  if (hubs.length === 0) return null;
  return (
    <Choice
      label="Wound up by"
      options={hubs.map((h) => ({
        value: h.id,
        label: (
          <>
            {h.hub!.opens && <SignPicture level={level} of={h.hub!.opens} />} {cap(nameOf(level, h))}
          </>
        ),
      }))}
      value={hubs.filter((h) => h.hub!.opens === p.id).map((h) => h.id)}
      onChange={(id) => onChange(setPiece(level, id, (h) => windUp(h, h.hub!.opens === p.id ? undefined : p.id)), `${p.id} wound by`)}
    />
  );
}

export function GateFields({ level, p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { w, h } = p.shape;
  const buttons = level.pieces.filter((q) => q.button);
  const set = (change: (q: PieceDef) => PieceDef, tag: string) => onChange(setPiece(level, p.id, change), `${p.id} ${tag}`);
  const { to } = p.gate!;
  const [dx, dy] = [to[0] - p.x, to[1] - p.y];
  const far = Math.hypot(dx, dy);
  const now = far > 0 && WAYS.find(({ way }) => Math.abs(way[0] * far - dx) + Math.abs(way[1] * far - dy) < 0.01);
  const slide = ([x, y]: Vec, by: number, tag: string) =>
    set((q) => ({ ...q, gate: { to: [Math.min(BOARD_W, Math.max(0, q.x + x * by)), Math.min(BOARD_H, Math.max(0, q.y + y * by))] } }), tag);
  // Sliding by its own length, and a little, is just enough to clear the way.
  const across = (way: Vec) => {
    const a = ((p.angle ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
    return (way[0] ? w * c + h * s : w * s + h * c) + 0.1;
  };
  return (
    <>
      {buttons.length === 0 ? (
        !p.wired && !level.pieces.some((q) => q.hub) && <p className="field-note">It needs a button, a turning hub or power to open it. Add a button, and they are joined up at once.</p>
      ) : (
        <WorkedBy level={level} p={p} label="Opened by" onChange={onChange} />
      )}
      <WoundBy level={level} p={p} onChange={onChange} />
      <NeedsPower p={p} set={(change, tag) => set((q) => patch(q, change), tag)} />
      <Choice label="Slides" options={WAYS} value={now ? now.value : NONE} onChange={(v) => {
        const { way } = WAYS.find((x) => x.value === v)!;
        slide(way, across(way), 'way');
      }} />
      <Slider label="This far" value={far} min={0.2} max={12} step={0.1} show={m} onChange={(v) => slide(far > 0 ? [dx / far, dy / far] : [0, 1], v, 'far')} />
      <Slider label="Width" value={w} min={0.2} max={8} step={0.1} show={m} onChange={(v) => set((q) => resize(q, { w: v }), 'w')} />
      <Slider label="Height" value={h} min={0.2} max={8} step={0.1} show={m} onChange={(v) => set((q) => resize(q, { h: v }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => set((q) => patch(q, { angle }), 'angle')} />
    </>
  );
}

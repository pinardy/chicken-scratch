import { patch, resize } from '../../editor/ops';
import { DYES, dyeName, markName } from '../../game/paint';
import { lookOf, markPath } from '../../game/render/paint';
import type { PieceDef } from '../../game/types';
import { Choice, Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** The mark of a colour, as it is on the board. */
function signPath(colour: number): string {
  let d = '';
  markPath(
    {
      moveTo: (x, y) => (d += `M${x.toFixed(2)} ${y.toFixed(2)}`),
      lineTo: (x, y) => (d += `L${x.toFixed(2)} ${y.toFixed(2)}`),
      // Only ever all the way round, from the right.
      arc: (x, y, r) => (d += `A${r} ${r} 0 1 1 ${(x - r).toFixed(2)} ${y}A${r} ${r} 0 1 1 ${(x + r).toFixed(2)} ${y}Z`),
      closePath: () => (d += 'Z'),
    },
    colour,
    7.2,
  );
  return d;
}

function DyeSign({ colour }: { colour: number }) {
  const { fill, edge, mark } = lookOf(colour);
  return (
    <svg className="dye-sign" viewBox="-12 -12 24 24" width={24} height={24} aria-hidden>
      <circle r="11" fill={fill} stroke={edge} strokeWidth="1.6" />
      {/* Up is down in here. */}
      <path d={signPath(colour)} fill={mark} fillRule="evenodd" transform="scale(1 -1)" />
    </svg>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const COLOURS = DYES.map((name, i) => ({
  value: i + 1,
  label: (
    <span className="dye-choice">
      <DyeSign colour={i + 1} />
      {cap(name)}
    </span>
  ),
}));

/** What can be set about a paint pot. */
export function DyerFields({ p, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  return (
    <>
      <Choice label="Colour" options={COLOURS} value={p.dye!} onChange={(dye) => onChange((q) => patch(q, { dye }), 'dye')} />
      <Slider label="Width" value={p.shape.w} min={0.6} max={5} step={0.05} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
      <Slider label="Height" value={p.shape.h} min={0.4} max={1.5} step={0.05} show={m} onChange={(h) => onChange((q) => resize(q, { h }), 'h')} />
      <Turned angle={p.angle} onChange={(angle) => onChange((q) => patch(q, { angle }), 'angle')} />
      <p className="field-note">Paint falls straight down and colours the first loose thing in its way. Yellow and blue make green, otherwise the last colour counts. Water washes it off.</p>
    </>
  );
}

/** Which colour a basket is for. */
export function TakesField({ p, onChange }: Props) {
  return (
    <>
      <Choice label="Takes" options={[{ value: 0, label: 'Anything' }, ...COLOURS]} value={p.takes ?? 0} onChange={(takes) => onChange((q) => patch(q, { takes: takes || undefined }), 'takes')} />
      {p.takes && (
        <p className="field-note">
          Its lid only opens for what is {dyeName(p.takes)}, with a {markName(p.takes)} on it. {p.takes === 4 ? 'That takes a green pot, or a yellow and a blue one.' : `That takes a ${dyeName(p.takes)} pot.`}
        </p>
      )}
    </>
  );
}

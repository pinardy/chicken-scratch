import { nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { MOST, NUM } from '../../editor/limits';
import { unlevered } from '../../editor/ops';
import { canLever, canStop } from '../../game/levers';
import type { LevelDef, PieceDef } from '../../game/types';
import { Check, Choice, Slider } from './fields';

interface Props {
  p: PieceDef;
  level: LevelDef;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** What a lever moves: any number of things. */
export function LeverFields({ p, level, onChange }: Props) {
  const { to, off = [] } = p.lever!;
  const able = level.pieces.filter(canLever);
  const names = (list: PieceDef[]) => list.map((q) => ({ value: q.id, label: cap(nameOf(level, q)) }));
  const turn = (id: string) => onChange((q) => (to.includes(id) ? unlevered(q, id) : to.length < MOST.leverEnds ? { ...q, lever: { ...q.lever!, to: [...to, id] } } : q), 'lever');
  const stops = able.filter((q) => to.includes(q.id) && canStop(q));
  const stop = (id: string) =>
    onChange((q) => {
      const { off = [], ...rest } = q.lever!;
      const next = off.includes(id) ? off.filter((k) => k !== id) : [...off, id];
      return { ...q, lever: next.length ? { ...rest, off: next } : rest };
    }, 'off');
  return (
    <>
      {able.length > 0 && <Choice label="Moves" options={names(able)} value={to} onChange={turn} />}
      {stops.length > 0 && <Choice label="Off until it is flipped" options={names(stops)} value={off} onChange={stop} />}
      <p className="field-note">{able.length ? 'The player flips it with a tap. Gates go to their other end and back, belts turn round, lifts are held or let go, and the rest stops or starts.' : 'There is nothing on the board yet for it to move. It works gates, belts, fans, magnets, windmills, motors, silos and pairs of lifts.'}</p>
    </>
  );
}

/** How often the player may flip a lever, all of them together. Only where there is one. */
export function FlipFields({ level, onChange }: { level: LevelDef; onChange: (level: LevelDef, tag?: string) => void }) {
  const { flips, ...rest } = level;
  if (flips === undefined && !level.pieces.some((p) => p.lever)) return null;
  return (
    <>
      <Check label="Limited flips of a lever" on={flips !== undefined} onChange={(on) => onChange(on ? { ...rest, flips: 3 } : rest)} />
      {flips !== undefined && <Slider label="Flips" value={flips} min={NUM.flips.min} max={NUM.flips.max} step={1} show={String} onChange={(v) => onChange({ ...level, flips: v }, 'flips')} />}
    </>
  );
}

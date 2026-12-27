import { useState } from 'react';
import { GOALS, LOSES, defaultGoal, defaultLost, kindOfGoal, leastHold, makeGoal, missingFor, objectOf, objects, subjectOf, subjects, verbOf, type GoalKind, type Option } from '../../editor/goals';
import { MOST, NUM, TEXT } from '../../editor/limits';
import { addGoal, changeGoal, removeGoal, setLine } from '../../editor/ops';
import type { Cond, LevelDef } from '../../game/types';
import { Slider, TextField } from './fields';
import { PlusIcon, TrashIcon } from './icons';

interface Props {
  level: LevelDef;
  onChange: (level: LevelDef, tag?: string) => void;
}

export const seconds = (n: number) => `${Number(n.toFixed(1))} ${n === 1 ? 'second' : 'seconds'}`;

/** How the level is won and lost, one plain sentence at a time. */
export function GoalPanel({ level, onChange }: Props) {
  const birds = level.pieces.some((p) => p.shape.kind === 'fox');
  const fire = level.pieces.some((p) => p.fire || p.firefly);
  return (
    <div className="panel-body">
      <h2 className="panel-title">To win</h2>
      {level.win.length === 0 && <p className="field-note field-warn">There is no way to win yet. Pick a goal.</p>}
      <Rules level={level} list="win" onChange={onChange} />
      {level.win.length > 0 && (
        <Slider
          label={level.win.length > 1 ? 'All at once, for' : 'For'}
          value={level.hold}
          min={leastHold(level)}
          max={15}
          step={0.5}
          show={(v) => (v === 0 ? 'an instant' : seconds(v))}
          onChange={(hold) => onChange({ ...level, hold }, 'hold')}
        />
      )}
      <TextField label="What the player is told" value={level.goal} max={TEXT.goal} lines={2} placeholder={defaultGoal(level)} onChange={(goal) => onChange({ ...level, goal }, 'goal')} />

      <h2 className="panel-title">Lose if</h2>
      <Rules level={level} list="lose" onChange={onChange} />
      {birds && <p className="field-note">The fox always ends it if he gets hold of a hen or a chick.</p>}
      {fire && <p className="field-note">Fire always ends it if a hen, a chick or an egg touches it.</p>}
      {Boolean(level.lose?.length) && (
        <TextField label="What the player is told" value={level.lost ?? ''} max={TEXT.lost} placeholder={defaultLost(level)} onChange={(lost) => onChange({ ...level, lost }, 'lost')} />
      )}
    </div>
  );
}

function Rules({ level, list, onChange }: Props & { list: 'win' | 'lose' }) {
  const [adding, setAdding] = useState(false);
  const rules = level[list] ?? [];
  const losing = list === 'lose';
  const room = rules.length < MOST[losing ? 'loses' : 'goals'];
  return (
    <>
      <ul className="rules">
        {rules.map((c, i) => (
          <Rule
            // Rules have no identity beyond their place in the list.
            key={i}
            level={level}
            cond={c}
            losing={losing}
            onChange={(next) => onChange(changeGoal(level, list, i, next))}
            onLine={(y) => onChange(setLine(level, list, i, y), `${list} ${i} y`)}
            onRemove={() => onChange(removeGoal(level, list, i))}
          />
        ))}
      </ul>
      {adding ? (
        <div className="goal-picker" role="group" aria-label={losing ? 'Add a way to lose' : 'Add a goal'}>
          {(losing ? LOSES : GOALS).map(({ kind, label }) => {
            // To win all of the dominoes have to fall, and to lose just the one.
            const c = makeGoal(level, kind, losing && kind === 'topple' ? subjects(level, kind).at(-1)?.id : undefined);
            return (
              <button
                key={kind}
                type="button"
                className="choice"
                disabled={!c}
                onClick={() => {
                  onChange(addGoal(level, list, c!));
                  setAdding(false);
                }}
              >
                {label}
                {!c && <small>{missingFor(kind)}</small>}
              </button>
            );
          })}
          <button type="button" className="choice choice-quiet" onClick={() => setAdding(false)}>
            Never mind
          </button>
        </div>
      ) : (
        room && (
          <button type="button" className="btn btn-add" onClick={() => setAdding(true)}>
            <PlusIcon />
            {losing ? 'Add a way to lose' : rules.length ? 'Add another goal' : 'Add a goal'}
          </button>
        )
      )}
    </>
  );
}

interface RuleProps {
  level: LevelDef;
  cond: Cond;
  losing: boolean;
  onChange: (c: Cond) => void;
  onLine: (y: number) => void;
  onRemove: () => void;
}

function Rule({ level, cond, losing, onChange, onLine, onRemove }: RuleProps) {
  const kind: GoalKind = kindOfGoal(cond, level);
  const a = subjectOf(cond);
  const b = objectOf(cond);
  const swap = (na: string, nb?: string) => {
    const next = makeGoal(level, kind, na, nb, 'y' in cond ? cond.y : 'grains' in cond ? cond.grains : undefined);
    if (next) onChange(next);
  };
  return (
    <li className="rule">
      <div className="rule-words">
        {kind === 'other' ? (
          <span>A rule this editor can’t change</span>
        ) : (
          <>
            <Pick label="Who or what" options={subjects(level, kind)} value={a} onChange={(id) => swap(id, b)} />
            <span>{verbOf(kind, losing)}</span>
            {b !== undefined && <Pick label="What or where" options={objects(level, kind, a)} value={b} onChange={(id) => swap(a, id)} />}
          </>
        )}
      </div>
      <button type="button" className="btn btn-icon" onClick={onRemove} aria-label="Remove this rule" title="Remove">
        <TrashIcon />
      </button>
      {'y' in cond && <Slider label="Line at" value={cond.y} min={0.5} max={13.5} step={0.1} show={(v) => `${v.toFixed(1)} m`} onChange={onLine} />}
      {cond.type === 'filled' && <Slider label="With" value={cond.grains} min={NUM.grains.min} max={NUM.grains.max} step={1} show={(v) => `${v} ${v === 1 ? 'grain' : 'grains'}`} onChange={(grains) => onChange({ ...cond, grains })} />}
    </li>
  );
}

/** A choice of one is no choice, so then it is just a word. */
function Pick({ label, options, value, onChange }: { label: string; options: Option[]; value: string; onChange: (id: string) => void }) {
  const now = options.find((o) => o.id === value);
  if (options.length < 2 && now) return <strong>{now.label}</strong>;
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {/* A level from someone else may pair things this list would not suggest. */}
      {!now && <option value={value}>something else</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

import { useState } from 'react';
import { MOST } from '../../editor/limits';
import { BELL_W, resize } from '../../editor/ops';
import { setTune, winsByTune, withTuneGoal } from '../../editor/tune';
import { SIGNS, signOf } from '../../game/bells';
import { nameOfTune } from '../../game/melodies';
import { sfx } from '../../game/sound';
import type { LevelDef, PieceDef } from '../../game/types';
import { NoteSign, useMelody } from '../Tune';
import { Slider, m } from './fields';

/** What can be set about a bell. */
export function BellFields({ p, onChange }: { p: PieceDef; onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void }) {
  return (
    <>
      <p className="field-note">Whatever knocks against it rings it. Lying on it or leaning against it does nothing. For a tune to be played, see “Level”.</p>
      <div className="field field-choice" role="group" aria-label="Note">
        <span aria-hidden>Note, from low to high</span>
        <div className="choices">
          {SIGNS.map((sign, i) => (
            <button
              key={sign}
              type="button"
              className="choice note-choice"
              aria-pressed={p.bell === i + 1}
              aria-label={`${sign}, note ${i + 1}`}
              onClick={() => {
                sfx.bell(i + 1, 0.6);
                onChange((q) => ({ ...q, bell: i + 1 }), 'bell');
              }}
            >
              <NoteSign note={i + 1} size={30} />
            </button>
          ))}
        </div>
      </div>
      <Slider label="Size" value={p.shape.kind === 'box' ? p.shape.w : 1} min={BELL_W.min} max={BELL_W.max} step={0.1} show={m} onChange={(w) => onChange((q) => resize(q, { w }), 'w')} />
    </>
  );
}

/** The tune to be played on the bells of the level, put together by ringing them. */
export function TuneFields({ level, onChange }: { level: LevelDef; onChange: (level: LevelDef, tag?: string) => void }) {
  /** The note that is picked, to move it or to take it out. New ones come after it. */
  const [at, setAt] = useState<number | null>(null);
  const { lit, play, stop } = useMelody();
  const bells = level.pieces.filter((p) => p.bell).sort((a, b) => a.bell! - b.bell!);
  if (!bells.length) return null;
  // Which of two with the same note is meant makes no difference to the player.
  const keys = bells.filter((p, i) => bells.findIndex((q) => q.bell === p.bell) === i);
  const tune = level.tune ?? [];
  const notes = tune.map((id) => bells.find((p) => p.id === id)!.bell!);
  const picked = at !== null && at < tune.length ? at : null;
  const full = tune.length >= MOST.tune;
  const known = nameOfTune(notes);

  const set = (next: string[], now: number | null) => {
    stop();
    onChange(setTune(level, next));
    setAt(now);
  };
  const add = ({ id, bell }: PieceDef) => {
    sfx.bell(bell!, 0.6);
    if (full) return;
    if (picked === null) set([...tune, id], null);
    else set(tune.toSpliced(picked + 1, 0, id), picked + 1);
  };
  const move = (by: 1 | -1) => {
    const to = picked! + by;
    if (to < 0 || to >= tune.length) return;
    set(tune.with(to, tune[picked!]).with(picked!, tune[to]), to);
  };

  return (
    <>
      <h2 className="panel-title">Tune</h2>
      <p className="field-note">
        {!tune.length
          ? 'Ring the bells here in the order the player is to ring them. Without a tune the order doesn’t matter.'
          : full
            ? `That is as long as a tune can be: ${MOST.tune} notes.`
            : picked !== null
              ? 'A new note comes after the one that is picked.'
              : 'A wrong bell starts the tune over. Pick a note to move it or take it out.'}
      </p>
      <div className="choices" role="group" aria-label="Bells">
        {keys.map((p) => (
          <button key={p.id} type="button" className="choice note-choice" aria-label={`Add the ${signOf(p.bell!)}`} aria-disabled={full} onClick={() => add(p)}>
            <NoteSign note={p.bell!} size={30} />
          </button>
        ))}
      </div>
      {tune.length > 0 && (
        <>
          <ol className="tune-fields" aria-label="The tune">
            {notes.map((note, i) => (
              <li key={i}>
                <button type="button" className="choice note-choice" aria-pressed={i === picked} data-lit={i === lit || undefined} aria-label={`Note ${i + 1}: ${signOf(note)}`} onClick={() => (sfx.bell(note, 0.6), setAt(i === picked ? null : i))}>
                  <NoteSign note={note} size={26} />
                </button>
              </li>
            ))}
          </ol>
          {known && <p className="field-note">That is {known}.</p>}
          <div className="choices">
            {picked !== null && (
              <>
                {/* Not `disabled`, which would drop the keyboard focus. */}
                <button type="button" className="choice" aria-disabled={picked === 0} onClick={() => move(-1)}>
                  Earlier
                </button>
                <button type="button" className="choice" aria-disabled={picked === tune.length - 1} onClick={() => move(1)}>
                  Later
                </button>
                <button type="button" className="choice" onClick={() => set(tune.toSpliced(picked, 1), null)}>
                  Take it out
                </button>
              </>
            )}
            <button type="button" className="choice" onClick={() => play(notes)}>
              Play it
            </button>
            <button type="button" className="choice choice-quiet" onClick={() => set([], null)}>
              Clear the tune
            </button>
          </div>
          {!winsByTune(level) && (
            <>
              <p className="field-note field-warn">The level can be won without playing the tune.</p>
              <button type="button" className="btn btn-add" onClick={() => onChange(withTuneGoal(level))}>
                Make it a goal
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

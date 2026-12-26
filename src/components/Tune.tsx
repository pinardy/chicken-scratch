import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { sayTune, signOf } from '../game/bells';
import { startsOf } from '../game/melodies';
import { colorOf, signOutline } from '../game/render/bell';
import { sfx } from '../game/sound';
import type { Attempt } from '../game/undo';

/** A note as it is painted on its bell. The sign says which it is, and the colour says so again. */
export function NoteSign({ note, size = 26 }: { note: number; size?: number }) {
  const points = signOutline(note).map(([x, y]) => `${(12 + 6.2 * x).toFixed(2)},${(12 - 6.2 * y).toFixed(2)}`).join(' ');
  return (
    <svg className="note-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <circle cx="12" cy="12" r="11" fill={colorOf(note)} stroke="#2b1a12" strokeWidth="1.6" />
      <polygon points={points} fill="#fffaf0" stroke="#2b1a12" strokeWidth="1.8" strokeLinejoin="round" paintOrder="stroke" />
    </svg>
  );
}

/** Plays notes one after the other, for ears and for eyes: `lit` is the number of the one that sounds. */
export function useMelody(): { lit: number | null; play: (notes: readonly number[], after?: number) => void; stop: () => void } {
  const [lit, setLit] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const stop = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setLit(null);
  }, []);
  const play = useCallback(
    (notes: readonly number[], after = 0) => {
      stop();
      const starts = startsOf(notes);
      timers.current = notes.map((note, i) =>
        window.setTimeout(() => {
          sfx.bell(note, 0.55);
          setLit(i);
        }, 1000 * (after + starts[i])),
      );
      timers.current.push(window.setTimeout(() => setLit(null), 1000 * (after + starts.at(-1)!)));
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { lit, play, stop };
}

interface Props {
  game: Attempt;
  /** How much of it has been played, and how many notes were wrong. */
  played: number;
  slips: number;
  /** The level has just been won, so that it can all be heard once more. */
  won: boolean;
}

/** How long the sound of a win is left alone before that (s). */
const BOW = 1.25;

/** The tune to play on the bells, note by note: what has been played, and what comes next. A press plays it. */
export function TuneStrip({ game, played, slips, won }: Props) {
  const notes = game.bells!.tune;
  const { lit, play, stop } = useMelody();
  // What rings on the board is not to be mixed up with that.
  useEffect(() => stop, [game, played, slips, stop]);
  useEffect(() => {
    if (won) play(notes, BOW);
  }, [won, notes, play]);

  const next = notes[played];
  const said = played === notes.length ? 'All of it has been played.' : `${played} of ${notes.length} played. Next: ${signOf(next)}.`;
  const [told, setTold] = useState('');
  const before = useRef({ game, played, slips });
  useEffect(() => {
    const was = before.current;
    before.current = { game, played, slips };
    if (was.game !== game) setTold('');
    else if (slips > was.slips) setTold(`That was the wrong bell. ${said}`);
    else if (played !== was.played) setTold(said);
  }, [game, played, slips, said]);

  return (
    <>
      <button type="button" className="tune-strip" onClick={() => play(notes)} aria-label={`The tune: ${sayTune(notes)}. ${said} Press to hear it.`} title="Hear the tune">
        <svg className="tune-play" viewBox="0 0 16 16" width="14" height="14" aria-hidden>
          <path d="M4 2.5 13 8l-9 5.5z" />
        </svg>
        {/* The key starts the shudder anew for every wrong note. */}
        <ol key={slips} aria-hidden data-slip={slips > 0 || undefined}>
          {notes.map((note, i) => (
            <li key={i} data-state={lit !== null ? (i === lit ? 'lit' : undefined) : i < played ? 'played' : i === played ? 'next' : undefined} style={{ '--up': note } as CSSProperties}>
              <NoteSign note={note} />
            </li>
          ))}
        </ol>
      </button>
      <p className="hidden-text" role="status">
        {told}
      </p>
    </>
  );
}

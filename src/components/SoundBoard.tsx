import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import '../styles/sound-board.css';
import { getAudio } from '../game/audio';
import { lessMotion } from '../game/motion';
import { hushMusic, stopBars } from '../game/music';
import { SOUND_BOARD, type BoardSound } from '../game/soundBoard';
import { PaperDialog } from './PaperDialog';
import { useMusic, useSound } from './useSound';

const ALL: BoardSound[] = SOUND_BOARD.flatMap((g) => g.sounds);
/** Seconds of quiet between two sounds when they are played one after the other. */
const PAUSE = 0.5;

interface Props {
  /** The button that opened it. */
  from: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** Every sound the game can make, each on a button of its own, to be heard whether the sound is switched on or not. */
export default function SoundBoard({ from, onClose }: Props) {
  const [soundOn] = useSound();
  const [musicOn] = useMusic();
  /** The one that can be heard right now. */
  const [now, setNow] = useState<BoardSound | null>(null);
  /** Going through all of them. */
  const [running, setRunning] = useState(false);
  const [silent, setSilent] = useState(false);
  const timer = useRef(0);
  const list = useRef<HTMLDivElement>(null);

  const hush = useCallback(() => {
    window.clearTimeout(timer.current);
    stopBars();
    setRunning(false);
    setNow(null);
  }, []);

  /** Play one, and the ones after it if `on` says so. */
  const play = useCallback(
    (sound: BoardSound, on = false, again = false) => {
      // A sound effect can be tapped over and over. Music is long enough to want stopping.
      if (again && sound.bars && !on) return hush();
      window.clearTimeout(timer.current);
      // Asked for inside the tap, which is when a browser lets sound begin.
      if (!getAudio()) return setSilent(true);
      const seconds = sound.play();
      setNow(sound);
      setRunning(on);
      const next = ALL[ALL.indexOf(sound) + 1];
      timer.current = window.setTimeout(() => (on && next ? play(next, true) : hush()), (seconds + (on ? PAUSE : 0)) * 1000);
    },
    [hush],
  );

  useEffect(() => {
    // Each sound by itself: the music waits until the board is put away.
    hushMusic(true);
    // Whatever is still to come would all be heard at once when the page comes back.
    const onHide = () => document.hidden && hush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.clearTimeout(timer.current);
      stopBars();
      hushMusic(false);
    };
  }, [hush]);

  // While they all play, the one that is on stays in sight.
  useEffect(() => {
    if (!running || !now) return;
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: lessMotion() ? 'auto' : 'smooth' });
  }, [running, now]);

  return (
    <PaperDialog title="Sound board" className="sound-board" from={from} onClose={onClose}>
      <p className="sound-board-intro">
        Tap a sound to hear it.
        {!soundOn && ' Sound effects are switched off, but here they can be heard all the same.'}
        {musicOn && ' The music waits until you close this.'}
      </p>
      {silent && (
        <p className="sound-board-intro" role="alert">
          This browser won’t play any sound here.
        </p>
      )}
      <div className="sound-board-all">
        <button type="button" className="btn btn-primary" onClick={() => (running ? hush() : play(ALL[0], true))}>
          {running ? 'Stop' : 'Play all'}
        </button>
        <p role="status">{running && now ? `${ALL.indexOf(now) + 1} of ${ALL.length}: ${now.name}` : `${ALL.length} sounds, one after the other`}</p>
      </div>
      <div className="sound-board-list" ref={list}>
        {SOUND_BOARD.map((group) => (
          <section key={group.heading}>
            <h3>{group.heading}</h3>
            <ul>
              {group.sounds.map((sound) => (
                <li key={sound.name}>
                  <button type="button" className="sound" aria-current={sound === now || undefined} onClick={() => play(sound, false, sound === now)}>
                    <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden>
                      {sound === now ? <path d="M3.5 8v4h2.8l3.7 3V5L6.3 8zM13 7.5a3.5 3.5 0 0 1 0 5M15 5.5a6.3 6.3 0 0 1 0 9" /> : <path className="sound-go" d="M6.5 4.6v10.8l9-5.4z" />}
                    </svg>
                    {sound.name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </PaperDialog>
  );
}

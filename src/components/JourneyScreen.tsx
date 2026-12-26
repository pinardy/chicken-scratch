import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import '../styles/journey.css';
import { LEGS, STOPS, isStopOpen, loadWhereabouts, nextStop, stopsDone } from '../game/journey';
import { newAt } from '../game/mechanics';
import type { Progress } from '../game/storage';
import type { LevelDef } from '../game/types';
import { BossTag } from './Boss';
import { HenPicture, useOutfit } from './Hen';
import { BackIcon, LockIcon, Stars } from './icons';
import { Rosette } from './Journey';
import { Barn, Scenery } from './JourneyScenery';
import { layRoad } from './journeyPath';

interface Props {
  levels: LevelDef[];
  progress: Progress;
  /** The player has just solved the last stop there was. */
  finished: boolean;
  onPlay: (stop: string) => void;
  onBack: () => void;
}

const wide = window.matchMedia('(min-width: 40rem)');
const watchWide = (fn: () => void) => {
  wide.addEventListener('change', fn);
  return () => wide.removeEventListener('change', fn);
};

/** The path from the yard to the barn, with a sign at the start of each leg and the player's hen where it goes on. */
export default function JourneyScreen({ levels, progress, finished, onPlay, onBack }: Props) {
  const across = useSyncExternalStore(watchWide, () => (wide.matches ? 5 : 3));
  const outfit = useOutfit();
  const [{ at }] = useState(loadWhereabouts);
  const next = nextStop(progress, at);
  const done = stopsDone(progress);
  const [stops] = useState(() => STOPS.map((id) => levels.find((l) => l.id === id)!));
  const [news] = useState(() => newAt(stops).map((fresh) => fresh.map((m) => m.name).join(', ')));
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const home = useRef<HTMLButtonElement>(null);

  const show = (el: HTMLElement | null) => {
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  };

  useEffect(() => {
    // Back to the stop that was played last, or if that is close by, to where it goes on. Left to itself, the browser
    // goes back to where the page was, which is no use after a few stops.
    history.scrollRestoration = 'manual';
    const last = at === null ? -1 : STOPS.indexOf(at);
    const place = next !== null && (last < 0 || Math.abs(next - last) <= 2) ? next : last;
    show(finished || place < 0 ? home.current : buttons.current[place]);
    return () => {
      history.scrollRestoration = 'auto';
    };
    // Only on the way in.
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  let first = 0;
  return (
    <main className="journey">
      <header className="journey-head">
        <button className="btn btn-quiet" onClick={onBack} title="Barn (Esc)">
          <BackIcon />
          Barn
        </button>
        <div>
          <h1>The journey</h1>
          <p>
            {done} of {STOPS.length} solved
          </p>
        </div>
        {next !== null && (
          <button className="btn journey-find" onClick={() => show(buttons.current[next])} aria-label={`Stop ${next + 1}: go to where you are`}>
            <HenPicture outfit={outfit} size={34} />
            Stop {next + 1}
          </button>
        )}
      </header>

      {LEGS.map((leg) => {
        const from = first;
        first += leg.stops.length;
        const road = layRoad(leg.stops.length, across);
        const solved = stopsDone(progress, leg.stops);
        const complete = solved === leg.stops.length;
        return (
          <section className={`leg leg-${leg.id}`} key={leg.id} aria-labelledby={`leg-${leg.id}`}>
            <svg className="leg-hills" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden>
              <path d="M0 20V9C14 2 26 3 40 8s30 7 60-3v15z" />
              <path d="M0 20v-6c18-6 34-3 50 0s34 3 50-3v9z" />
            </svg>
            <div className="leg-sign">
              <h2 id={`leg-${leg.id}`}>{leg.name}</h2>
              <p>{leg.blurb}</p>
              <p className="leg-tally">{complete ? 'All solved' : `${solved} of ${leg.stops.length} solved`}</p>
              {complete && <Rosette />}
            </div>
            <div className="leg-land" style={{ height: road.height }}>
              <Scenery leg={leg.id} />
              <svg className="road" viewBox={`0 0 100 ${road.height}`} preserveAspectRatio="none" aria-hidden>
                <path className="road-shade" d={road.whole} />
                <path className="road-edge" d={road.whole} />
                <path className="road-sand" d={road.whole} />
                {road.legs.map((d, i) => (progress[leg.stops[i]] || from + i === next) && <path className="road-tracks" d={d} key={i} />)}
              </svg>
              <ol role="list" start={from + 1}>
                {leg.stops.map((id, i) => {
                  const place = from + i;
                  const { title, boss } = stops[place];
                  const best = progress[id];
                  const open = isStopOpen(place, progress);
                  const here = place === next;
                  const state = best ? 'stop-done' : open ? 'stop-open' : 'stop-shut';
                  const about = `${boss ? ', boss' : ''}${news[place] && `. New: ${news[place]}`}`;
                  return (
                    <li key={id} style={{ left: `${road.spots[i].x}%`, top: road.spots[i].y }}>
                      <button
                        ref={(el) => void (buttons.current[place] = el)}
                        className={`stop ${state}${here ? ' stop-here' : ''}${boss ? ' stop-boss' : ''}`}
                        disabled={!open}
                        aria-current={here ? 'step' : undefined}
                        aria-label={`Stop ${place + 1}, ${title}${about}. ${best ? `Solved, ${best.stars} of 3 stars` : here ? 'Open, you are here' : open ? 'Open' : 'Closed. Solve one of the two stops before it to open it'}`}
                        onClick={() => onPlay(id)}
                      >
                        <span className="stop-stone">
                          {here && <HenPicture outfit={outfit} size={64} className="stop-hen" />}
                          <span className="stop-number">{place + 1}</span>
                          {!open && <LockIcon />}
                        </span>
                        <span className="stop-plate">
                          {boss && <BossTag size={14} />}
                          <span className="stop-title">{title}</span>
                          {news[place] && <span className="stop-new">New: {news[place]}</span>}
                          {open && <Stars count={best?.stars ?? 0} size={14} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        );
      })}

      <section className="journey-end" aria-labelledby="journey-end">
        <Barn decked={next === null} />
        <div className="leg-sign">
          <h2 id="journey-end">{next === null ? 'You made it!' : 'Back at the barn'}</h2>
          <p>
            {next === null ? `Every stop of the journey is solved. In the barn there are ${levels.length - STOPS.length} more levels to choose from.` : `The road ends here, but the barn has ${levels.length - STOPS.length} more levels.`}
          </p>
          <button className={`btn${next === null ? ' btn-primary' : ''}`} ref={home} onClick={onBack}>
            To the barn
          </button>
        </div>
      </section>
    </main>
  );
}

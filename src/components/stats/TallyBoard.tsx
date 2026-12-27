import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import '../../styles/tally-board.css';
import { weekdayText } from '../../game/daily/calendar';
import { INK_CHOICES } from '../../game/inks';
import type { SectionId } from '../../game/levels';
import { figuresOf, loadSources, nextToFill, type Figures, type Share } from '../../stats/figures';
import { clearStats } from '../../stats/store';
import { CAUSE_TEXT, dayText, greeting, inkText, numberText, sinceText, timeText, times } from '../../stats/words';
import { HenPicture, useOutfit } from '../Hen';
import { BackIcon, FeatherIcon, GoldenEggIcon, Star } from '../icons';
import { InkSwatch } from '../InkChip';
import { PaperDialog } from '../PaperDialog';
import { useToday } from '../useToday';
import { Columns } from './Columns';
import { CausePicture, InkTrip } from './pictures';

interface Props {
  onBack: () => void;
  /** To this floor of the barn. */
  onChapter: (id: SectionId) => void;
  /** For whoever has not played yet: the first level. */
  onBegin: () => void;
}

const percent = ({ now, of }: Share) => `${of ? (100 * now) / of : 0}%`;
const seconds = (time: number) => `${time.toFixed(1)} s`;

/** What the player has done in the game so far: a page of figures, for nobody but them. */
export default function TallyBoard({ onBack, onChapter, onBegin }: Props) {
  const today = useToday();
  const [sources, setSources] = useState(loadSources);
  const figures = useMemo(() => figuresOf(sources, today), [sources, today]);
  const outfit = useOutfit();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className="select tally-board">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Barn (Esc)">
        <BackIcon />
        Barn
      </button>

      <header className="tb-cover">
        <HenPicture outfit={outfit} size={84} />
        <div>
          <h1 className="wordmark" ref={heading} tabIndex={-1}>
            Tally board
          </h1>
          <p>{figures.blank ? 'Everything you do in the game, chalked up as you go.' : greeting(figures)}</p>
        </div>
      </header>

      {figures.blank ? (
        <section className="tb-slip tb-blank">
          <h2>Not a scratch on it yet</h2>
          <p>
            Play a little and come back. This is where you will find your stars, how much ink you have drawn, your quickest win, the level that gave you the most trouble, and how often the fox got there first.
          </p>
          <button className="btn btn-primary" onClick={onBegin}>
            Draw the first line
          </button>
        </section>
      ) : (
        <div className="tb-slips">
          <SoFar f={figures} />
          <Chapters f={figures} onChapter={onChapter} />
          <TwoWeeks f={figures} today={today} />
          <Counted f={figures} today={today} />
        </div>
      )}

      <Small
        blank={figures.blank}
        canClear={figures.counted}
        onClear={() => {
          clearStats();
          setSources(loadSources());
          heading.current?.focus({ preventScroll: true });
          window.scrollTo(0, 0);
        }}
      />
    </main>
  );
}

const Fact = ({ name, value, children }: { name: string; value: ReactNode; children?: ReactNode }) => (
  <div className="tb-fact">
    <dt>{name}</dt>
    <dd>
      <strong>{value}</strong>
      {children && <span className="tb-note">{children}</span>}
    </dd>
  </div>
);

/** What the saved game says, from the first day on. */
function SoFar({ f }: { f: Figures }) {
  const shares: Array<[name: string, share: Share, icon: ReactNode]> = [
    ['Stars', f.stars, <Star key="i" on size={20} />],
    ['Levels solved', f.solved, null],
    ['Feathers', f.feathers, <FeatherIcon key="i" on size={22} />],
    ['Golden eggs', f.eggs, <GoldenEggIcon key="i" size={20} />],
    ['Stickers', f.stickers, null],
  ];
  const along = [
    f.kernels > 0 && times(f.kernels, 'kernel') + ' of corn popped',
    f.splashes > 0 && times(f.splashes, 'splash', 'splashes') + ' in the pond',
    f.burrows > 0 && times(f.burrows, 'trip') + ' down a burrow',
  ].filter((s) => s !== false);
  return (
    <section className="tb-slip" aria-labelledby="tb-so-far">
      <h2 id="tb-so-far">So far</h2>
      <dl className="tb-shares">
        {shares.filter(([name, { now }]) => now > 0 || name === 'Stars' || name === 'Levels solved').map(([name, share, icon]) => (
          <div key={name} style={{ '--share': percent(share) } as CSSProperties}>
            <dt>
              {icon}
              {name}
            </dt>
            <dd>
              <strong>{numberText(share.now)}</strong> of {numberText(share.of)}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="tb-facts">
        {f.quickest && (
          <Fact name="Quickest win" value={seconds(f.quickest.time)}>
            Level {f.quickest.number}, {f.quickest.title}
          </Fact>
        )}
        {f.bosses.now > 0 && (
          <Fact name="Bosses beaten" value={numberText(f.bosses.now)}>
            of {f.bosses.of}
          </Fact>
        )}
        {f.daily.solved > 0 && (
          <Fact name="Longest daily run" value={times(f.daily.longest, 'day')}>
            {times(f.daily.solved, 'daily puzzle')} solved
          </Fact>
        )}
      </dl>
      {f.ink >= 1 && (
        <div className="tb-ink">
          <InkTrip metres={f.ink} />
          <div>
            <p>
              <strong>{numberText(f.ink)} m of ink</strong> {inkText(f.ink)}
            </p>
            {along.length > 0 && <p className="tb-along">On the way: {along.length > 1 ? `${along.slice(0, -1).join(', ')} and ${along.at(-1)}` : along[0]}.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

/** How full each floor of the barn is: all of them side by side, and by name for whoever wants to know. */
function Chapters({ f: { chapters }, onChapter }: { f: Figures; onChapter: (id: SectionId) => void }) {
  const [at, setAt] = useState(() => nextToFill(chapters));
  const [open, setOpen] = useState(false);
  const full = chapters.filter((c) => c.now === c.of).length;
  const begun = chapters.filter((c) => c.now > 0).length - full;
  const here = chapters[at];
  return (
    <section className="tb-slip" aria-labelledby="tb-chapters">
      <h2 id="tb-chapters">Stars in each chapter</h2>
      <p>
        In the order of the barn. {full > 0 ? `${full} of ${chapters.length} are full, with a dot on top, and ${begun} more begun.` : `${begun} of ${chapters.length} begun.`}
      </p>
      <Columns
        className="tb-chart-thin"
        label="Chapters"
        at={at}
        onPick={setAt}
        columns={chapters.map((c) => ({ key: c.id, share: c.now / c.of, text: `${c.label}, ${c.now} of ${c.of} stars` }))}
      />
      <div className="tb-readout">
        <p aria-hidden>
          <strong>{here.label}</strong>
          <span>
            <Star on={here.now === here.of} size={14} /> {here.now} of {here.of}
          </span>
        </p>
        <button className="btn" onClick={() => onChapter(here.id)} aria-label={`Go to ${here.label} in the barn`}>
          Go there
        </button>
      </div>
      <button className="btn tb-more" aria-expanded={open} aria-controls="tb-rows" onClick={() => setOpen(!open)}>
        {open ? 'Hide the names' : 'All of them by name'}
      </button>
      <ul className="tb-rows" id="tb-rows" hidden={!open}>
        {chapters.map((c) => (
          <li key={c.id}>
            <button onClick={() => onChapter(c.id)} style={{ '--share': percent(c) } as CSSProperties}>
              <span>{c.label}</span>
              <span className="tb-row-count">
                {c.now === c.of && <Star on size={14} />}
                {c.now}
                <span aria-hidden>/</span>
                <span className="hidden-text"> of </span>
                {c.of}
                <span className="hidden-text"> stars</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TwoWeeks({ f: { days }, today }: { f: Figures; today: number }) {
  const [at, setAt] = useState(days.length - 1);
  const played = days.filter((d) => d.seconds || d.wins);
  const most = Math.max(...days.map((d) => d.seconds ?? 0));
  const top = days.findIndex((d) => d.seconds === most);
  // One day is no chart. How long it was is said further down.
  if (played.length < 2) return null;
  return (
    <section className="tb-slip" aria-labelledby="tb-weeks">
      <h2 id="tb-weeks">The last two weeks</h2>
      <p>
        You played for {timeText(days.reduce((n, d) => n + (d.seconds ?? 0), 0))} on{' '}
        {times(played.length, 'day')}, and {timeText(most)} on the busiest.{days[0].seconds === null && ' Nobody counted on the days with a question mark.'}
      </p>
      <Columns
        className="tb-chart-days"
        label="Days"
        at={at}
        onPick={setAt}
        columns={days.map((d) => ({
          key: d.day,
          share: d.seconds === null ? null : most ? d.seconds / most : 0,
          text: dayText(d, today),
          foot: weekdayText(d.day).slice(0, 2),
        }))}
      />
      <div className="tb-readout">
        <p aria-hidden>
          <strong>{dayText(days[at], today)}</strong>
        </p>
      </div>
      <ul className="hidden-text">
        {days.map((d, i) => (
          <li key={d.day}>
            {dayText(d, today)}
            {i === top && ' (the most)'}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What nobody counted before there was a board for it. */
function Counted({ f, today }: { f: Figures; today: number }) {
  const { since, favourite } = f;
  const lost = f.ends.reduce((n, e) => n + e.times, 0);
  return (
    <section className="tb-slip" aria-labelledby="tb-counted">
      <h2 id="tb-counted">{since === null ? 'From here on' : since === today ? 'Since today' : `Since ${sinceText(since, today, new Date())}`}</h2>
      {!f.counted ? (
        <p>Time played, tries, undos, your favourite ink and what went wrong: that is counted from the next level you play.</p>
      ) : (
        <>
          <dl className="tb-facts">
            <Fact name="Time played" value={timeText(f.time)} />
            {f.tries > 0 && (
              <Fact name="Wins" value={numberText(f.wins)}>
                in {times(f.tries, 'try', 'tries')}
              </Fact>
            )}
            {f.shapes > 0 && (
              <Fact name="Shapes drawn" value={numberText(f.shapes)}>
                {f.tries > 0 && `about ${numberText(Math.max(1, Math.round(f.shapes / f.tries)))} a try`}
              </Fact>
            )}
            {f.undos > 0 && (
              <Fact name="Taken back" value={times(f.undos, 'time')}>
                Nobody saw a thing.
              </Fact>
            )}
            {favourite && (
              <Fact
                name="Favourite ink"
                value={
                  <>
                    <InkSwatch ink={favourite.ink} /> {INK_CHOICES[favourite.ink].label}
                  </>
                }
              >
                {numberText(favourite.now)} of {times(favourite.of, 'shape')} where you had the choice
              </Fact>
            )}
            {f.toughest && f.toughest.tries > 1 && (
              <Fact name="Hardest won" value={times(f.toughest.tries, 'try', 'tries')}>
                Level {f.toughest.number}, {f.toughest.title}
              </Fact>
            )}
            {f.standing && f.standing.tries > 1 && (
              <Fact name="Still standing" value={times(f.standing.tries, 'try', 'tries')}>
                Level {f.standing.number}, {f.standing.title}
              </Fact>
            )}
          </dl>
          {lost > 0 && (
            <>
              <h3>How it went wrong</h3>
              <ul className="tb-ends">
                {f.ends.map(({ cause, times: n }) => (
                  <li key={cause}>
                    <CausePicture cause={cause} />
                    <span>{CAUSE_TEXT[cause]}</span>
                    <strong>
                      <span className="hidden-text">: </span>
                      {numberText(n)}
                    </strong>
                    <span className="tb-bar" aria-hidden>
                      <i style={{ width: `${(100 * n) / f.ends[0].times}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** What counts and where it is kept, and the way to begin anew. */
function Small({ blank, canClear, onClear }: { blank: boolean; canClear: boolean; onClear: () => void }) {
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <footer className="tb-small">
      <p>This board is yours alone. It is kept on this device and in your save code, and never sent anywhere.</p>
      {!blank && (
        <p>
          Time counts wherever you play on a board, and stops a minute after your last move. Tries, shapes, ink and the rest come from the game’s own levels: in the barn, on the journey, the daily puzzle, and
          at the fair in ink golf, the gauntlet and the boss rush.
        </p>
      )}
      {canClear && (
        <button ref={button} className="btn" aria-haspopup="dialog" onClick={() => setAsking(true)}>
          Start counting again
        </button>
      )}
      {asking && (
        <PaperDialog title="Start counting again?" className="tb-ask" from={button} onClose={() => setAsking(false)}>
          <p>Time played, wins and tries, shapes, undos, the last two weeks and what went wrong all go back to nothing.</p>
          <p>Your stars, feathers, stickers, ink and everything else you have earned stay as they are.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setAsking(false);
              onClear();
            }}
          >
            Yes, start again
          </button>
        </PaperDialog>
      )}
    </footer>
  );
}

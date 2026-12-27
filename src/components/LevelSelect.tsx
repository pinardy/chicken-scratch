import { useEffect, useRef, useState } from 'react';
import { loadLog } from '../game/daily/calendar';
import type { Basket } from '../game/eggBasket';
import { countFeathers, type Feathers } from '../game/feathers';
import { ITEMS, isEarned, nameInText, nextPrize, totalStars, unseenItems } from '../game/flock';
import { GOLDEN_EGGS } from '../game/goldenEggs';
import { STOPS, loadWhereabouts, nextStop } from '../game/journey';
import { DIFFICULTIES, SECTIONS, sectionOf, type SectionId } from '../game/levels';
import { isUnlocked, type Progress } from '../game/storage';
import type { LevelDef } from '../game/types';
import { loadLastLevel, matches, nearestTo, nextUp } from '../game/whatsLeft';
import { BossTag } from './Boss';
import { ChapterBar } from './ChapterBar';
import { ContinueSign } from './ContinueSign';
import { DailySign, type DailyPick } from './Daily';
import { HeartIcon, useFavourites } from './Heart';
import { HenPicture, Mascot, useOutfit, withItem } from './Hen';
import { EggNote } from './GoldenEgg';
import { FairIcon, FeatherIcon, GoldenEggIcon, LockIcon, Star, Stars, ToysIcon, WorkshopIcon } from './icons';
import { TallySign } from './stats/TallySign';
import { StickerSign } from './stickers/StickerSign';
import { JourneySign } from './Journey';
import { LevelFilter, NothingLeft, useLevelFilter } from './LevelFilter';
import { SeasonMark } from './SeasonMark';
import { SettingsButton } from './Settings';
import { useToday } from './useToday';

interface Props {
  levels: LevelDef[];
  progress: Progress;
  /** The levels whose extra challenge has been met. */
  feathers: Feathers;
  /** The levels whose golden egg has been found. */
  basket: Basket;
  onPlay: (index: number) => void;
  onDaily: (pick: DailyPick) => void;
  onHenhouse: () => void;
  onWorkshop: () => void;
  onFree: () => void;
  onFair: () => void;
  onStickers: () => void;
  onTally: () => void;
  /** To the journey, or straight to the stop with this level. */
  onJourney: (stop?: string) => void;
  /** Where the player just came back from (a level or one of the signs), or the floor they asked for; it is scrolled into view and focused. */
  returnTo: number | 'henhouse' | 'daily' | 'workshop' | 'free' | 'fair' | 'journey' | 'stickers' | 'tally' | { chapter: SectionId } | null;
}

/** Up to this many favourites hang together on one shelf. More than that go by chapter, like everything else. */
const SHELF = 36;

/** What there is to say about a chapter's golden egg. Until the level it is in has been solved, nothing: it isn't there to be seen before. */
function eggState(levels: LevelDef[], progress: Progress, basket: Basket): 'found' | 'hidden' | null {
  const nest = levels.find((l) => GOLDEN_EGGS[l.id]);
  return !nest ? null : basket.has(nest.id) ? 'found' : progress[nest.id] ? 'hidden' : null;
}

/** The floor looked at last. Outlives the barn, which goes away while a level is played, but not the page. */
let lastFloor: SectionId | null = null;

/**
 * The level list is the front of a barn, with one floor per difficulty tier or chapter. There are far too many to
 * show under each other, so there is one at a time, and a bar to get to the others. Each level is a stall, and the
 * stall shows its state:
 *  - solved: the door is open and a hen looks out over it;
 *  - open:   a closed, cross-braced door waiting to be tried (the next one to play is outlined);
 *  - locked: a dark door with a padlock.
 */
export function LevelSelect({ levels, progress, feathers, basket, onPlay, onDaily, onHenhouse, onWorkshop, onFree, onFair, onStickers, onTally, onJourney, returnTo }: Props) {
  const earned = totalStars(progress, levels);
  const owned = ITEMS.filter((i) => isEarned(i, earned, levels)).length;
  const fresh = unseenItems(earned, levels);
  const next = nextPrize(earned, levels);
  const outfit = useOutfit();
  // The henhouse sign shows the newest prize, or else the shape of the one to play for.
  const onSign = fresh.at(-1) ?? next?.item;
  const [lastLevel] = useState(loadLastLevel);
  const upNext = nextUp(levels, progress, feathers, lastLevel);
  // Whoever was on the journey last goes on from there, and anybody else in the barn.
  const [{ at, on }] = useState(loadWhereabouts);
  const stop = on ? nextStop(progress, at) : null;
  const isNew = upNext?.why === 'start';
  const started = levels.some((l) => progress[l.id]);
  const [dailyLog] = useState(loadLog);
  const today = useToday();
  const [filter, setFilter] = useLevelFilter();
  const favourites = useFavourites();
  // Levels keep their place in the full list: that index is their number and their key for play.
  const floors = SECTIONS.map((tier, rank) => {
    const all = levels.map((level, i) => ({ level, i })).filter((e) => sectionOf(e.level) === tier.id);
    return {
      ...tier,
      rank,
      stars: all.reduce((n, e) => n + (progress[e.level.id]?.stars ?? 0), 0),
      of: all.length * 3,
      from: (all[0]?.i ?? 0) + 1,
      to: (all.at(-1)?.i ?? 0) + 1,
      egg: eggState(all.map((e) => e.level), progress, basket),
      entries: all.filter((e) => matches(filter, e.level, progress, feathers, favourites)),
    };
  }).filter((s) => s.of > 0);
  const sections = floors.filter((s) => s.entries.length > 0);
  const shown = sections.flatMap((s) => s.entries.map((e) => e.i));
  const floorOf = (index: number | undefined): SectionId | null => (index === undefined ? null : sectionOf(levels[index]));
  const [floor, setFloor] = useState<SectionId>(() => {
    if (typeof returnTo === 'number') return floorOf(nearestTo(returnTo, shown)) ?? 'easy';
    if (returnTo && typeof returnTo === 'object') return returnTo.chapter;
    return lastFloor ?? floorOf(upNext?.index) ?? 'easy';
  });
  useEffect(() => {
    lastFloor = floor;
  }, [floor]);
  // The filter may leave nothing of that floor. Then it is the next one with something on it.
  const rankOf = (id: SectionId) => SECTIONS.findIndex((s) => s.id === id);
  const chapter = sections.find((s) => s.rank >= rankOf(floor)) ?? sections.at(-1);
  // A few favourites from all over the barn would be a chapter each. They hang side by side instead.
  const shelf = filter === 'favourites' && shown.length > 0 && shown.length <= SHELF;
  const loved = shown.map((i) => ({ level: levels[i], i }));
  const tier = shelf
    ? {
        id: 'favourites' as const,
        label: 'Favourites',
        blurb: 'Every level you gave a heart, from all over the barn.',
        rank: Infinity,
        stars: loved.reduce((n, e) => n + (progress[e.level.id]?.stars ?? 0), 0),
        of: loved.length * 3,
        entries: loved,
      }
    : chapter;
  const labelOf = (level: LevelDef) => SECTIONS.find((s) => s.id === sectionOf(level))!.label;

  /** The level somebody looked for, which is pointed out until they turn to something else. */
  const [found, setFound] = useState<{ index: number } | null>(null);
  /** To a floor, or to one level on it. If the filter hides that, or has put a shelf in the place of the floors, it goes. */
  const goTo = (id: SectionId, index?: number) => {
    const there = sections.find((s) => s.id === id)?.entries.some((e) => index === undefined || e.i === index);
    if (shelf || !there) setFilter('all');
    setFloor(id);
    setFound(index === undefined ? null : { index });
  };
  const stalls = useRef<Array<HTMLButtonElement | null>>([]);
  const henhouse = useRef<HTMLButtonElement>(null);
  const daily = useRef<HTMLButtonElement>(null);
  const workshop = useRef<HTMLButtonElement>(null);
  const free = useRef<HTMLButtonElement>(null);
  const fair = useRef<HTMLButtonElement>(null);
  const stickers = useRef<HTMLButtonElement>(null);
  const journey = useRef<HTMLButtonElement>(null);
  const tally = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  const showAll = useRef<HTMLButtonElement>(null);

  // The effect below picks the place. Left to itself, the browser goes back to where the page was left, which is the
  // top for a level opened from the sign there. This belongs to the history entry, so the next screen gets its own.
  useEffect(() => {
    history.scrollRestoration = 'manual';
    return () => {
      history.scrollRestoration = 'auto';
    };
  }, []);

  useEffect(() => {
    if (returnTo === null) return;
    if (typeof returnTo === 'object') {
      const floor = document.getElementById(`tier-${returnTo.chapter}`);
      floor?.closest('.tier')!.scrollIntoView({ block: 'start' });
      floor?.focus({ preventScroll: true });
      return;
    }
    const signs = { henhouse, daily, workshop, free, fair, journey, stickers, tally };
    // The level just played may have dropped out of the filter. Locked stalls can't take the focus.
    const stall = (index: number) => stalls.current[nearestTo(index, shown.filter((i) => !stalls.current[i]?.disabled)) ?? -1];
    const el = typeof returnTo === 'string' ? signs[returnTo].current : (stall(returnTo) ?? showAll.current);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
    // Only on the way in: picking another filter must not move the page.
  }, [returnTo]);

  useEffect(() => {
    if (!found) return;
    const stall = stalls.current[found.index];
    // A locked one can't take the focus, but its place on the shelf can.
    const el = stall?.disabled ? stall.closest('li') : stall;
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [found]);

  return (
    <main className="select">
      <div className="select-audio">
        <TallySign button={tally} onOpen={onTally} />
        <SettingsButton />
      </div>

      <div className="barn">
        <header className="barn-roof">
          <div className="barn-gable">
            <span className="loft">
              <Mascot />
            </span>
            <h1 className="wordmark">Chicken Scratch</h1>
            {started && (
              <p className="tally">
                <Star on size={16} />
                <span>
                  {earned} of {levels.length * 3} stars
                </span>
              </p>
            )}
            {earned > 0 && (
              <p className="tally">
                <FeatherIcon on size={18} />
                <span>
                  {countFeathers(feathers, levels)} of {levels.filter((l) => l.bonus).length} feathers
                </span>
              </p>
            )}
          </div>
        </header>

        <div className="barn-wall">
          {!started && <p className="lede">Draw a line. Let gravity do the rest.</p>}

          <div className="way-row">
            {!isNew && stop !== null ? (
              <ContinueSign why="solve" where={`Stop ${stop + 1} of ${STOPS.length}`} title={levels.find((l) => l.id === STOPS[stop])!.title} onPlay={() => onJourney(STOPS[stop])} />
            ) : (
              !isNew && upNext && <ContinueSign why={upNext.why} where={`Level ${upNext.index + 1}`} title={levels[upNext.index].title} onPlay={() => onPlay(upNext.index)} />
            )}
            <JourneySign progress={progress} isNew={isNew} button={journey} onOpen={() => onJourney()} />
          </div>

          <div className={started ? 'daily-row' : undefined}>
            {started && <DailySign log={dailyLog} today={today} button={daily} onPlay={onDaily} />}
            <button className="henhouse-sign" ref={henhouse} onClick={onHenhouse}>
              <HenPicture
                outfit={onSign ? withItem(outfit, onSign) : outfit}
                size={64}
                shadow={fresh.length === 0 && next ? 'breed' : undefined}
              />
              <span className="henhouse-sign-text">
                <strong>Henhouse</strong>
                <span>
                  {owned} of {ITEMS.length} breeds and hats
                </span>
                {next && (
                  <span>
                    {next.toGo} more {next.toGo === 1 ? 'star' : 'stars'} to the {nameInText(next.item)}
                  </span>
                )}
              </span>
              {fresh.length > 0 && <span className="new-tag">{fresh.length} new</span>}
            </button>
          </div>

          <div className="sign-pair">
            <button className="henhouse-sign workshop-sign" ref={workshop} onClick={onWorkshop}>
              <WorkshopIcon />
              <span className="henhouse-sign-text">
                <strong>My levels</strong>
                <span>Build your own, and send them to friends</span>
              </span>
            </button>
            <button className="henhouse-sign workshop-sign" ref={free} onClick={onFree}>
              <ToysIcon />
              <span className="henhouse-sign-text">
                <strong>Free play</strong>
                <span>A yard full of toys, and nothing to solve</span>
              </span>
            </button>
            <button className="henhouse-sign workshop-sign fair-sign" ref={fair} onClick={onFair}>
              <FairIcon />
              <span className="henhouse-sign-text">
                <strong>Fairground</strong>
                <span>Six booths, one of them for two players</span>
              </span>
            </button>
            <StickerSign button={stickers} onOpen={onStickers} />
          </div>

          {started && (
            <LevelFilter
              ref={picker}
              filter={filter}
              onChange={(f) => {
                setFilter(f);
                setFound(null);
              }}
              count={shown.length}
            />
          )}
          <ChapterBar
            chapters={shelf || !chapter ? floors : sections}
            current={shelf || !chapter ? null : chapter.id}
            tallies={started}
            onPick={goTo}
            levels={levels}
            progress={progress}
            onFind={(index) => goTo(sectionOf(levels[index]), index)}
          />
          {!tier && (
            <NothingLeft
              ref={showAll}
              filter={filter}
              onShowAll={() => {
                setFilter('all');
                picker.current?.focus();
              }}
            />
          )}

          {tier && (
            <section className={shelf ? 'tier tier-loved' : 'tier'} key={tier.id} aria-labelledby={`tier-${tier.id}`}>
              <header className="tier-head">
                <h2 id={`tier-${tier.id}`} tabIndex={-1}>
                  {tier.rank < DIFFICULTIES.length && (
                    <span className="pips" aria-hidden>
                      {DIFFICULTIES.map((d, k) => (
                        <i key={d.id} className={k <= tier.rank ? 'pip pip-on' : 'pip'} />
                      ))}
                    </span>
                  )}
                  {tier.label}
                </h2>
                <p className="tier-blurb">{tier.blurb}</p>
                {'egg' in tier && <EggNote egg={tier.egg} />}
                {started && (
                  <p className="tier-tally">
                    <Star on size={14} />
                    {tier.stars} of {tier.of}
                  </p>
                )}
              </header>

              <ol className="stalls">
                {tier.entries.map(({ level, i }) => {
                  const open = isUnlocked(i, levels, progress);
                  const best = progress[level.id];
                  // Like the challenge itself, its feather stays a secret until the level is solved.
                  const feather = best && level.bonus ? feathers.has(level.id) : null;
                  const state = best ? 'stall-done' : open ? 'stall-open' : 'stall-locked';
                  const loved = favourites.has(level.id);
                  const place = labelOf(level);
                  const pointed = found?.index === i;
                  return (
                    <li key={level.id} className={pointed ? 'stall-found' : undefined} tabIndex={pointed && !open ? -1 : undefined}>
                      <button
                        ref={(el) => {
                          stalls.current[i] = el;
                        }}
                        className={`stall ${state}${i === upNext?.index && !best ? ' stall-next' : ''}${level.boss ? ' stall-boss' : ''}`}
                        disabled={!open}
                        onClick={() => onPlay(i)}
                        aria-label={
                          open
                            ? `Level ${i + 1}, ${level.title}, ${level.boss ? 'boss of ' : ''}${place}${best ? `, ${best.stars} of 3 stars` : ''}${feather === null ? '' : feather ? ', feather earned' : ', feather still to earn'}${basket.has(level.id) ? ', golden egg found' : ''}${loved ? ', favourite' : ''}`
                            : `Level ${i + 1}, ${level.boss ? 'boss of ' : ''}${place}, locked${loved ? ', favourite' : ''}. Solve an earlier ${place} level to open it.`
                        }
                      >
                        <span className="stall-door">
                          {best && <Mascot />}
                          {!open && <LockIcon />}
                          {level.season && <SeasonMark season={level.season} />}
                          {level.boss && <BossTag size={15} />}
                        </span>
                        <span className="stall-num">{i + 1}</span>
                        {basket.has(level.id) && (
                          <span className="stall-egg">
                            <GoldenEggIcon size={20} />
                          </span>
                        )}
                        {feather !== null && (
                          <span className="stall-feather">
                            <FeatherIcon on={feather} size={20} />
                          </span>
                        )}
                        <span className="stall-plate">
                          <span className="stall-title">{level.title}</span>
                          {(open || loved) && (
                            <span className="stall-marks">
                              {open && <Stars count={best?.stars ?? 0} size={14} />}
                              {loved && <HeartIcon on size={15} />}
                            </span>
                          )}
                        </span>
                      </button>
                      {shelf && (
                        <span className="stall-from" aria-hidden>
                          {place}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>
        <div className="barn-ground" aria-hidden />
      </div>

      <footer className="select-foot">
        <p>
          Every chapter is open from the start. Solving a level opens the next two in its chapter, so you can
          always skip one that has you stuck.
        </p>
      </footer>
    </main>
  );
}

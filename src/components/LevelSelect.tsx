import { useEffect, useRef } from 'react';
import { countFeathers, type Feathers } from '../game/feathers';
import { ITEMS, isEarned, nameInText, nextPrize, totalStars, unseenItems } from '../game/flock';
import { DIFFICULTIES, SECTIONS, sectionOf } from '../game/levels';
import { isUnlocked, type Progress } from '../game/storage';
import type { LevelDef } from '../game/types';
import { HenPicture, Mascot, useOutfit, withItem } from './Hen';
import { FeatherIcon, LockIcon, MusicIcon, SoundIcon, Star, Stars, WorkshopIcon } from './icons';
import { useMusic, useSound } from './useSound';

interface Props {
  levels: LevelDef[];
  progress: Progress;
  /** The levels whose extra challenge has been met. */
  feathers: Feathers;
  onPlay: (index: number) => void;
  onHenhouse: () => void;
  onWorkshop: () => void;
  /** Where the player just came back from (a level or one of the signs); it is scrolled into view and focused. */
  returnTo: number | 'henhouse' | 'workshop' | null;
}

/**
 * The level list is the front of a barn, with one floor per difficulty tier or chapter. Each level
 * is a stall, and the stall shows its state:
 *  - solved: the door is open and a hen looks out over it;
 *  - open:   a closed, cross-braced door waiting to be tried (the next one to play is outlined);
 *  - locked: a dark door with a padlock.
 */
export function LevelSelect({ levels, progress, feathers, onPlay, onHenhouse, onWorkshop, returnTo }: Props) {
  const earned = totalStars(progress, levels);
  const owned = ITEMS.filter((i) => isEarned(i, earned, levels)).length;
  const fresh = unseenItems(earned, levels);
  const next = nextPrize(earned, levels);
  const outfit = useOutfit();
  // The henhouse sign shows the newest prize, or else the shape of the one to play for.
  const onSign = fresh.at(-1) ?? next?.item;
  const firstOpen = levels.findIndex((l) => !progress[l.id]);
  const stalls = useRef<Array<HTMLButtonElement | null>>([]);
  const henhouse = useRef<HTMLButtonElement>(null);
  const workshop = useRef<HTMLButtonElement>(null);
  const [musicOn, toggleMusic] = useMusic();
  const [soundOn, toggleSound] = useSound();

  useEffect(() => {
    if (returnTo === null) return;
    const signs = { henhouse, workshop };
    const el = typeof returnTo === 'string' ? signs[returnTo].current : stalls.current[returnTo];
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [returnTo]);

  return (
    <main className="select">
      <div className="select-audio">
        <button
          className="btn"
          aria-pressed={musicOn}
          aria-label="Music"
          title={musicOn ? 'Music on' : 'Music off'}
          onClick={toggleMusic}
        >
          <MusicIcon on={musicOn} />
        </button>
        <button
          className="btn"
          aria-pressed={soundOn}
          aria-label="Sound and vibration"
          title={soundOn ? 'Sound on' : 'Sound off'}
          onClick={toggleSound}
        >
          <SoundIcon on={soundOn} />
        </button>
      </div>

      <div className="barn">
        <header className="barn-roof">
          <div className="barn-gable">
            <span className="loft">
              <Mascot />
            </span>
            <h1 className="wordmark">Chicken Scratch</h1>
            <p className="tally">
              <Star on size={16} />
              <span>
                {earned} of {levels.length * 3} stars
              </span>
            </p>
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
          <p className="lede">Draw a line. Let gravity do the rest.</p>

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

          <button className="henhouse-sign workshop-sign" ref={workshop} onClick={onWorkshop}>
            <WorkshopIcon />
            <span className="henhouse-sign-text">
              <strong>My levels</strong>
              <span>Build your own, and send them to friends</span>
            </span>
          </button>

          {SECTIONS.map((tier, rank) => {
            // Levels keep their place in the full list: that index is their number and their key for play.
            const entries = levels.map((level, i) => ({ level, i })).filter((e) => sectionOf(e.level) === tier.id);
            if (entries.length === 0) return null;
            const got = entries.reduce((n, e) => n + (progress[e.level.id]?.stars ?? 0), 0);
            return (
              <section className="tier" key={tier.id} aria-labelledby={`tier-${tier.id}`}>
                <header className="tier-head">
                  <h2 id={`tier-${tier.id}`}>
                    {rank < DIFFICULTIES.length && (
                      <span className="pips" aria-hidden>
                        {DIFFICULTIES.map((d, k) => (
                          <i key={d.id} className={k <= rank ? 'pip pip-on' : 'pip'} />
                        ))}
                      </span>
                    )}
                    {tier.label}
                  </h2>
                  <p className="tier-blurb">{tier.blurb}</p>
                  <p className="tier-tally">
                    <Star on size={14} />
                    {got} of {entries.length * 3}
                  </p>
                </header>

                <ol className="stalls">
                  {entries.map(({ level, i }) => {
                    const open = isUnlocked(i, levels, progress);
                    const best = progress[level.id];
                    // Like the challenge itself, its feather stays a secret until the level is solved.
                    const feather = best && level.bonus ? feathers.has(level.id) : null;
                    const state = best ? 'stall-done' : open ? 'stall-open' : 'stall-locked';
                    return (
                      <li key={level.id}>
                        <button
                          ref={(el) => {
                            stalls.current[i] = el;
                          }}
                          className={`stall ${state}${i === firstOpen ? ' stall-next' : ''}`}
                          disabled={!open}
                          onClick={() => onPlay(i)}
                          aria-label={
                            open
                              ? `Level ${i + 1}, ${level.title}, ${tier.label}${best ? `, ${best.stars} of 3 stars` : ''}${feather === null ? '' : feather ? ', feather earned' : ', feather still to earn'}`
                              : `Level ${i + 1}, ${tier.label}, locked. Solve an earlier ${tier.label} level to open it.`
                          }
                        >
                          <span className="stall-door">
                            {best && <Mascot />}
                            {!open && <LockIcon />}
                          </span>
                          <span className="stall-num">{i + 1}</span>
                          {feather !== null && (
                            <span className="stall-feather">
                              <FeatherIcon on={feather} size={20} />
                            </span>
                          )}
                          <span className="stall-plate">
                            <span className="stall-title">{level.title}</span>
                            {open && <Stars count={best?.stars ?? 0} size={14} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>
        <div className="barn-ground" aria-hidden />
      </div>

      <footer className="select-foot">
        <p>
          Every row is open from the start. Solving a level opens the next two in its row, so you can always
          skip one that has you stuck.
        </p>
      </footer>
    </main>
  );
}

import { useCallback, useEffect, useReducer, useRef } from 'react';
import { sfx } from '../../game/sound';
import type { Result, Status } from '../../game/types';
import type { Attempt } from '../../game/undo';
import { winFeats, type Mode } from '../../stickers/feats';
import { award } from '../../stickers/judge';
import { sitting } from '../../stickers/sitting';
import { nudgeStickers, tellStickers } from '../../stickers/store';
import { settle, sight } from '../../stickers/watch';

/** The stickers that each won attempt earned, for its card. It is there again after a replay. */
const cards = new WeakMap<Attempt, readonly string[]>();

/** On the card, a sticker comes after the stars and the fanfare (s). The stylesheet waits as long. */
const LANDS = 1.3;

/** An attempt is over, or about to be left: what it has earned is told in a note. */
function close(game: Attempt, mode: Mode): void {
  const done = settle(game, mode);
  if (done) tellStickers(award(done.feats, done.more));
}

/**
 * Watches a level being played for what stickers are for. Returns the stickers that the win on screen has earned, for its
 * card; where there is no card for them (`house`), and for whatever is earned without a win, they are told as a note.
 * `told` changes with every undo.
 */
export function useStickers(game: Attempt, result: Result | null, status: Status, told: string, custom?: { daily?: unknown; golf?: unknown; gauntlet?: unknown }): readonly string[] {
  const mode: Mode = !custom ? 'barn' : custom.daily ? 'daily' : custom.golf ? 'golf' : custom.gauntlet ? 'gauntlet' : 'custom';
  const house = mode === 'golf' || mode === 'gauntlet';
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  /** How often the player has gone back on this visit to the level. */
  const undos = useRef(0);
  const lastTold = useRef(told);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  // An attempt that carries on from an undo brings its past along, and that has been counted. Noted at first sight, before it moves on.
  sight(game);

  useEffect(() => {
    if (told === lastTold.current) return;
    lastTold.current = told;
    undos.current++;
  }, [told]);

  /** New ones go on the card of this win, `after` so many seconds, if there is such a card and the player is still looking at it. */
  const show = useCallback(
    (won: Attempt, news: string[], after = 0) => {
      if (news.length === 0) return;
      if (house || !here.current) return tellStickers(news);
      cards.set(won, [...(cards.get(won) ?? []), ...news]);
      sfx.sticker(after);
      redraw();
    },
    [house],
  );

  useEffect(() => {
    if (!result || game.playback || cards.has(game)) return;
    const done = settle(game, mode);
    const feats = mode === 'custom' ? [] : [...(done?.feats ?? []), ...winFeats(game, result, mode, undos.current), ...sitting.won(game.level, result.stars, mode)];
    cards.set(game, []);
    show(game, award(feats, done?.more), LANDS);
    // Whoever keeps score of this win may only save it once the screen has been told, and a sticker can rest on that.
    setTimeout(() => show(game, award()), 0);
  }, [game, result, mode, show]);

  // A win watched again: when the replay is over or put away, the card is back, and that is where the sticker for it goes.
  const watched = useRef(false);
  useEffect(() => {
    if (game.playback) watched.current = mode !== 'custom';
    else if (watched.current) {
      watched.current = false;
      show(game, award(['replay']));
    }
  }, [game, mode, show]);
  useEffect(
    () => () => {
      if (watched.current) nudgeStickers('replay');
    },
    [],
  );

  // A lost attempt is over, and one that is swapped for another, or left, will not be seen again.
  useEffect(() => {
    if (status === 'lost') close(game, mode);
  }, [game, status, mode]);
  useEffect(() => () => close(game, mode), [game, mode]);

  return (!house && cards.get(game)) || [];
}

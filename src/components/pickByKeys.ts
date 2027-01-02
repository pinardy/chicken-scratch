import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Overlay } from '../game/render/theme';
import { BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';

/*
 * Tools that work with a tap on the board (toolKit.tsx), by keyboard alone. With one in hand the arrow keys go from one thing that it
 * could work on to the next, and Enter does what a tap there would do. A tool joins in by saying what those things are (`choices`). One that
 * can be used anywhere on the board has an `aim` instead, which the arrows then move.
 *
 * Tab is left alone: it has to get people out of the board, to the buttons.
 */

/** Something that a tap could be meant for. */
export interface Choice {
  /** The same for the same thing every time, wherever it has got to: a piece, or some text. */
  key: unknown;
  /** What it is called, for a screen reader: "hen". */
  name: string;
  /** Where a tap is surely meant for it, and for nothing else. */
  at: Vec;
  /** Its middle, if that is elsewhere, and how far it reaches from there. */
  mid?: Vec;
  r: number;
}

/** What is needed of a tool. */
export interface Keyed {
  id: string;
  name: string;
  tap: (at: Vec) => void;
  aim?: (at: Vec | null) => void;
  choices?: () => Choice[];
  where?: (at: Vec) => string;
  keys?: string;
}

/** How far the arrow keys move an aim, and with Shift (metres): as for a piece that is put somewhere (usePlacing.ts). */
const STEP = 0.25;
const FINE_STEP = 0.05;
/** Where an aim is at first: over the middle of the board. */
const START: Vec = [BOARD_W / 2, 7];
/** How long the keys have to be still until it is said where an aim has got to (ms). */
const QUIET = 400;

type Arrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
const ARROWS: Record<Arrow, Vec> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const isArrow = (key: string): key is Arrow => key in ARROWS;

const num = (v: number) => String(Math.round(v * 10) / 10 + 0);
const placeOf = ([x, y]: Vec) => `${num(x)} across and ${num(y)} up`;
const midOf = ({ mid, at }: Choice): Vec => mid ?? at;

/**
 * The next one that way: Left and Right go through all of them from side to side, and Up and Down from top to bottom. So each can be got
 * to with either pair, and after the last one comes the first. With none to start from it is the first one from that side.
 */
export function nextChoice(all: readonly Choice[], from: unknown, arrow: Arrow): Choice | null {
  const axis = ARROWS[arrow][0] ? 0 : 1;
  const way = ARROWS[arrow][axis];
  const row = all.map((c, i) => ({ c, i })).sort((a, b) => midOf(a.c)[axis] - midOf(b.c)[axis] || midOf(a.c)[1 - axis] - midOf(b.c)[1 - axis] || a.i - b.i);
  if (!row.length) return null;
  const now = row.findIndex(({ c }) => c.key === from);
  return row[now < 0 ? (way > 0 ? 0 : row.length - 1) : (now + way + row.length) % row.length].c;
}

/** "Hay bale, 2 of 3, 7.6 across and 4.6 up". */
export function sayChoice(all: readonly Choice[], one: Choice): string {
  const alike = all.filter((c) => c.name === one.name);
  const which = alike.length > 1 ? `, ${alike.findIndex((c) => c.key === one.key) + 1} of ${alike.length}` : '';
  return `${one.name[0].toUpperCase()}${one.name.slice(1)}${which}, ${placeOf(midOf(one))}.`;
}

/** What a screen reader hears when a tool is taken in hand. */
const howTo = ({ name, choices, keys }: Keyed) =>
  `${name} in hand. The arrow keys ${keys ?? (choices ? 'go from one thing to the next, and Enter taps it' : 'move it, with Shift by a little, and Enter puts it there')}. Escape puts it away.`;

interface Options {
  /** What is in hand, if anything. */
  tool: Keyed | null;
  overlayRef: RefObject<Overlay>;
  /** Called before it is used, as for a tap. */
  onStart: () => void;
  /** On a board taller than the screen: bring this height into view. */
  show?: (y: number) => void;
}

/** One hook for all of the tools, as only one of them is in hand at a time (tools.tsx). Gives back what there is to say. */
export function usePickByKeys(game: Attempt, { tool, overlayRef, onStart, show }: Options): string {
  const [told, setTold] = useState('');
  /** What the arrows have got to, whichever it is, for as long as the tool is in hand. */
  const marked = useRef<{ key: unknown } | null>(null);
  const aimed = useRef<Vec | null>(null);
  /** The arrows were used after the focus last moved, so Enter is for the board and not for the button that has the focus. */
  const live = useRef(false);
  const quiet = useRef(0);
  const now = useRef({ game, tool, onStart, show });
  useEffect(() => {
    now.current = { game, tool, onStart, show };
  });

  const say = useCallback((news: string) => setTold((was) => (was === news ? `${news}\u00a0` : news)), []);

  const mark = useCallback(
    (one: Choice | null) => {
      marked.current = one && { key: one.key };
      // Found again each time it is painted, as it may be on the move.
      const find = () => now.current.tool?.choices?.().find((c) => c.key === one?.key);
      overlayRef.current.keyed = one
        ? () => {
            const c = find();
            return c ? { at: midOf(c), r: c.r } : null;
          }
        : undefined;
      if (one) now.current.show?.(midOf(one)[1]);
    },
    [overlayRef],
  );

  const id = tool?.id ?? null;
  useEffect(() => {
    if (!id) return setTold('');
    setTold(howTo(now.current.tool!));
    return () => {
      clearTimeout(quiet.current);
      mark(null);
      aimed.current = null;
      live.current = false;
    };
  }, [id, game, mark]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      const { tool: it, game: g, onStart: start, show: look } = now.current;
      const arrow = isArrow(e.key) ? e.key : null;
      if (!it || (!arrow && e.key !== 'Enter') || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select')) return;
      if (!arrow && !live.current && el?.closest('button, a')) return;
      if (!it.choices && !it.aim) return;
      // Ahead of everything else, as the arrows also tip boards and look around on tall ones, and Enter goes on to the next level.
      e.preventDefault();
      e.stopPropagation();

      if (!it.choices) {
        const at = aimed.current;
        if (!arrow) {
          if (e.repeat || !at) return;
          start();
          it.aim!(null);
          it.tap(at);
          // It may not have gone there. Then it is still in hand, and where it was.
          it.aim!(at);
          return;
        }
        live.current = true;
        const by = e.shiftKey ? FINE_STEP : STEP;
        const to: Vec = at ? [at[0] + ARROWS[arrow][0] * by, at[1] + ARROWS[arrow][1] * by] : START;
        const next: Vec = [Math.min(BOARD_W, Math.max(0, to[0])), Math.min(g.height, Math.max(0, to[1]))];
        aimed.current = next;
        it.aim!(next);
        look?.(next[1]);
        clearTimeout(quiet.current);
        quiet.current = window.setTimeout(() => say(it.where?.(next) ?? `${placeOf(next)}.`), QUIET);
        return;
      }

      const all = it.choices();
      if (arrow) {
        live.current = true;
        const next = nextChoice(all, marked.current?.key, arrow);
        mark(next);
        say(next ? sayChoice(all, next) : 'There is nothing for it just now.');
        return;
      }
      if (e.repeat) return;
      // With only one there is nothing to choose.
      const one = all.length === 1 ? all[0] : marked.current && all.find((c) => c.key === marked.current!.key);
      if (!one) return say(all.length ? 'Nothing is marked yet. The arrow keys go from one thing to the next.' : 'There is nothing for it just now.');
      start();
      it.tap(one.at);
    };
    const onFocus = () => {
      live.current = false;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('focusin', onFocus);
    };
  }, [id, mark, say]);

  return told;
}

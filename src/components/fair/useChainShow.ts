import { useEffect, useRef } from 'react';
import type { ChainGame } from '../../fair/chain/chainGame';
import { MEDALS, MEDAL_NAMES, medalsFor } from '../../fair/chain/medals';
import type { Hit } from '../../fair/chain/score';
import { lessMotion } from '../../game/motion';
import { FLOOR_BAND } from '../../game/render/theme';
import { sfx } from '../../game/sound';
import { BOARD_H, BOARD_W } from '../../game/types';
import { points } from './ChainCard';

/** Sounds come at most this often (ms), and no more numbers than this are up at a time, or it would all be one blur. */
const SOUND_GAP = 70;
const MOST_FLOATS = 24;
/** How long a number stays (ms). The animation in chain.css goes with it. */
const FLOAT_MS = 1100;

/**
 * The score as it is made: the count, the chain, a "+20" where it happened and a note that climbs with the chain. It goes
 * straight to the DOM, as there can be a dozen in one frame.
 */
export function useChainShow(game: ChainGame) {
  const scoreRef = useRef<HTMLElement>(null);
  const linksRef = useRef<HTMLElement>(null);
  /** The medal that is next. */
  const nextRef = useRef<HTMLElement>(null);
  const floatsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const floats = floatsRef.current!;
    const score = scoreRef.current!;
    const { hits } = game.score;
    let shown = 0;
    let heard = 0;
    let raf = 0;
    const count = () => {
      score.textContent = points(game.score.total);
      const n = game.score.longest?.n ?? 0;
      linksRef.current!.textContent = n ? `×${n}` : '0';
      const { total } = game.score;
      const medals = medalsFor(game.level.id, total);
      const next = MEDALS[game.level.id]?.[medals];
      nextRef.current!.textContent = next ? `${MEDAL_NAMES[medals]} at ${points(next)}` : medals ? 'Gold!' : '\u00a0';
    };
    count();
    const frame = (now: number) => {
      if (game.done && shown === hits.length) return;
      raf = requestAnimationFrame(frame);
      if (shown === hits.length) return;
      const fresh = hits.slice(shown);
      shown = hits.length;
      count();
      if (!lessMotion()) score.animate?.([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
      for (const hit of fresh) if (floats.childElementCount < MOST_FLOATS) floats.append(floating(hit));
      if (now - heard < SOUND_GAP) return;
      heard = now;
      const top = fresh.reduce((a, b) => (b.link.n > a.link.n ? b : a));
      sfx.link(top.link.n);
      const did = (verb: Hit['verb']) => fresh.some((h) => h.verb === verb);
      if (did('eaten')) sfx.peck();
      else if (did('startled')) sfx.cluck();
      else if (did('cracked')) sfx.crack();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      floats.replaceChildren();
    };
  }, [game]);

  return { scoreRef, linksRef, nextRef, floatsRef };
}

function floating({ at: [x, y], points: worth, link }: Hit): HTMLElement {
  const el = document.createElement('span');
  // Not over the edge, or half the number would be cut off.
  el.style.left = `${Math.min(92, Math.max(8, (100 * x) / BOARD_W))}%`;
  el.style.top = `${Math.min(97, Math.max(6, (100 * (BOARD_H - y)) / (BOARD_H + FLOOR_BAND)))}%`;
  el.style.setProperty('--n', `${link.n}`);
  el.textContent = `+${worth}`;
  setTimeout(() => el.remove(), FLOAT_MS);
  return el;
}

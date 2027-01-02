import { useEffect, useState } from 'react';
import '../styles/frost.css';
import { LASTS } from '../game/frost';
import { sfx } from '../game/sound';
import type { Rect, Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import type { Choice } from './pickByKeys';
import { ToolStat, useInHand, type HandTool, type Screen } from './toolKit';

/** The key that takes it in hand. */
const KEY = 'c';
/** In the heat of the moment people tap twice. Another tap on the same pond this soon (s) isn't meant to thaw it. */
const TWICE = 0.4;

/**
 * Frost, on levels that have it: taken in hand with its button or the C key, and a tap on a pond freezes it over. With a finger on the water
 * a line could be meant as well, as boats are drawn there, so there is no way without taking it in hand. A tap on the ice thaws it early.
 */
export function useFrost(game: Attempt, screen: Screen): HandTool {
  const total = game.level.frosts ?? 0;
  const frosts = game.frosts;
  const left = frosts?.left ?? 0;
  const frozen = (frosts?.sheets.length ?? 0) > 0;
  // It sets things going by itself, but where the board is held for the player it waits for that.
  const open = screen.status === 'running' || (screen.status === 'ready' && game.level.pins === undefined && !game.placing);
  // With none left there may still be ice to thaw.
  const usable = (left > 0 || frozen) && open && !game.playback;
  const [told, setTold] = useState('');
  const { on, toggle, drop } = useInHand(screen, 'frost', usable, total ? KEY : null);

  // The painter shows what it would work on.
  useEffect(() => {
    if (!frosts) return;
    frosts.aiming = on;
    return () => {
      frosts.aiming = false;
    };
  }, [frosts, on]);

  const tap = (at: Vec) => {
    const sheet = frosts?.sheetAt(at);
    if (sheet && LASTS - frosts!.leftOf(sheet) < TWICE) return;
    if (!game.frost(at)) {
      sfx.deny();
      return;
    }
    drop();
    const more = frosts?.left ?? 0;
    setTold(sheet ? 'It thaws.' : `Frozen over for ${LASTS} seconds. ${more ? `${more} left.` : 'That was the last frost.'}`);
  };

  const tool = { id: 'frost' as const, name: 'Frost', total, left, usable, on, toggle };
  const how = 'Tap a pond to freeze it over. Tap the ice to thaw it early.';
  return {
    ...tool,
    tap,
    choices: () =>
      frosts
        ? [...(left > 0 ? frosts.ponds.map((p) => pondOf(p, 'pond')) : []), ...frosts.sheets.map((s) => pondOf(s.rects, 'frozen pond'))]
        : [],
    note: frozen ? (left > 0 ? 'Tap a pond to freeze it, or the ice to thaw it.' : 'Tap the ice to thaw it.') : 'Tap the pond that is to freeze over.',
    told: total && screen.status === 'running' ? told : '',
    about: total ? describeFrost(total) : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={how} icon={(there) => <FlakeIcon left={there} />} />,
  };
}

/** A pond for the keys to get to. It is known by its leftmost water, which stays where it is when the water rises or freezes. */
function pondOf(rects: readonly Rect[], name: string): Choice {
  const r = [...rects].sort((a, b) => a.x - b.x || a.y - b.y)[0];
  const at: Vec = [r.x + r.w / 2, r.y + r.h / 2];
  return { key: `${r.x} ${r.y}`, name, at, r: Math.min(r.w, r.h) / 2 };
}

const FlakeIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'flake flake-left' : 'flake'}>
    <circle className="flake-ice" cx={10} cy={10} r={8.2} />
    <path d="M10 4.2v11.6M5 7.1l10 5.8M15 7.1L5 12.9M8.3 5.2L10 6.6l1.7-1.4M8.3 14.8l1.7-1.4 1.7 1.4" />
  </svg>
);

/** What a screen reader is told about it. */
const describeFrost = (times: number): string =>
  `You can freeze a pond over, ${times === 1 ? 'once' : `${times} times`}: take the frost with the C key and tap the water. For ${LASTS} seconds it is solid, slippery ice, and whatever is in the water is stuck. Then it thaws, and what stood on the ice falls in. Another tap on it thaws it early.`;

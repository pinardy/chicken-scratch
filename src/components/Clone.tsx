import { useEffect, useRef, useState } from 'react';
import { calledLoose } from '../game/called';
import { SIDES, describeClones, type Side, type Thing } from '../game/clones';
import { sfx } from '../game/sound';
import { middleOf, reachOf } from '../game/swap';
import { BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import type { Choice } from './pickByKeys';
import { ToolStat, useInHand, type HandTool, type Screen } from './toolKit';
import '../styles/clone.css';

/** The key that takes it in hand. */
const KEY = 'd';
/** A tap this near to something (pixels) is meant for it. Things may be on the move, and nothing else can be meant with this in hand. */
const NEAR = 40;
/** How long a sign stays that says why not (ms). */
const WHY_NOT = 2200;

const HOW = 'Tap the side where its double is to go.';

const NO = {
  alive: 'There is only one of those. Nothing alive can be doubled, nor can eggs.',
  single: 'There can only be one of that.',
  held: 'That hangs on to something. Only what is loose can be doubled.',
  burning: 'Not while it is on fire.',
  nothing: 'There is nothing there to double.',
  room: 'No room for a second one there.',
};

/** What the finger is on: the thing, which may be falling meanwhile, and how far from its middle the finger came down. */
interface Grip {
  thing: Thing;
  from: Vec;
  off: Vec;
  /** The finger has gone again. */
  lifted?: boolean;
}

/**
 * The double: taken in hand with its button or the D key, and then a tap on what there is to be two of. While the finger is down a pale
 * second one shows where it would be (render/clones.ts), and a slide of the finger chooses another side. It is there before the first shape
 * too, and sets nothing going. tools.tsx has the line that puts it on the screen.
 */
export function useClone(game: Attempt, screen: Screen): HandTool {
  const total = game.level.clones ?? 0;
  const left = game.clones?.left ?? 0;
  const usable = left > 0 && (screen.status === 'ready' || screen.status === 'running') && !game.playback;
  const [told, setTold] = useState('');
  const [sign, setSign] = useState<{ game: Attempt; text: string } | null>(null);
  const { on, toggle, drop } = useInHand(screen, 'clone', usable, total ? KEY : null);
  const grip = useRef<Grip | null>(null);
  const timer = useRef(0);

  // What there is to see of it on the board is the painter's, which looks at the game.
  useEffect(() => {
    const { clones } = game;
    if (!clones) return;
    clones.inHand = on;
    return () => {
      clones.inHand = false;
      clones.aim = null;
      grip.current = null;
    };
  }, [game, on]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const refuse = (why: keyof typeof NO) => {
    sfx.deny();
    setSign({ game, text: NO[why] });
    setTold((was) => (was === NO[why] ? `${NO[why]}\u00a0` : NO[why]));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSign(null), WHY_NOT);
  };

  const reach = () => (NEAR * BOARD_W) / (screen.boardRect.current?.width || 390);

  /** Which side the finger is on by now. */
  const sideAt = ({ thing, from, off }: Grip, at: Vec): Side => game.clones!.sideOf(thing, [off[0] + at[0] - from[0], off[1] + at[1] - from[1]]);

  const aim = (at: Vec | null) => {
    const { clones } = game;
    if (!clones) return;
    if (!at) {
      clones.aim = null;
      if (grip.current) grip.current.lifted = true;
      return;
    }
    if (!grip.current || grip.current.lifted) {
      grip.current = null;
      const met = clones.at(at, reach());
      if (!met || met.no) return;
      const [x, y] = middleOf(met.thing.body);
      grip.current = { thing: met.thing, from: at, off: [at[0] - x, at[1] - y] };
      setSign(null);
    }
    clones.aim = { thing: grip.current.thing, side: sideAt(grip.current, at) };
  };

  const tap = (at: Vec) => {
    const { clones } = game;
    // The keyboard taps with no finger on its way there.
    if (!grip.current) aim(at);
    const held = grip.current;
    if (clones) clones.aim = null;
    grip.current = null;
    if (!clones) return;
    if (!held) return refuse(clones.at(at, reach())?.no ?? 'nothing');
    const { thing } = held;
    const no = thing.body.isActive() ? clones.whyNot(thing) : 'nothing';
    if (no) return refuse(no);
    const side = sideAt(held, at);
    if (!clones.plan(thing, side).at) return refuse('room');
    if (!game.clone(clones.spotFor(thing, side) ?? at)) return refuse('room');
    drop();
    setSign(null);
    setTold(`Now there are two. ${clones.left ? `${clones.left} left.` : 'That was the last one.'}`);
  };

  const tool = { id: 'clone' as const, name: 'Double', total, left, usable, on, toggle };
  return {
    ...tool,
    tap,
    aim,
    choices: () => [...(game.clones?.candidates() ?? [])].flatMap((thing) => choicesFor(game, thing)),
    note: sign?.game === game ? sign.text : HOW,
    told: total && (screen.status === 'ready' || screen.status === 'running') ? told : '',
    about: total ? describeClones(total) : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={HOW} icon={(there) => <DoubleIcon left={there} />} />,
  };
}

const BESIDE: Record<Side, string> = { up: 'on top of', right: 'to the right of', left: 'to the left of', down: 'below' };
/** So that the keys find the same side of the same thing again. */
const keys = new WeakMap<object, Record<Side, symbol>>();

/** For the keyboard: every side of it where there is room for a second one, marked where that would be. */
function choicesFor(game: Attempt, thing: Thing): Choice[] {
  const { body, piece } = thing;
  if (!keys.has(body)) keys.set(body, { up: Symbol(), right: Symbol(), left: Symbol(), down: Symbol() });
  return SIDES.flatMap((side) => {
    const to = game.clones!.plan(thing, side).at;
    const at = game.clones!.spotFor(thing, side);
    if (!to || !at) return [];
    const [x, y] = middleOf(body);
    const from = body.getPosition();
    return [{ key: keys.get(body)![side], name: `${BESIDE[side]} the ${piece ? calledLoose(piece.def) : 'shape you drew'}`, at, mid: [x + to.x - from.x, y + to.y - from.y], r: reachOf(body) }];
  });
}

/** A bale, and another one behind it. */
const DoubleIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'doubler doubler-left' : 'doubler'}>
    <rect className="doubler-second" x={6.8} y={2.2} width={11} height={9} rx={2} />
    <rect className="doubler-first" x={2.2} y={8.2} width={11} height={9} rx={2} />
  </svg>
);

import { useCallback, useEffect, useReducer, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent } from 'react';
import '../../styles/editor.css';
import '../../styles/free.css';
import { CATALOG, kindOf, type Kind } from '../../editor/catalog';
import { pick } from '../../editor/handles';
import { keepOnBoard, remove, setPiece, shift, snap } from '../../editor/ops';
import { newId, saveLevel } from '../../editor/store';
import { FreeGame } from '../../free/freeGame';
import { SCENES } from '../../free/scenes';
import { loadBoard, saveBoard } from '../../free/store';
import { canTurn, dropIn, inwards, noRoomFor, putIn, resized, surprise, turned } from '../../free/toys';
import type { DrawnShape } from '../../game/engine';
import { INK_CHOICES, INK_IDS, isChain, isRope } from '../../game/inks';
import { FLOOR_BAND } from '../../game/render/theme';
import { sfx } from '../../game/sound';
import { BOARD_H, BOARD_W, type InkChoice, type LevelDef, type PieceDef, type Vec } from '../../game/types';
import { PlayIcon, TrashIcon, UndoIcon } from '../editor/icons';
import { BackIcon, RestartIcon } from '../icons';
import { InkPicker } from '../InkPicker';
import { inkForKey } from '../inkPots';
import { SettingsButton } from '../Settings';
import { useDrawingInput } from '../useDrawingInput';
import { useGameLoop } from '../useGameLoop';
import { BoardsSheet } from './BoardsSheet';
import { BiggerIcon, BoardsIcon, CloseIcon, HoldIcon, NoteIcon, SlowIcon, SmallerIcon, TurnIcon } from './icons';
import { Top } from './top';
import { ToyShelf } from './ToyShelf';

/** This many steps can be taken back. Each is a whole board that is kept. */
const DEPTH = 12;
/** A run of nudges is one step, unless there is a pause this long (ms) in it. */
const RUN = 900;
/** How far from a thing a press can be and still get hold of it (metres), and how far it can stray and still be a tap (pixels). */
const REACH = { touch: 0.18, mouse: 0.04 };
const SLACK = { touch: 8, mouse: 4 };
/** Where the water comes to when it is let in. */
const WATER = { x: 0, y: 0, w: BOARD_W, h: 3 };
const STORM = { every: 6 };
const DAY_NIGHT = { day: 8, night: 8 };
/** And the mud, which lies underneath if there are both. */
const MUD = { x: 0, y: 0, w: BOARD_W, h: 1.5 };
/** Where things fall up: the right-hand side, so that they can be put in there and taken out again. */
const UPSIDE = { x: 5.5, y: 1.5, w: 4.5, h: 9 };

interface Props {
  onBack: () => void;
  /** The board has been saved as a level of the player's own, to go on with in the level editor. */
  onLevel: (id: string) => void;
}

/** What is in the hand and off the board. A `fresh` piece came straight from the box. */
type InHand = { piece: PieceDef; level: LevelDef; at: Vec; fresh?: boolean } | { board: FreeGame; shape: DrawnShape; at: Vec };

interface Grab {
  pointer: number;
  /** The piece or line under the pointer. */
  sel: string;
  /** Where the press was, on the screen and on the board, and where the pointer is. */
  screen: Vec;
  from: Vec;
  at: Vec;
  slack: number;
  moved: boolean;
  /** Pulled along through the world, bumping into things. Otherwise it is lifted off the board once it moves. */
  pulled: boolean;
  hand: InHand | null;
}

const nothing = () => {};

export default function FreePlay({ onBack, onLevel }: Props) {
  const [game, setGame] = useState(() => FreeGame.from(loadBoard() ?? { level: SCENES[0].level, lines: [] }));
  const [ink, setInk] = useState<InkChoice>('normal');
  const [sel, setSel] = useState<string | null>(null);
  const [boards, setBoards] = useState(false);
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);
  const [spoken, setSpoken] = useState('');
  /** Time and undo live outside React. This has it look again. */
  const [, look] = useReducer((n: number) => n + 1, 0);
  const live = useRef(game);
  const past = useRef<FreeGame[]>([]);
  const lastTag = useRef<{ tag?: string; at: number }>({ at: 0 });
  const grab = useRef<Grab | null>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const top = useRef<Top | null>(null);
  const screen = useRef<HTMLElement>(null);
  const boardsButton = useRef<HTMLButtonElement>(null);

  const { stageRef, boardRef, matRef, liveRef, overlayRef, boardRect, hud, reset } = useGameLoop(game, nothing);

  const say = useCallback((text: string) => setNote({ text, n: Date.now() }), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3500);
    return () => clearTimeout(t);
  }, [note]);

  // ------------------------------------------------------------- one board after another

  /** Go on with another board. */
  const swap = useCallback(
    (next: FreeGame) => {
      const { current: held } = grab;
      live.current.letGo();
      live.current = next;
      if (held?.pulled) held.pulled = takeHold(next, held.sel, held.at);
      reset(next);
      setGame(next);
    },
    [reset],
  );

  const keep = useCallback((before: FreeGame, tag?: string) => {
    const now = performance.now();
    const sameRun = tag !== undefined && tag === lastTag.current.tag && now - lastTag.current.at < RUN;
    lastTag.current = { tag, at: now };
    if (sameRun) return;
    past.current.push(before);
    if (past.current.length > DEPTH) past.current.shift();
  }, []);

  /** The player has changed something, which can be taken back. */
  const act = useCallback(
    (next: FreeGame, tag?: string) => {
      keep(live.current, tag);
      swap(next);
      saveBoard(next.setup);
    },
    [keep, swap],
  );

  const change = useCallback((id: string, how: (p: PieceDef, level: LevelDef) => PieceDef, tag?: string) => {
    const now = live.current.board();
    const next = setPiece(now, id, (p) => how(p, now));
    act(live.current.changed({ now, next }), tag);
  }, [act]);

  useEffect(() => {
    game.inkPick = ink;
    // Rope takes a board that is ready for it, and so do elastic and clay.
    if (isChain(ink) && !game.ropes) swap(live.current.changed({ ...asIs(live.current), roped: true }));
  }, [game, ink, swap]);

  useEffect(() => {
    game.onNews = (what) => sfx[what]();
    // Not in the middle of a step.
    game.onFed = () =>
      queueMicrotask(() => {
        const next = live.current === game && game.fed();
        if (next) swap(next);
      });
    game.onDrawn = (before) => {
      keep(before);
      saveBoard(game.setup);
      look();
    };
  }, [game, keep, swap]);

  const undo = () => {
    // A line in progress is the last thing they did.
    if (live.current.stroke || live.current.pull) return live.current.cancelStroke();
    const before = grab.current ? undefined : past.current.pop();
    if (!before) return;
    lastTag.current = { at: 0 };
    before.cancelStroke();
    before.slow = live.current.slow;
    // Held still, so that the player gets to look before it all goes on.
    if (live.current.paused) before.hold();
    else {
      before.paused = false;
      before.waiting = before.status !== 'ready';
    }
    sfx.undo();
    swap(before);
    saveBoard(before.setup);
    setSpoken('Taken back. Time stands still.');
  };

  /** Everything back to where the player put it, lines and all, and off it goes again. */
  const again = () => {
    const next = FreeGame.from(live.current.setup);
    next.slow = live.current.slow;
    if (live.current.paused) next.hold();
    else next.go();
    act(next);
    setSpoken('Everything is back where you put it.');
  };

  /** Another board altogether. It waits until something is done with it. */
  const open = (level: LevelDef) => {
    const next = FreeGame.from({ level, lines: [] });
    next.slow = live.current.slow;
    next.paused = live.current.paused;
    keep(live.current);
    setSel(null);
    swap(next);
    saveBoard(next.setup);
  };

  const toggleTime = () => {
    if (live.current.still) {
      live.current.go();
      sfx.letGo();
    } else live.current.hold();
    look();
  };
  const toggleSlow = () => {
    live.current.slow = !live.current.slow;
    look();
  };

  // ------------------------------------------------------------------------------ toys

  const nameOf = (id: string): string => {
    const p = live.current.piece(id);
    const line = lineShape(live.current, id);
    return p ? CATALOG[kindOf(p.def)].label : line ? INK_CHOICES[line.ink].label : '';
  };

  const drop = (kind: Kind) => {
    const now = live.current.board();
    const made = dropIn(live.current, now, kind);
    if (!made) {
      sfx.deny();
      return say(noRoomFor(now, kind) ?? 'There is no room for that.');
    }
    const next = live.current.changed({ now, next: made.level });
    if (!next.paused) next.go();
    act(next);
    sfx.draw();
    setSel(null);
    setSpoken(`${CATALOG[kind].label} added.`);
  };

  /** There and back, with everything as it is. */
  const toTheMoon = () => {
    const now = live.current.board();
    act(live.current.changed({ now, next: { ...now, moon: now.moon ? undefined : true } }));
    say(now.moon ? 'Back on the farm. Everything has its weight again.' : 'On the moon everything falls slowly.');
  };

  const thunder = () => {
    const now = live.current.board();
    act(live.current.changed({ now, next: { ...now, storm: now.storm ? undefined : STORM } }));
    say(now.storm ? 'The storm has blown over.' : 'Lightning strikes whatever is highest.');
  };

  const sunAndMoon = () => {
    const now = live.current.board();
    act(live.current.changed({ now, next: { ...now, daynight: now.daynight ? undefined : DAY_NIGHT } }));
    say(now.daynight ? 'The sun stays up from now on.' : 'Fireflies glow by night, and flowers go by the sun.');
  };

  const water = () => {
    const now = live.current.board();
    const on = Boolean(now.water?.length);
    act(live.current.changed({ now, next: { ...now, water: on ? undefined : [WATER] } }));
    sfx.splash(on ? 0.3 : 1);
  };

  const mud = () => {
    const now = live.current.board();
    const on = Boolean(now.mud?.length);
    act(live.current.changed({ now, next: { ...now, mud: on ? undefined : [MUD] } }));
    sfx.splat(on ? 0.2 : 0.8);
  };

  const upside = () => {
    const now = live.current.board();
    const on = Boolean(now.upside?.length);
    act(live.current.changed({ now, next: { ...now, upside: on ? undefined : [UPSIDE] } }));
    say(on ? 'Everything falls down again.' : 'In the marked area everything falls up.');
  };

  const bin = (id: string) => {
    const name = nameOf(id);
    const { current: board } = live;
    const now = board.board();
    const without = lineShape(board, id);
    act(board.changed(without ? { now, next: now, without: [without] } : { now, next: remove(now, id).level }));
    sfx.unpin();
    setSel(null);
    setSpoken(`${name} gone.`);
  };

  const wipe = () => {
    act(live.current.changed({ ...asIs(live.current), without: [...live.current.drawn] }));
    setSel(null);
  };

  const makeLevel = () => {
    const id = newId();
    const { level } = live.current.setup;
    if (saveLevel({ id, level: { ...level, title: '' } })) onLevel(id);
    else {
      setBoards(false);
      say('That can’t be saved: the browser’s storage is full or switched off.');
    }
  };

  // --------------------------------------------------------------- what is on top of the board

  const queued = useRef(0);
  const paintHand = () => {
    queued.current ||= requestAnimationFrame(() => {
      queued.current = 0;
      const hand = grab.current?.hand;
      if (!hand || !topRef.current) return;
      top.current ??= new Top(topRef.current);
      if ('piece' in hand) top.current.piece(hand.level, hand.piece, hand.at);
      else top.current.shape(hand.board);
    });
  };

  // The outline goes along with what it is around.
  useEffect(() => {
    if (!sel || !topRef.current) return;
    top.current ??= new Top(topRef.current);
    const { current: paper } = top;
    let raf = 0;
    let was = '';
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (grab.current?.hand) return void (was = '');
      const piece = game.piece(sel);
      const line = lineShape(game, sel);
      if (!piece && !line) {
        if (grab.current?.sel !== sel) setSel(null);
        return;
      }
      const { x, y } = (piece ?? line!).body.getPosition();
      const now = `${x},${y},${(piece ?? line!).body.getAngle()},${topRef.current?.clientWidth}`;
      if (now === was && !line?.rope) return;
      was = now;
      if (piece) paper.around(game.setup.level, { ...piece.def, ...(piece.body.isStatic() ? {} : { x, y, angle: (piece.body.getAngle() * 180) / Math.PI }) });
      else paper.halo(game, line!);
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      if (!grab.current?.hand) paper.clear();
    };
  }, [sel, game]);

  // ------------------------------------------------------------------------------ hands

  const toWorld = (e: PointerEvent): Vec => {
    const r = (boardRect.current ??= liveRef.current!.getBoundingClientRect());
    return [((e.clientX - r.left) / r.width) * BOARD_W, BOARD_H - ((e.clientY - r.top) / r.height) * (BOARD_H + FLOOR_BAND)];
  };
  const overBox = (e: PointerEvent) => Boolean(document.elementFromPoint(e.clientX, e.clientY)?.closest('.tray'));
  const showBox = (on: boolean) => screen.current?.toggleAttribute('data-away', on);

  /** Take it off the board. The world goes on without it until it is put down again. */
  const lift = (g: Grab) => {
    const { current: board } = live;
    const now = board.board();
    const piece = now.pieces.find((p) => p.id === g.sel);
    const shape = lineShape(board, g.sel);
    keep(board);
    if (piece) {
      swap(board.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p !== piece) } }));
      g.hand = { piece, level: now, at: [piece.x, piece.y] };
    } else if (shape) {
      swap(board.changed({ now, next: now, without: [shape] }));
      const alone = board.justThis(shape);
      g.hand = { board: alone.game, shape: alone.shape, at: g.from };
    }
    sfx.pin();
  };

  const carry = (g: Grab, e: PointerEvent) => {
    const p = toWorld(e);
    const { hand } = g;
    if (!hand) return;
    if ('piece' in hand) {
      const x = hand.piece.x + p[0] - g.from[0];
      const y = hand.piece.y + p[1] - g.from[1];
      const s = snap({ ...hand.level, pieces: [...live.current.board().pieces, hand.piece] }, hand.piece.id, x, y);
      hand.at = [s.x, s.y];
    } else {
      FreeGame.shift(hand.shape, p[0] - hand.at[0], p[1] - hand.at[1]);
      hand.at = p;
    }
    showBox(overBox(e));
    paintHand();
  };

  /** Put down what is in the hand: on the board, or over the box of toys back into it. */
  const putDown = (g: Grab, away: boolean) => {
    const { hand } = g;
    g.hand = null;
    showBox(false);
    top.current?.clear();
    const { current: board } = live;
    const now = board.board();
    let next: FreeGame;
    if (!hand) return;
    if (away) {
      // What was wired up to it has to know that it isn't coming back.
      if (!('piece' in hand)) next = board.changed({ now, next: now });
      else {
        const before = { ...now, pieces: [...now.pieces, hand.piece] };
        next = board.changed({ now, next: remove(before, hand.piece.id).level });
      }
      sfx.unpin();
      setSel(null);
    } else if ('piece' in hand) {
      const put = shift(hand.piece, ...keepOnBoard(hand.piece, ...hand.at));
      const p = hand.fresh ? inwards(put) : put;
      next = board.changed({ now, next: { ...now, pieces: [...now.pieces, p] } });
      sfx.draw();
    } else {
      next = board.changed({ now, next: now, plus: { from: hand.board, shape: hand.shape } });
      sfx.draw();
    }
    swap(next);
    saveBoard(next.setup);
  };

  const drawing = useDrawingInput(game, { overlayRef, boardRect, onStart: nothing });
  /** A tap beside what was picked out only lets go of it. */
  const deselects = useRef(false);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (grab.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const at = toWorld(e);
    const kind = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const target = thingAt(game, at, REACH[kind]);
    // Rope and honey are begun on what they are to hold on to, so with those a press on a thing is the start of a line. So is one on a battery with copper.
    // And a slingshot is pulled by what lies in it. A tap there still picks that out.
    const pouch = (game.slings?.gripAt(at) ?? -1) >= 0;
    if (target && !holdsOn(ink) && !(ink === 'copper' && game.circuits?.conductsAt(at)) && !pouch) {
      e.currentTarget.setPointerCapture(e.pointerId);
      grab.current = {
        pointer: e.pointerId, sel: target, screen: [e.clientX, e.clientY], from: at, at, slack: SLACK[kind], moved: false,
        pulled: takeHold(game, target, at), hand: null,
      };
      return;
    }
    deselects.current = sel !== null;
    ropeTap.current = target === null ? null : { sel: target, screen: [e.clientX, e.clientY] };
    if (game.crowded && !pouch) {
      sfx.deny();
      return say(ink === 'elastic' ? 'That’s all the elastic there is. Tap one to take it away.' : ink === 'rope' ? 'That’s all the rope there is. Tap one to take it away.' : 'That’s a lot of lines. Tap one to take it away.');
    }
    drawing.onPointerDown(e);
  };
  const ropeTap = useRef<{ sel: string; screen: Vec } | null>(null);

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const { current: g } = grab;
    if (!g) {
      const far = ropeTap.current && Math.hypot(e.clientX - ropeTap.current.screen[0], e.clientY - ropeTap.current.screen[1]) > SLACK.touch;
      if (far) ropeTap.current = null;
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        const cursor = !holdsOn(ink) && thingAt(game, toWorld(e), REACH.mouse) ? 'grab' : 'crosshair';
        if (e.currentTarget.style.cursor !== cursor) e.currentTarget.style.cursor = cursor;
      }
      return drawing.onPointerMove(e);
    }
    if (g.pointer !== e.pointerId) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.screen[0], e.clientY - g.screen[1]) < g.slack) return;
      g.moved = true;
      if (g.pulled) keep(live.current.copy());
      else lift(g);
      look();
    }
    const p = toWorld(e);
    g.at = [Math.min(BOARD_W, Math.max(0, p[0])), Math.min(BOARD_H, Math.max(0, p[1]))];
    if (g.pulled) {
      live.current.drag(g.at);
      showBox(overBox(e));
    } else carry(g, e);
  };

  const onPointerEnd = (e: PointerEvent<HTMLCanvasElement>, commit: boolean) => {
    const { current: g } = grab;
    if (!g) {
      const tapped = ropeTap.current?.sel;
      ropeTap.current = null;
      if (tapped) {
        game.cancelStroke();
        if (commit) setSel(tapped);
      } else if (deselects.current) {
        if (game.stroke?.length === 1) game.cancelStroke();
        setSel(null);
      }
      deselects.current = false;
      return commit ? drawing.onPointerUp(e) : drawing.onPointerCancel(e);
    }
    if (g.pointer !== e.pointerId) return;
    const away = commit && g.moved && overBox(e);
    if (g.hand) putDown(g, away);
    grab.current = null;
    showBox(false);
    live.current.letGo();
    if (!g.moved && commit) {
      setSel(g.sel);
      live.current.poke(g.sel);
      setSpoken(`${nameOf(g.sel)} picked out.`);
    } else if (away && g.pulled) {
      // It has been noted how things were before it was taken.
      const { current: board } = live;
      const now = board.board();
      const without = lineShape(board, g.sel);
      const next = board.changed(without ? { now, next: now, without: [without] } : { now, next: remove(now, g.sel).level });
      sfx.unpin();
      swap(next);
      saveBoard(next.setup);
      setSel(null);
    }
  };

  // ---- a toy pulled straight out of the box
  const onTake = (kind: Kind, e: PointerEvent<HTMLElement>): boolean => {
    if (grab.current) return false;
    boardRect.current = null;
    const now = live.current.board();
    const made = putIn(now, kind, toWorld(e), live.current.setup.level);
    const piece = made?.level.pieces.find((p) => p.id === made.id);
    if (!made || !piece) {
      sfx.deny();
      say(noRoomFor(now, kind) ?? 'There is no room for that.');
      return false;
    }
    keep(live.current);
    // Whatever it was wired up to on the way in is wired up now.
    swap(live.current.changed({ now, next: { ...made.level, pieces: made.level.pieces.filter((p) => p !== piece) } }));
    setSel(null);
    // A finger hides what is under it, so there it hangs a little higher.
    const above = e.pointerType === 'mouse' ? 0 : 0.9;
    const at = toWorld(e);
    const def = shift(piece, at[0], at[1] + above);
    grab.current = { pointer: e.pointerId, sel: piece.id, screen: at, from: at, at, slack: 0, moved: true, pulled: false, hand: { piece: def, level: made.level, at: [def.x, def.y], fresh: true } };
    return true;
  };
  const onDrop = (e: PointerEvent<HTMLElement>, commit: boolean) => {
    const { current: g } = grab;
    if (!g) return;
    const away = !commit || overBox(e);
    putDown(g, away);
    grab.current = null;
    if (away) past.current.pop();
    else if (!live.current.paused) live.current.go();
    look();
  };

  // --------------------------------------------------------------------------- keyboard

  const nudge = (dx: number, dy: number) => {
    if (sel && live.current.piece(sel)) change(sel, (p) => shift(p, ...keepOnBoard(p, p.x + dx, p.y + dy)), `nudge ${sel}`);
  };
  const turn = (way: 1 | -1) => {
    const p = sel && live.current.piece(sel);
    if (sel && p && canTurn(p.def)) change(sel, (q) => turned(q, way), `turn ${sel}`);
  };
  const size = (way: 1 | -1) => {
    if (sel && live.current.piece(sel)) change(sel, (p) => resized(p, way), `size ${sel}`);
  };

  const shortcuts = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === (e.metaKey || e.ctrlKey ? 'z' : 'u') && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      return undo();
    }
    if (e.metaKey || e.ctrlKey || e.altKey || grab.current) return;
    const el = e.target instanceof Element ? e.target : null;
    const onButton = el?.closest('button') != null;
    const by = e.shiftKey ? 0.5 : 0.1;
    if (key === ' ' && !onButton) toggleTime();
    else if (key === 'r') again();
    else if (key === 's') toggleSlow();
    // The keys of the eleventh and twelfth inks make a toy that is picked smaller or bigger.
    else if (inkForKey(key, INK_IDS) && !(sel && '-=[]'.includes(key))) setInk(inkForKey(key, INK_IDS)!);
    else if (key === 'escape') sel ? setSel(null) : onBack();
    else if (!sel || el?.matches('input')) return;
    else if (key === 'arrowleft') nudge(-by, 0);
    else if (key === 'arrowright') nudge(by, 0);
    else if (key === 'arrowup') nudge(0, by);
    else if (key === 'arrowdown') nudge(0, -by);
    else if (key === '[') turn(1);
    else if (key === ']') turn(-1);
    else if (key === '+' || key === '=') size(1);
    else if (key === '-') size(-1);
    else if (key === 'delete' || key === 'backspace') bin(sel);
    else return;
    e.preventDefault();
  };
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** On the board, Tab goes from thing to thing, and off the end of the list to the next control. */
  const onBoardKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const all = [...game.board().pieces.map((p) => p.id), ...[...game.lineOf].flatMap(([d, l]) => (d.gone ? [] : l.id))];
    const i = sel ? all.indexOf(sel) + (e.shiftKey ? -1 : 1) : e.shiftKey ? -1 : 0;
    if (i < 0 || i >= all.length) return;
    e.preventDefault();
    setSel(all[i]);
    setSpoken(`${nameOf(all[i])}, ${i + 1} of ${all.length}`);
  };

  // ------------------------------------------------------------------------------ screen

  const { still } = game;
  const picked = sel ? game.piece(sel) : undefined;
  const now = game.board();
  const empty = now.pieces.length === 0 && hud.shapes === 0;
  let words: string | null = null;
  if (note) words = note.text;
  else if (sel) words = null;
  else if (empty) words = 'Tap a toy to drop it in. Draw wherever you like.';
  else if (game.paused) words = 'Time stands still. Set things up, then press Play.';
  else if (still) words = hud.waiting ? 'Held still. Press Play, or just carry on.' : 'Drop in a toy, draw a line, or press Play. Drag things about, or throw them.';
  const button = (label: string, title: string, icon: React.ReactNode, onClick: () => void, more: object = {}) => (
    <button type="button" className="btn btn-icon" aria-label={label} title={title} onClick={onClick} {...more}>
      {icon}
    </button>
  );
  return (
    <main className="edit free" ref={screen}>
      <header className="edit-bar free-bar">
        <button type="button" className="btn btn-quiet btn-back" onClick={onBack} aria-label="Levels" title="Levels (Esc)">
          <BackIcon />
        </button>
        <h1 className="edit-title">Free play</h1>
        {button('Undo', 'Undo (U)', <UndoIcon />, undo, { 'aria-disabled': past.current.length === 0 })}
        {button('Again', 'Again: everything goes back to where you put it (R)', <RestartIcon />, again)}
        {still
          ? button('Play', 'Play (Space)', <PlayIcon />, toggleTime, { className: 'btn btn-icon btn-primary' })
          : button('Hold still', 'Hold everything still (Space)', <HoldIcon />, toggleTime)}
        {button('Slow motion', 'Slow motion (S)', <SlowIcon />, toggleSlow, { 'aria-pressed': game.slow, className: `btn btn-icon${game.slow ? ' btn-on' : ''}` })}
        {button('Boards', 'Boards', <BoardsIcon />, () => setBoards(true), { ref: boardsButton, 'aria-haspopup': 'dialog' })}
        <SettingsButton />
      </header>

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <canvas ref={matRef} className="board-layer" aria-hidden />
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            tabIndex={0}
            role="application"
            aria-roledescription="play board"
            aria-label="The yard. Draw with a finger or the mouse, and drag things about. Tab goes through the things in it, arrow keys move one, square brackets turn it or give a bell another note, plus and minus change its size, Delete takes it away. Space holds everything still."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => onPointerEnd(e, true)}
            onPointerCancel={(e) => onPointerEnd(e, false)}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={onBoardKey}
          />
          <canvas ref={topRef} className="board-layer free-top" aria-hidden />
          {sel && (
            <div className="picked" role="toolbar" aria-label={nameOf(sel)}>
              {picked && canTurn(picked.def) && (
                <>
                  {picked.def.bell ? button('Lower note', 'Lower note ([)', <NoteIcon way={1} />, () => turn(1)) : button('Turn left', 'Turn left ([)', <TurnIcon way={1} />, () => turn(1))}
                  {picked.def.bell ? button('Higher note', 'Higher note (])', <NoteIcon way={-1} />, () => turn(-1)) : button('Turn right', 'Turn right (])', <TurnIcon way={-1} />, () => turn(-1))}
                </>
              )}
              {picked && (
                <>
                  {button('Smaller', 'Smaller (-)', <SmallerIcon />, () => size(-1))}
                  {button('Bigger', 'Bigger (+)', <BiggerIcon />, () => size(1))}
                </>
              )}
              {button('Take it away', 'Take it away (Delete)', <TrashIcon />, () => bin(sel))}
              {button('Done', 'Done (Esc)', <CloseIcon />, () => setSel(null))}
            </div>
          )}
          {words && <p className="board-note board-note-info">{words}</p>}
        </div>
      </section>

      <section className="tray free-tray" aria-label="Toys and ink">
        <div className="free-inks">
          <InkPicker inks={INK_IDS} picked={ink} onPick={setInk} disabled={false} />
        </div>
        <div className="tray-body">
          <ToyShelf isOut={(kind) => noRoomFor(now, kind) !== null} water={Boolean(now.water?.length)} onTap={drop} onWater={water} mud={Boolean(now.mud?.length)} onMud={mud} upside={Boolean(now.upside?.length)} onUpside={upside} onTake={onTake} onCarry={(e) => grab.current && carry(grab.current, e)} onDrop={onDrop} />
        </div>
        <p className="free-away" aria-hidden>
          Back in the box
        </p>
      </section>

      <p className="hidden-text" aria-live="polite">
        {note?.text ?? spoken}
      </p>
      {boards && (
        <BoardsSheet
          from={boardsButton}
          board={liveRef}
          lines={hud.shapes > 0}
          pieces={now.pieces.length > 0}
          moon={Boolean(now.moon)}
          storm={Boolean(now.storm)}
          daynight={Boolean(now.daynight)}
          onScene={open}
          onSurprise={() => open(surprise())}
          onWipe={wipe}
          onMoon={toTheMoon}
          onStorm={thunder}
          onDayNight={sunAndMoon}
          onLevel={makeLevel}
          onClose={() => setBoards(false)}
        />
      )}
    </main>
  );
}

const holdsOn = (ink: InkChoice) => isRope(ink) || ink === 'honey';

const lineShape = (game: FreeGame, id: string): DrawnShape | undefined => {
  for (const [shape, line] of game.lineOf) if (line.id === id && !shape.gone) return shape;
  return undefined;
};

const asIs = (game: FreeGame) => {
  const now = game.board();
  return { now, next: now };
};

/** What a press at p is on, if anything. Something small in front of something big comes first. */
function thingAt(game: FreeGame, p: Vec, reach: number): string | null {
  const named = (d: DrawnShape | null) => (d && game.lineOf.get(d)?.id) ?? null;
  const pieces = (slop: number) => pick({ ...game.board(), water: undefined, mud: undefined, upside: undefined, zones: undefined, noDraw: undefined }, p, slop)[0] ?? null;
  return named(game.shapeAt(p, 0)) ?? pieces(0) ?? named(game.shapeAt(p, reach)) ?? pieces(reach);
}

/** Have a loose thing follow the pointer through the world. False if it has to be lifted off the board instead. */
function takeHold(game: FreeGame, sel: string, p: Vec): boolean {
  const shape = lineShape(game, sel);
  const body = shape ? FreeGame.partAt(shape, p) : game.piece(sel)?.body;
  return body !== undefined && game.grab(body, p);
}

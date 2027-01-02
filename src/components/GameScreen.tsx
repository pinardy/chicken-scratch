import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { describeBeams } from '../game/beams';
import { describeBees } from '../game/bees';
import { describeBells } from '../game/bells';
import { describeDominoes, isRowGoal } from '../game/dominoes';
import { describeBelts } from '../game/belts';
import { describeDrops } from '../game/drops';
import { describeBurrows } from '../game/burrows';
import { describeCarts } from '../game/carts';
import { describeCircuits } from '../game/circuits';
import { cheerFor, type Cheer } from '../game/cheer';
import { safeDrop } from '../game/eggs';
import type { Game } from '../game/engine';
import type { Reward } from '../game/flock';
import { describeBreakables } from '../game/crates';
import { describeFires } from '../game/fire';
import { describeFlood, warnOfFlood } from '../game/flood';
import { describeDayNight, warnOfNight } from '../game/daynight';
import { describeStorm, warnOfStorm } from '../game/storm';
import { describeHatching } from '../game/hatching';
import { describeSilos, readGrain } from '../game/grain';
import { describeGates } from '../game/gates';
import { describeGears } from '../game/gears';
import { describeNight } from '../game/lights';
import { describeJelly } from '../game/jelly';
import { describeIce } from '../game/melt';
import { describeLifts } from '../game/lifts';
import { describeScales, readScales } from '../game/scales';
import { describeAirships } from '../game/hotair';
import { describeMills } from '../game/mills';
import { describeOneways } from '../game/oneway';
import { describePaint } from '../game/paint';
import { describeTurnstiles } from '../game/turnstile';
import { describeRockets } from '../game/rockets';
import { describeMirror } from '../game/mirror';
import { describeBubbles } from '../game/bubbles';
import { describeBellows } from '../game/bellows';
import { describeWalkers } from '../game/walkers';
import { describeWhirls } from '../game/whirl';
import { describeWhistle } from '../game/whistle';
import { describeGeysers } from '../game/geyser';
import { describeCannons } from '../game/cannon';
import { describeMoles } from '../game/mole';
import { describeMoon, gravityOf } from '../game/moon';
import { describePigs } from '../game/pig';
import { describeHerd } from '../game/herd';
import { describeHush } from '../game/hush';
import { describeKeys } from '../game/keys';
import { describePlacing, placedAs, placingNote } from '../game/placing';
import { describePlanets } from '../game/planets';
import { describePopcorn } from '../game/popcorn';
import { describeCans } from '../game/cans';
import { describeVines } from '../game/vines';
import { describeCrows } from '../game/crow';
import { describeGoats } from '../game/goat';
import { describeSlings } from '../game/sling';
import { describeKnife } from '../game/knife';
import { describeSnips } from '../game/snips';
import { describeStamps } from '../game/stamps';
import { describeTilt } from '../game/tilt';
import { describeTractors } from '../game/tractor';
import { describeMud } from '../game/mud';
import { describeMushrooms } from '../game/mushrooms';
import { describeSnow } from '../game/snow';
import { describeFog } from '../game/fog';
import { describeFoxes } from '../game/foxes';
import { describeGliders } from '../game/glider';
import { INK_CHOICES, isRope } from '../game/inks';
import { SECTIONS, sectionOf } from '../game/levels';
import { inkLook } from '../game/render/theme';
import { describeUpside } from '../game/upside';
import { describeEcho } from '../game/echo';
import { LASTS } from '../game/vanish';
import { sfx } from '../game/sound';
import type { Best } from '../game/storage';
import { BOARD_H, type InkChoice, type LevelDef, type Result } from '../game/types';
import { Attempt } from '../game/undo';
import { describeZip } from '../game/zip';
import { UndoIcon } from './editor/icons';
import { BonusLine } from './Bonus';
import { BossPlaque, BossTag } from './Boss';
import { Confetti, useCheering } from './Confetti';
import { DominoCount } from './DominoCount';
import { EraserStat, eraserNote, useEraser } from './Eraser';
import { FogExtra, FogTold, fogNote, useSingleLook } from './Fog';
import { KNIFE_NOTE, KnifeStat, useKnife } from './Knife';
import { FastForwardButton, useFastForward } from './FastForward';
import { HeartButton } from './Heart';
import { HintNote } from './HintNote';
import { InkChip } from './InkChip';
import { InkGauge } from './InkGauge';
import { InkPicker } from './InkPicker';
import { inkForKey } from './inkPots';
import { BackIcon, HintIcon, LetGoIcon, ReplayIcon, RestartIcon, Star, Stars } from './icons';
import { LostSheet, ResultSheet } from './ResultSheet';
import { PinStat } from './PinStat';
import { RemixButton } from './Remix';
import { ReplayNote } from './ReplayNote';
import { SettingsButton } from './Settings';
import { ShareWin } from './ShareWin';
import { StampTray, stampNote } from './StampTray';
import { useStats } from './stats/useStats';
import { StickerRow } from './stickers/StickerRow';
import { useStickers } from './stickers/useStickers';
import { TallControls, useFlagNote } from './Tall';
import { TiltControls, useTilt } from './TiltControls';
import { TuneStrip } from './Tune';
import { useDrawingInput } from './useDrawingInput';
import { useGameLoop } from './useGameLoop';
import { useHint } from './useHint';
import { usePlacing } from './usePlacing';
import { useLookAround } from './useLookAround';
import { useNoteSpot } from './useNoteSpot';
import { useRace } from './race/useRace';
import { ownAttempt, useReplay } from './useReplay';
import { useStamps } from './useStamps';
import { UNDO_LABEL, useUndo } from './useUndo';
import { WHISTLE_NOTE, WhistleStat, useWhistle } from './Whistle';
import { PenPicker, usePens } from './PenPicker';
import { aboutParts, introOfParts } from './partNotes';
import { useTools } from './tools';

/** What sets the daily puzzle apart: its date and twist, and what the win card says about the days. */
interface Daily {
  date: string;
  twist: string;
  note: ReactNode;
}

/** Ink golf: ink is what counts, going back has a price, and a hole has readouts and a win card of its own. */
export interface GolfRules {
  /** In place of the shapes, time and stars. `spent` goes on what shows the ink (see spentWriter in Bonus.tsx). */
  stats: (spent: Ref<HTMLSpanElement>, pinsLeft: number, more: { time: Ref<HTMLElement>; eraser: ReactNode }) => ReactNode;
  /** In place of the win card. */
  card: (win: { extras: ReactNode; cheering: boolean; restart: () => void }) => ReactNode;
  cheer: Cheer;
  /** What undoing or starting again costs, in words, if it does. */
  price?: string;
  /** Once the hen is in, that is that: no starting again. */
  final: boolean;
  /** Whether a hint may show where to draw. */
  shows: boolean;
  /** There is ink on the board. */
  onBegin: () => void;
  /** Something was taken back, all of it if nothing is `left`. */
  onGoBack: (left: boolean) => void;
}

/** The gauntlet: one pot of ink and a few lives for several levels in a row, so nothing can be taken back. */
export interface GauntletRules extends Pick<GolfRules, 'stats' | 'card' | 'cheer'> {
  /** What the pot held when the run began, in metres. The level's `inkLimit` is what was left of it when the attempt did. Left out where each level has its own ink. */
  pot?: number;
  /** The player has done something, or that attempt was lost. */
  onMove: (attempt: Attempt) => void;
  /** They want to start over: the level to do that with, or null if that is not on. */
  onAgain: (attempt: Attempt) => LevelDef | null;
  /** What starting over costs once there is something on the board, in words, and whether the run is over then. */
  price: string;
  last: boolean;
  /** In place of the card for a lost attempt. `toFlag` where there is a flag to go on from. */
  lost: (message: string, restart: () => void, toFlag?: () => void) => ReactNode;
  /** What to suggest once the board has gone still without a win. */
  settled: (game: Attempt) => string;
  /** The boss rush: nothing is hinted at, and a tall board's flags can be gone back to. `onFlag` gets the attempt that was given up for it. */
  noHint?: boolean;
  onFlag?: (attempt: Attempt) => void;
}

interface Props {
  level: LevelDef;
  /** Its place among the built-in levels. */
  number?: number;
  /** For a level that isn't one of those: what to call it, where its back button leads, and the link to it. */
  custom?: { label: string; back: string; link?: () => string; daily?: Daily; golf?: GolfRules; gauntlet?: GauntletRules };
  /** On the journey: what to call this stop, the leg it is on, and what the win card says about the way ahead. */
  journey?: { label: ReactNode; leg: string; note: ReactNode; /** A leg is done now. */ milestone: boolean };
  best?: Best;
  /** Whether the player has the feather for this level's extra challenge. */
  feather?: boolean;
  onBack: () => void;
  onSolved: (levelId: string, result: Result, game: Game) => void;
  onNext?: () => void;
  /** The way to the levels before and after it, for the top bar. */
  nav?: ReactNode;
  /** What the latest solve added to the hen collection, if it earned any new stars. */
  reward: Reward | null;
  /** For built-in levels: a copy of this one is among the player's own now, to be opened in the editor. */
  onRemix?: (id: string) => void;
}

/** What to do next while a pin level is held still. */
function pinNote(level: LevelDef, shapes: number, pinsLeft: number, loaded: boolean): string {
  if (shapes === 0) return level.intro ?? 'Everything stays put until you let go. Draw a shape first.';
  // Rope holds things together by itself, so a pin may well not be needed.
  if (pinsLeft === level.pins && level.inks?.some(isRope)) return 'Tap a shape to pin it, or press Let\u00a0go.';
  if (pinsLeft === level.pins) return 'Now tap your shape where you want to pin it.';
  if (pinsLeft > 0) return 'Add another pin, or press Let\u00a0go. Tapping a pin takes it out.';
  if (loaded) return 'Ready? Pull the slingshot. Tapping a pin takes it out.';
  return 'Ready? Press Let\u00a0go. Tapping a pin takes it out.';
}

/** From this many letters on, the task is written smaller where the sign stands beside the board. */
const LONG_GOAL = 50;

/** What to suggest once the board has gone still without a win. */
function settledNote({ inkOut, drawn, eraser, knife, slings, flags }: Game, canGoToFlag: boolean, price?: string): string {
  if (slings?.loaded) return `Everything has settled. Pull the slingshot, ${inkOut ? '' : 'draw another shape, '}undo or restart.`;
  if (flags?.reached && !inkOut) {
    return canGoToFlag ? 'Everything has settled. Draw another shape, undo the last, or go back to the flag.' : 'So far, so good. Look around for what comes next, then draw.';
  }
  if (price) return `Everything has settled. Draw another shape, or go back: undo and restart cost ${price} each.`;
  if (knife?.left && drawn.some((d) => !d.gone)) return `Everything has settled. Cut through something, ${inkOut ? '' : 'draw another shape, '}undo or restart.`;
  if (eraser?.left && drawn.some((d) => !d.gone)) return `Everything has settled. Tap a shape to rub it out, ${inkOut ? '' : 'draw another, '}undo the last, or restart.`;
  if (inkOut) return 'Out of ink. Undo a shape to get its ink back, or restart.';
  return 'Everything has settled. Draw another shape, undo the last, or restart.';
}

export default function GameScreen({ level, number, custom, journey, best, feather = false, onBack, onSolved, onNext, nav, reward, onRemix }: Props) {
  // One per attempt. Undoing swaps in another one, as it was a moment earlier.
  const [game, setGame] = useState(() => new Attempt(level));

  const { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, spentRef, overlayRef, fastRef, straightRef, boardRect, cameraRef, view, hud, result, reset } =
    useGameLoop(game, onSolved);
  /** The record to beat, as it stood when this attempt began. */
  const bestAtStart = useRef(best);
  const featherAtStart = useRef(feather);

  // ---- levels with a choice of inks
  const { inks } = game;
  const [ink, setInk] = useState<InkChoice>(inks[0]);
  useEffect(() => {
    game.inkPick = ink;
  }, [game, ink]);
  // ---- and of pens
  const pens = usePens(game);
  const followPen = pens.follow;

  const golf = custom?.golf;
  const { onGoBack, onBegin } = golf ?? {};
  const final = golf?.final ?? custom?.gauntlet !== undefined;
  const inkDown = hud.shapes > 0 && !hud.waiting && hud.status !== 'won' && !game.playback;
  useEffect(() => {
    if (inkDown) onBegin?.();
  }, [inkDown, onBegin]);

  const gauntlet = custom?.gauntlet;
  const house = golf ?? gauntlet;
  const { onMove, onAgain, onFlag } = gauntlet ?? {};
  useEffect(() => {
    if (!game.playback) onMove?.(game);
  }, [game, hud.status, hud.shapes, hud.pins, hud.rubs, hud.shots, hud.acts, hud.placed, onMove]);

  const restart = useCallback(() => {
    if (final && ownAttempt(game).status === 'won') return;
    const again = onAgain ? onAgain(game) : level;
    if (!again) return;
    if (game.drawn.length && ownAttempt(game).status !== 'won') onGoBack?.(false);
    // A retry usually repeats the plan, so it opens with the ink this attempt began with.
    setInk((picked) => ownAttempt(game).shapes[0]?.ink ?? picked);
    bestAtStart.current = best;
    featherAtStart.current = feather;
    const fresh = new Attempt(again);
    reset(fresh);
    setGame(fresh);
  }, [game, level, best, feather, reset, final, onGoBack, onAgain]);

  const { undo, last, toFlag, canGoToFlag, told, rewinding } = useUndo(
    game,
    `${hud.status} ${hud.shapes} ${hud.pins} ${hud.rubs} ${hud.shots} ${hud.acts} ${hud.placed} ${hud.flags}`,
    useCallback(
      (next: Attempt, flag: boolean) => {
        setInk(next.inkPick);
        followPen(next);
        if (flag) cameraRef.current?.release();
        if (flag) onFlag?.(game);
        onGoBack?.(next.drawn.length > 0);
        reset(next, true);
        setGame(next);
      },
      [game, reset, cameraRef, onGoBack, onFlag, followPen],
    ),
    gauntlet ? (onFlag ? 'undo' : true) : false,
  );
  const stickers = useStickers(game, result, hud.status, told, custom);
  useStats(game, hud.status, told, custom);

  const hint = useHint(game, {
    shapes: hud.shapes + hud.shots,
    pins: hud.pins,
    rubs: hud.rubs,
    tips: hud.tips,
    acts: hud.acts,
    placed: hud.placed,
    loaded: hud.loaded,
    flags: hud.flags,
    settled: hud.settled,
    overlayRef,
    cameraRef,
    low: view.low,
    known: !custom || custom.daily !== undefined || golf?.shows === true,
    restart,
    toFlag,
  });

  // ---- time: a win shown again, and hurrying things along
  const replay = useReplay(
    game,
    hud.status,
    useCallback(
      (next: Attempt) => {
        reset(next);
        setGame(next);
      },
      [reset],
    ),
  );
  const goingOn = replay.playing ? hud.status !== 'won' : hud.status === 'running' && !hud.waiting && (!hud.settled || game.restless);
  const fast = useFastForward(game, goingOn, fastRef);
  const race = useRace(game, { kept: !custom, fresh: hud.status === 'ready' && hud.shapes === 0 && hud.acts === 0, result, overlayRef, low: view.low });

  // ---- pin levels: the board is held still until the player lets go
  const pinsLeft = (level.pins ?? 0) - hud.pins;
  const held = !replay.playing && (level.pins !== undefined || game.placing !== null) && (hud.status === 'ready' || hud.waiting);
  const letGo = useCallback(() => {
    if (game.start()) sfx.letGo();
  }, [game]);

  const eraser = useEraser(game, hud);
  const knife = useKnife(game, hud, eraser);
  const whistle = useWhistle(game, { status: hud.status, overlayRef, boardRect, busy: held, tool: eraser.on ? eraser : knife.on ? knife : null });
  // The hop, the swap, frost, the scarecrow and so on: tools.tsx has the list.
  const tools = useTools(game, { status: hud.status, overlayRef, boardRect, older: [eraser, knife, whistle], show: (y) => cameraRef.current?.show(game, y, y) });

  // ---- boards taller than the screen
  const tall = game.height > BOARD_H;
  const look = useLookAround(game, tall, cameraRef, boardRef);
  const flagNote = useFlagNote(game, hud.flags);

  const lost = hud.status === 'lost';
  const over = lost || result !== null || replay.playing;

  // ---- boards that can be tipped
  const tilt = useTilt(game, {
    over,
    // What is held still only on account of an undo goes on, or there would be nothing to see.
    onTouch: () => {
      if (game.waiting && !held) letGo();
      hint.hush();
    },
  });
  useEffect(() => {
    // A phone that is tipped turns the picture by itself.
    straightRef.current = tilt.device.on;
  }, [straightRef, tilt.device.on]);

  // ---- keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === (e.metaKey || e.ctrlKey ? 'z' : 'u') && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A focused button keeps Space and Enter for itself, or one press would do two things.
      const onButton = e.target instanceof Element && e.target.closest('button') !== null;
      if (e.key === ' ' && !onButton) {
        e.preventDefault();
        letGo();
      } else if ((e.key === 'g' || e.key === 'G') && game.flags) toFlag();
      else if (e.key === 'r' || e.key === 'R') restart();
      else if ((e.key === 'h' || e.key === 'H') && !gauntlet?.noHint) hint.ask();
      else if (!over && inkForKey(e.key, inks)) setInk(inkForKey(e.key, inks)!);
      else if (e.key === 'Escape' && eraser.on) eraser.toggle();
      else if (e.key === 'Escape' && knife.on) knife.toggle();
      else if (e.key === 'Escape' && whistle.on) whistle.toggle();
      else if (e.key === 'Escape' && tools.on) tools.drop();
      else if (e.key === 'Escape' && hint.on && !over) hint.close();
      else if (e.key === 'Escape') {
        // Going back may bring up a question, and the same press would close that again.
        e.preventDefault();
        onBack();
      } else if (e.key === 'Enter' && !onButton && result && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, restart, undo, toFlag, onBack, onNext, result, letGo, inks, over, hint, eraser, knife, whistle, tools, gauntlet?.noHint]);

  // Once the player has read the hint and started drawing, get it out of the way.
  const onStart = () => {
    hint.hush();
    fast.throttle.off();
  };
  const drawing = useDrawingInput(game, {
    overlayRef,
    boardRect,
    onStart,
    erasing: eraser.on,
    onRub: eraser.rubbed,
    cutting: knife.on,
    onCut: knife.cut,
  });

  // ---- levels with ready-made shapes instead of drawing
  const hands = useStamps(game, { overlayRef, boardRect, liveRef, ink, over, onStart });
  const stampsNote = stampNote(game, hands, hud);

  // ---- levels where the hen is put somewhere instead
  const putting = usePlacing(game, { overlayRef, boardRect, onStart: hint.hush, ready: hud.status === 'ready' && !over });

  const backTo = custom?.back ?? (journey ? 'Journey' : 'Levels');
  const before = bestAtStart.current;
  // The extra challenge comes to light once the level has been solved. Player-made levels have none.
  const bonus = custom ? undefined : level.bonus;
  const newBest =
    result !== null &&
    before !== undefined &&
    (result.stars > before.stars || (result.stars === before.stars && result.time < before.time - 0.05));

  const cheering = useCheering(game, result !== null) && !replay.over;
  const cheer = house ? house.cheer : journey?.milestone || result?.golden ? 'burst' : result && cheerFor(result.stars, before?.stars, newBest, result.bonus === true && !featherAtStart.current);

  // One note at a time sits at the top of the board. It floats over the scene, so showing or
  // hiding it never moves anything else on screen.
  const hintNote = over ? null : hint.note;
  let note: { kind: 'info'; text: string } | null = null;
  if (over || hintNote) note = null;
  else if (rewinding) note = { kind: 'info', text: 'Undoing\u2026' };
  else if (tilt.device.note) note = { kind: 'info', text: tilt.device.note };
  else if (flagNote) note = { kind: 'info', text: flagNote };
  else if (eraser.on) note = { kind: 'info', text: eraserNote(level.inkLimit) };
  else if (knife.on) note = { kind: 'info', text: KNIFE_NOTE };
  else if (whistle.on) note = { kind: 'info', text: WHISTLE_NOTE };
  else if (tools.note) note = { kind: 'info', text: tools.note };
  else if (stampsNote !== undefined) note = stampsNote === null ? null : { kind: 'info', text: stampsNote };
  else if (hud.golden && !hud.settled && !hud.waiting) note = { kind: 'info', text: 'A golden egg! Now solve the level, and it is yours.' };
  else if (game.placing && held) note = { kind: 'info', text: placingNote(level, hud.placed !== '', hud.waiting) };
  else if (game.placing && hud.settled && !gauntlet) note = { kind: 'info', text: `Everything has settled. Undo to put ${placedAs(level)} somewhere else, or restart.` };
  else if (hud.waiting) note = { kind: 'info', text: held ? 'Held still. Draw or pin what you like, then press Let\u00a0go.' : `Held still. Draw${eraser.usable ? ' or rub out' : knife.usable ? ' or cut' : whistle.usable ? ' or whistle' : hud.loaded ? ' or pull' : ''}\u00a0again,\u00a0or` };
  else if (held) note = { kind: 'info', text: pinNote(level, hud.shapes, pinsLeft, hud.loaded) };
  else if (hud.status === 'ready' && hud.shapes > 0 && game.portals?.waits) note = { kind: 'info', text: 'Now its partner. In along the one arrow is out along the other.' };
  else if (hud.status === 'ready') note = { kind: 'info', text: level.intro ?? introOfParts(level) ?? (hud.loaded ? 'Nothing moves until you draw something or let the slingshot go.' : level.flood ? warnOfFlood(level.flood) : level.storm ? warnOfStorm(level.storm) : level.daynight ? warnOfNight(level.daynight) : 'Nothing moves until your first shape lands.') };
  else if (hud.settled) note = { kind: 'info', text: gauntlet ? gauntlet.settled(game) : settledNote(game, canGoToFlag, golf?.price) };

  const aboutFog = level.fog !== undefined && note && fogNote(game, hud.look, hud.fogged, hud.shapes);
  if (aboutFog) note = { kind: 'info', text: aboutFog };
  const singleLook = useSingleLook(game, hud.fogged);

  const noteRef = useRef<HTMLParagraphElement>(null);
  // In fog it stays at the top, or it would tell where nothing is.
  useNoteSpot(noteRef, game, hud.status === 'ready' && (hud.shapes === 0 || game.portals?.waits === true) && !hud.fogged && note ? note.text : null, view.low);

  /** Ink golf and the gauntlet: what it costs to go back right now. */
  const price = golf?.price ? `costs ${golf.price}` : gauntlet?.price;
  const priced = price && (hud.shapes > 0 || (gauntlet && hud.status === 'running')) && !over ? `, ${price}` : '';
  const replayButton = (
    <button className="btn" onClick={replay.start}>
      <ReplayIcon />
      Replay
    </button>
  );

  return (
    <main className={`play${held ? ' play-held' : ''}${replay.playing ? ' play-replay' : replay.over ? ' play-replayed' : ''}${eraser.on ? ' play-erasing' : ''}${knife.on ? ' play-cutting' : ''}${whistle.on ? ' play-whistling' : ''}${tools.className}${tall ? ' play-tall' : ''}`}>
      <section className="panel">
        <div className="bar">
          <button className="btn btn-quiet btn-back" onClick={onBack} aria-label={backTo} title={`${backTo} (Esc)`}>
            <BackIcon />
            <span className="btn-label">{backTo}</span>
          </button>
          <span className="bar-level">
            {custom?.label ?? journey?.label ?? `Level ${number}`} <span className="bar-title">{level.title}</span>
          </span>
          {!custom && <span className="bar-tier">{journey?.leg ?? SECTIONS.find((s) => s.id === sectionOf(level))?.label}</span>}
        </div>
        {nav}

        <div className="sign">
          {level.boss && <BossTag />}
          <h1 className={level.goal.length > LONG_GOAL ? 'goal goal-long' : 'goal'}>{level.goal}</h1>
          {!custom && <HeartButton id={level.id} />}
          {custom?.daily && <p className="bonus-line daily-line">Twist: {custom.daily.twist}</p>}
          {bonus && before && <BonusLine bonus={bonus} feather={feather} state={replay.playing ? null : hud.bonus} spentRef={spentRef} />}
          {game.dominoes && level.win.some(isRowGoal) && <DominoCount all={game.dominoes.wanted.length} down={hud.tiles} />}
          {game.bells && game.bells.tune.length > 0 && <TuneStrip game={game} played={hud.tune} slips={hud.slips} won={result !== null && !replay.over} />}
        </div>
        {game.placing ? null : inks.length > 1 ? (
          <InkPicker inks={inks} picked={ink} onPick={setInk} disabled={over} />
        ) : (
          ink !== 'normal' && <InkChip ink={ink} />
        )}
        {!game.placing && <PenPicker pens={pens} disabled={over} />}

        <TiltControls tilt={tilt} />
        {!game.placing && <StampTray game={game} hands={hands} ink={ink} wanted={hint.stamp} />}
        {house?.stats(spentRef, pinsLeft, { time: timeRef, eraser: <>{eraser.total > 0 && <EraserStat eraser={eraser} />}{knife.total > 0 && <KnifeStat knife={knife} />}{whistle.total > 0 && <WhistleStat whistle={whistle} />}{tools.stats}</> })}
        {!house && <dl className="stats">
          {(!game.placing || game.placing.star) && <div>
            <dt>{game.placing?.star ? 'Star' : 'Shapes'}</dt>
            <dd>{game.placing?.star ? hud.star ? 'Touched' : 'Not yet' : hud.shapes}</dd>
            <dd className="par">
              <Star on size={13} /> {game.placing?.star ? 'touch it' : `${level.par.shapes} or fewer`}
            </dd>
          </div>}
          <div>
            <dt>Time</dt>
            <dd ref={timeRef}>0.0 s</dd>
            <dd className="par">
              <Star on size={13} /> {level.par.time} s or less
            </dd>
          </div>
          <PinStat pins={level.pins} left={pinsLeft} />
          {eraser.total > 0 && <EraserStat eraser={eraser} />}
          {knife.total > 0 && <KnifeStat knife={knife} />}
          {whistle.total > 0 && <WhistleStat whistle={whistle} />}
          {tools.stats}
          <div className="stat-best">
            <dt>Best</dt>
            <dd>{best ? <Stars count={best.stars} size={17} /> : <span className="dash">Not solved</span>}</dd>
            <dd className="par">{best ? `${best.time.toFixed(1)} s` : '\u00a0'}</dd>
          </div>
        </dl>}

        {held && (
          <button
            className={`btn btn-primary let-go${hud.pins > 0 || hud.placed ? ' btn-nudge' : ''}`}
            onClick={letGo}
            disabled={hud.shapes === 0 && !game.placing}
            title="Let go (Space)"
          >
            <LetGoIcon />
            Let go
          </button>
        )}

        {tall && <TallControls view={view} look={look} flags={game.flags !== null} canGoToFlag={canGoToFlag} onFlag={toFlag} nudge={hud.settled} />}

        <div className="actions" data-price={priced ? golf?.price : undefined} data-life={priced && gauntlet ? (gauntlet.last ? 'last' : 'one') : undefined}>
          <button className={`btn${hud.settled && !hud.flags ? ' btn-nudge' : ''}`} onClick={restart} aria-disabled={(final && hud.status === 'won') || undefined} aria-label={`Restart${priced}`} title={`Restart${priced} (R)`}>
            <RestartIcon />
            <span className="btn-label">Restart</span>
          </button>
          {!gauntlet && <button
            className="btn"
            // Not `disabled`, which would drop the keyboard focus on the way to the first shape.
            aria-disabled={last === null}
            aria-label={`Undo${priced}`}
            title={`${last ? UNDO_LABEL[last] + priced : 'Nothing to undo'} (U)`}
            onClick={undo}
          >
            <UndoIcon />
            <span className="btn-label">Undo</span>
          </button>}
          {!gauntlet?.noHint && <button
            className={`btn btn-hint${hint.on ? ' btn-on' : ''}`}
            aria-pressed={hint.on}
            aria-label="Hint"
            aria-disabled={replay.playing}
            title="Hint (H)"
            onClick={() => replay.playing || hint.ask()}
          >
            <HintIcon />
            <span className="btn-label">Hint</span>
          </button>}
          <FastForwardButton fast={fast} />
          <SettingsButton onOpen={() => fast.throttle.off()} />
        </div>
      </section>

      {level.inkLimit !== undefined && !game.placing && <InkGauge ref={gaugeRef} limit={gauntlet?.pot ?? level.inkLimit} shared={gauntlet?.pot !== undefined} look={inkLook(ink)} />}

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <canvas ref={matRef} className="board-layer" aria-hidden />
          {race.layer}
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            tabIndex={game.stamps || game.placing ? 0 : undefined}
            aria-label={[
              `Game board. ${level.goal}`,
              inks.length > 1
                ? 'Pick an ink before each shape.'
                : ink !== 'normal' && `You draw with ${INK_CHOICES[ink].label.toLowerCase()}.`,
              game.gliders && describeGliders(),
              game.echoes && describeEcho(),
              game.vanish && `What you draw with vanishing ink is gone after ${LASTS} seconds.`,
              level.inkLimit !== undefined && `You have ${level.inkLimit} metres of ink.`,
              game.drops && describeDrops(game.drops),
              game.placing ? describePlacing(game) : game.stamps ? describeStamps(game.stamps) : 'Draw with a finger or the mouse.',
              tall && `The board is ${game.height} metres tall, and only 14 of them are on screen. Look around with the Page Up and Page Down keys.`,
              game.flags && `There ${game.flags.flags.length === 1 ? 'is a flag' : `are ${game.flags.flags.length} flags`} on the way. If something goes wrong, you can go on from the last one that the hen got to.`,
              game.flood && describeFlood(game.flood),
              level.fog !== undefined && describeFog(level.fog),
              game.storm && describeStorm(game.storm),
              game.daynight && describeDayNight(game.daynight, level),
              game.tilt && describeTilt(game.tilt),
              game.gates?.gates.length && describeGates(game.gates),
              game.belts && describeBelts(game.belts),
              game.circuits && describeCircuits(level.pieces),
              game.burrows && describeBurrows(game.burrows),
              game.mushrooms && describeMushrooms(game.mushrooms),
              game.carts && describeCarts(game.carts),
              game.fires && describeFires(game.fires),
              game.hatching && describeHatching(game.hatching),
              game.popcorn && describePopcorn(game.popcorn),
              game.rockets && describeRockets(game.rockets),
              game.crates && describeBreakables(game.crates),
              game.ice && describeIce(game.ice),
              game.jellies && describeJelly(game.jellies),
              game.mills?.mills.length && describeMills(game.mills),
              game.gears && describeGears(game.gears),
              game.tractors && describeTractors(game.tractors),
              game.turnstiles && describeTurnstiles(game.turnstiles),
              game.oneways && describeOneways(level.pieces),
              game.keys && describeKeys(level.pieces),
              game.paint && describePaint(game.paint),
              game.mirror && describeMirror(),
              game.lifts && describeLifts(game.lifts),
              game.scales && describeScales(game.scales),
              game.zip && describeZip(game.zip),
              level.dark && describeNight(level.pieces),
              level.moon && describeMoon(),
              game.slings && describeSlings(game.slings),
              game.snips && describeSnips(game.snips),
              level.knives && describeKnife(level.knives),
              game.mud && describeMud(),
              game.upside && describeUpside(game.upside),
              game.planets && describePlanets(game.planets),
              game.snow && describeSnow(game.snow),
              game.yard && describeFoxes(game.yard.foxes),
              game.goats && describeGoats(game.goats),
              game.crows && describeCrows(game.crows),
              game.bees && describeBees(game.bees),
              game.bells && describeBells(game.bells),
              game.dominoes && describeDominoes(game.dominoes),
              game.moles && describeMoles(game.moles, game.world.getGravity().y),
              game.cannons && describeCannons(game.cannons),
              game.geysers && describeGeysers(game.geysers),
              game.bubbles && describeBubbles(game.bubbles),
              game.walkers && describeWalkers(game.walkers),
              game.whirls && describeWhirls(game.whirls),
              game.bellows && describeBellows(game.bellows),
              game.pigs && describePigs(game.pigs),
              game.herd && describeHerd(game.herd),
              game.hush && describeHush(game.hush),
              game.cans && describeCans(game.cans),
              game.vines && describeVines(game.vines),
              game.beams && describeBeams(game.beams),
              game.airships && describeAirships(game.airships),
              game.silos && describeSilos(game.silos),
              level.golden && !level.golden.secret && 'A golden egg is hidden on it.',
              level.whistles && describeWhistle(level.whistles),
              ...tools.about,
              pens.about,
              ...aboutParts(game),
              level.pins && 'Tap a drawn shape to pin it.',
              level.erasers && `Tap a drawn shape to rub it out again, ${level.erasers === 1 ? 'once' : `${level.erasers} times`} at the most. It still counts as a shape.`,
              game.eggs?.eggs[0] && `The egg breaks if it falls more than ${safeDrop(game.eggs.eggs[0].limit, gravityOf(level)).toFixed(2)} metres onto something hard. The board is 14 metres tall.`,
            ]
              .filter(Boolean)
              .join(' ')}
            {...tools.around(whistle.around(drawing, onStart), onStart)}
            {...(!eraser.on && !knife.on && !tools.on && hands.board)}
            {...(!tools.on && putting.board)}
            {...(replay.playing && { onPointerDown: undefined, onClick: replay.stop })}
            style={rewinding ? { pointerEvents: 'none' } : undefined}
            onContextMenu={(e) => e.preventDefault()}
          />

          <BossPlaque level={level} />
          {hintNote && <HintNote note={hintNote} onClose={hint.close} />}
          {note && (
            <p ref={noteRef} className={`board-note board-note-${note.kind}`}>
              {note.text}
              {level.fog !== undefined && <FogExtra game={game} look={hud.look} fogged={hud.fogged} />}
              {hud.waiting && !held && !rewinding && (
                <button className="note-btn" onClick={letGo} title="Let go (Space)">
                  Let go
                </button>
              )}
            </p>
          )}
          <p className="hold-chip" ref={holdRef} hidden />
          <p className="hidden-text" role="status">
            {told}
          </p>
          <p className="hidden-text" role="status">
            {!over && hud.golden && 'You have found the golden egg. Solve the level to keep it.'}
          </p>
          <p className="hidden-text" role="status">
            {eraser.told || putting.told}
          </p>
          <p className="hidden-text" role="status">
            {knife.told}
          </p>
          <p className="hidden-text" role="status">
            {whistle.told}
          </p>
          <p className="hidden-text" role="status">
            {tools.told}
          </p>
          <p className="hidden-text" role="status">
            {tools.byKeys}
          </p>
          <p className="hidden-text" role="status">
            {!over && flagNote}
          </p>
          {level.fog !== undefined && <FogTold look={hud.look} fogged={hud.fogged} over={over} />}
          {level.flood && (
            <p className="hidden-text" role="status">
              {!over && (hud.flood === 'rising' ? 'The water is coming up.' : hud.flood === 'full' && 'The water has stopped rising.')}
            </p>
          )}
          {game.scales && (
            <p className="hidden-text" role="status">
              {!over && hud.settled && readScales(game.scales)}
            </p>
          )}
          {game.silos && (
            <p className="hidden-text" role="status">
              {!over && hud.settled && readGrain(game.silos)}
            </p>
          )}
          <p className="hidden-text" role="status">
            {replay.told}
          </p>
          {replay.playing && <ReplayNote onStop={replay.stop} />}

          {lost && gauntlet?.lost(game.lostMessage, restart, canGoToFlag && !rewinding ? toFlag : undefined)}
          {lost && !gauntlet && <LostSheet message={game.lostMessage} onRestart={restart} onUndo={undo} price={golf?.price} undoLabel={rewinding ? 'Undoing\u2026' : UNDO_LABEL[last ?? 'shape']} onFlag={canGoToFlag && !rewinding ? toFlag : undefined} />}
          {cheering && cheer && <Confetti cheer={cheer} layer="behind" />}
          {result && house?.card({ extras: replayButton, cheering, restart })}
          {result && !house && (
            <ResultSheet
              level={level}
              result={result}
              newBest={newBest}
              heart={!custom && <HeartButton id={level.id} size={24} />}
              reward={reward}
              bonus={bonus}
              hadFeather={featherAtStart.current}
              note={
                <>
                  {race.line}
                  {level.fog !== undefined && singleLook() && <p className="race-line">One look at the board was enough.</p>}
                  {journey?.note ?? custom?.daily?.note}
                  <StickerRow ids={stickers} cheering={cheering} />
                </>
              }
              cheering={cheering}
              extras={
                <>
                  {replayButton}
                  <ShareWin game={game} result={result} number={number} link={custom?.link} daily={custom?.daily?.date} />
                  {onRemix && <RemixButton level={level} onMade={onRemix} />}
                </>
              }
              onRestart={restart}
              onBack={onBack}
              backLabel={journey ? 'To the journey' : custom?.back}
              onNext={onNext}
            />
          )}
          {cheering && cheer && <Confetti cheer={cheer} layer="front" />}
        </div>
      </section>
    </main>
  );
}

import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { dragHandle, handlesFor, knobAt, pick, type Handle } from '../../editor/handles';
import { finish, itemAt, moveTo, placeOf, snap, type Guides, type Sel } from '../../editor/ops';
import { byHand, setSketch } from '../../editor/sketchLines';
import { subscribeOutfit } from '../../game/flock';
import { BOARD_ASPECT, FLOOR_BAND } from '../../game/render/theme';
import { BOARD_H, BOARD_W, type LevelDef, type Vec } from '../../game/types';
import { paintMarks } from './marks';
import { Scene } from './scene';

interface Props {
  level: LevelDef;
  sel: Sel | null;
  names: boolean;
  /** What a screen reader says the board is. */
  label: string;
  onSelect: (sel: Sel | null) => void;
  /** A finished drag. */
  onChange: (level: LevelDef) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  /** The next drag draws the selected line (see sketchLines.ts), and that is what `onDrawn` gets. */
  pen: boolean;
  onDrawn: (level: LevelDef) => void;
}

interface Drag {
  pointer: number;
  from: Vec;
  /** What is being dragged: a knob of the selection, or a thing on the board. Areas have to be selected first. */
  what: { knob: Handle } | { move: Sel; start: Vec } | null;
  /** What to select if this turns out to be a tap. */
  tap: Sel | null;
  /** Far enough to be a drag and not a tap. */
  moved: boolean;
  slack: number;
}

/** Fingers are wide and shaky; a mouse is neither. In screen pixels. */
const REACH = { touch: 24, mouse: 11 };
const SLACK = { touch: 7, mouse: 3 };

/**
 * The board being edited. A drag is painted straight onto the canvases and handed over when it ends, so
 * React has nothing to do while a finger is moving.
 */
export function EditorBoard({ level, sel, names, label, onSelect, onChange, onKeyDown, pen, onDrawn }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const mat = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const drag = useRef<Drag | null>(null);
  /** The level as the drag has it so far. */
  const draft = useRef<LevelDef | null>(null);
  const guides = useRef<Guides>({});
  /** The line being drawn by hand. */
  const ink = useRef<Vec[] | null>(null);
  const props = useRef({ level, sel, names });
  props.current = { level, sel, names };
  const queued = useRef(0);

  const handles = (): Handle[] => {
    const { level, sel } = props.current;
    return scene.current ? handlesFor(draft.current ?? level, sel, scene.current.width / BOARD_W) : [];
  };

  const paint = useCallback(() => {
    queued.current = 0;
    if (!scene.current || !top.current) return;
    const { level, sel, names } = props.current;
    const now = draft.current ?? level;
    scene.current.paint(now);
    paintMarks(top.current, scene.current.view, { level: now, sel, names, handles: handles(), guides: guides.current });
  }, []);

  useLayoutEffect(paint, [paint, level, sel, names]);

  useEffect(() => {
    const el = stage.current!;
    const resize = () => {
      const w = Math.floor(Math.min(el.clientWidth, el.clientHeight * BOARD_ASPECT));
      if (w <= 0 || w === scene.current?.width) return;
      board.current!.style.width = `${w}px`;
      board.current!.style.height = `${w / BOARD_ASPECT}px`;
      scene.current = new Scene(mat.current!, live.current!, w);
      paint();
    };
    resize();
    const watch = new ResizeObserver(resize);
    watch.observe(el);
    const unsubscribe = subscribeOutfit(paint);
    // The numbers on the board use the game's typeface, which may arrive after the first picture.
    document.fonts?.ready.then(paint);
    return () => {
      watch.disconnect();
      unsubscribe();
      cancelAnimationFrame(queued.current);
      queued.current = 0;
    };
  }, [paint]);

  const at = (e: PointerEvent<HTMLElement>): Vec => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * BOARD_W,
      BOARD_H - ((e.clientY - r.top) / r.height) * (BOARD_H + FLOOR_BAND),
    ];
  };
  const metres = (px: number) => (px * BOARD_W) / (scene.current?.width ?? 1);
  const reach = (e: PointerEvent) => metres(e.pointerType === 'mouse' ? REACH.mouse : REACH.touch);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = at(e);
    const base = { pointer: e.pointerId, from: p, moved: false, slack: metres(e.pointerType === 'mouse' ? SLACK.mouse : SLACK.touch) };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pen) {
      ink.current = [p];
      drag.current = { ...base, what: null, tap: sel };
      return;
    }
    const knob = knobAt(level, sel, handles(), p, reach(e));
    if (knob) {
      drag.current = { ...base, what: { knob }, tap: sel };
      return;
    }
    const near = pick(level, p, reach(e) * 0.7);
    const held = sel !== null && near.includes(sel);
    // Tapping the same spot again goes through everything that is stacked there.
    const target = held ? sel : (near[0] ?? null);
    const tap = held && near.length > 1 ? near[(near.indexOf(sel) + 1) % near.length] : target;
    const item = itemAt(level, target);
    // A big stretch of chicken wire would otherwise be dragged along by every missed tap.
    const grab = item && (held || item.type === 'piece' || item.type === 'line');
    drag.current = { ...base, what: grab ? { move: target!, start: placeOf(item) } : null, tap };
    if (grab && !held) onSelect(target);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    const p = at(e);
    if (!d) {
      if (e.pointerType !== 'mouse') return;
      const knob = knobAt(level, sel, handles(), p, reach(e));
      const cursor = pen ? 'crosshair' : knob ? 'grab' : pick(level, p, reach(e) * 0.7).length ? 'move' : 'default';
      if (e.currentTarget.style.cursor !== cursor) e.currentTarget.style.cursor = cursor;
      return;
    }
    const line = itemAt(level, sel);
    if (e.pointerId === d.pointer && ink.current && line?.type === 'sketch') {
      ink.current.push(p);
      draft.current = finish(level, setSketch(level, line.i, { ...line.line, points: byHand(ink.current) }));
      queued.current ||= requestAnimationFrame(paint);
      return;
    }
    if (e.pointerId !== d.pointer || !d.what) return;
    if (!d.moved && Math.hypot(p[0] - d.from[0], p[1] - d.from[1]) < d.slack) return;
    d.moved = true;
    const by: Vec = [p[0] - d.from[0], p[1] - d.from[1]];
    guides.current = {};
    let next: LevelDef;
    if ('knob' in d.what) {
      const { knob } = d.what;
      next = dragHandle(level, sel!, knob, [knob.at[0] + by[0], knob.at[1] + by[1]]);
    } else {
      const s = snap(level, d.what.move, d.what.start[0] + by[0], d.what.start[1] + by[1]);
      guides.current = s.guides;
      next = moveTo(level, d.what.move, s.x, s.y);
    }
    draft.current = finish(level, next);
    queued.current ||= requestAnimationFrame(paint);
  };

  const end = (e: PointerEvent<HTMLCanvasElement>, keep: boolean) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const done = draft.current;
    const drawn = ink.current;
    ink.current = null;
    drag.current = null;
    draft.current = null;
    guides.current = {};
    // Clears the guide lines, whatever comes next.
    paint();
    if (!keep) return;
    if (drawn) return void (done && onDrawn(done));
    if (d.moved && done) onChange(done);
    else if (!d.moved) onSelect(d.tap);
  };

  return (
    <section className="stage" ref={stage}>
      <div className="board" ref={board}>
        <canvas ref={mat} className="board-layer" aria-hidden />
        <canvas ref={live} className="board-layer" aria-hidden />
        <canvas
          ref={top}
          className="board-layer edit-top"
          tabIndex={0}
          role="application"
          aria-label={label}
          aria-roledescription="board editor"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, false)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={onKeyDown}
        />
      </div>
    </section>
  );
}

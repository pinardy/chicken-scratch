import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { REGIONS, type Kind, type Region } from '../../editor/catalog';
import { unfinished } from '../../editor/goals';
import { amend, begin, commit, redo, undo } from '../../editor/history';
import { DEFAULT_PAR, addPiece, addRegion, allItems, duplicate, finish, itemAt, moveTo, patch, placeOf, remove, setPiece, suggestPar, type Sel } from '../../editor/ops';
import { betterThan, freshLevel, isSolved, myLevel, saveLevel, solveOf, type Solve } from '../../editor/store';
import type { LevelDef, Result } from '../../game/types';
import { BackIcon } from '../icons';
import { EditorBoard } from './EditorBoard';
import { GoalPanel } from './GoalPanel';
import { PlayIcon, RedoIcon, UndoIcon } from './icons';
import { Inspector, titleOf } from './Inspector';
import { LevelPanel } from './LevelPanel';
import { Palette } from './Palette';
import { PlayLevel } from './PlayLevel';
import { SharePanel } from './SharePanel';

type Tab = 'pieces' | 'goal' | 'level' | 'share';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'pieces', label: 'Pieces' },
  { id: 'goal', label: 'Goal' },
  { id: 'level', label: 'Level' },
  { id: 'share', label: 'Share' },
];

interface Props {
  id: string;
  firstTab?: Tab;
  /** The level is being tried out. The editor waits underneath, exactly as it was. */
  testing: boolean;
  onTest: () => void;
  onBack: () => void;
  onList: () => void;
}

const samePar = (a: LevelDef['par'], b: LevelDef['par']) => a.time === b.time && a.shapes === b.shapes;

export function Editor({ id, firstTab, testing, onTest, onBack, onList }: Props) {
  const [stored] = useState(() => myLevel(id));
  const [history, setHistory] = useState(() => begin(stored?.level ?? freshLevel()));
  const [solved, setSolved] = useState<Solve | undefined>(stored?.solved);
  const [sel, setSel] = useState<Sel | null>(null);
  const [tab, setTab] = useState<Tab>(firstTab ?? 'pieces');
  const [note, setNote] = useState<{ text: string; undo?: boolean; n: number } | null>(null);
  /** For screen readers: what a key press just did. */
  const [spoken, setSpoken] = useState('');
  /** The next drag on the board draws the selected line anew. */
  const [byHand, setByHand] = useState(false);
  useEffect(() => setByHand(false), [sel]);
  const [unsaved, setUnsaved] = useState(false);
  const level = history.now;
  const item = itemAt(level, sel);

  // ---- every change is saved as it is made
  const kept = useRef({ level, solved });
  useEffect(() => {
    if (kept.current.level === level && kept.current.solved === solved) return;
    kept.current = { level, solved };
    setUnsaved(!saveLevel({ id, level, solved }));
  }, [id, level, solved]);

  const say = useCallback((text: string, canUndo = false) => setNote({ text, undo: canUndo, n: Date.now() }), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(t);
  }, [note]);

  /** `tag` marks a run of small changes that belong together, like typing or nudging. */
  const change = useCallback((next: LevelDef, tag?: string) => {
    // Its Undo button would now undo something else.
    setNote(null);
    setHistory((h) => {
      const done = finish(h.now, next);
      return JSON.stringify(done) === JSON.stringify(h.now) ? h : commit(h, done, tag, performance.now());
    });
  }, []);

  const add = (what: Kind | Region) => {
    const made = what in REGIONS ? addRegion(level, what as Region) : addPiece(level, what as Kind);
    if (!made) return;
    change(made.level);
    setSel(made.sel);
    const at = itemAt(made.level, made.sel)!;
    setSpoken(`${titleOf(made.level, at)} added.`);
  };

  const drop = (target: Sel) => {
    const was = itemAt(level, target);
    if (!was) return;
    const { level: next, goals } = remove(level, target);
    change(next);
    setSel(null);
    const name = titleOf(level, was);
    if (was.type !== 'line' && goals > 0) say(`${name} gone, and ${goals === 1 ? 'the goal that needed it' : `${goals} goals that needed it`}.`, true);
    else say(`${name} gone.`, true);
  };

  const copy = (target: Sel) => {
    const made = duplicate(level, target);
    if (!made) return say('The board can’t hold any more of those.');
    change(made.level);
    setSel(made.sel);
  };

  const step = useCallback((way: typeof undo) => {
    setHistory(way);
    setNote(null);
  }, []);

  // A selection can outlive the thing it was about: undo, say.
  useEffect(() => {
    if (sel && !item) setSel(null);
  }, [sel, item]);

  const nudge = (dx: number, dy: number) => {
    if (!sel || !item) return;
    const [x, y] = placeOf(item);
    const next = moveTo(level, sel, x + dx, y + dy);
    change(next, `nudge ${sel}`);
    const [nx, ny] = placeOf(itemAt(next, sel)!);
    setSpoken(`${nx.toFixed(1)} across, ${ny.toFixed(1)} up`);
  };

  const shortcuts = (e: KeyboardEvent) => {
    const el = e.target instanceof Element ? e.target : null;
    const typing = el?.matches('input:not([type=range]):not([type=checkbox]), textarea, select') ?? false;
    const ctrl = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape') {
      if (typing) (el as HTMLElement).blur();
      else if (sel) setSel(null);
      else onBack();
      return;
    }
    // Text fields have their own undo.
    if (typing || e.altKey) return;
    if (ctrl) {
      const key = e.key.toLowerCase();
      if (key === 'z') step(e.shiftKey ? redo : undo);
      else if (key === 'y') step(redo);
      else if (key === 'd' && sel) copy(sel);
      else return;
      e.preventDefault();
      return;
    }
    if (!sel || !item || el?.matches('input')) return;
    const by = e.shiftKey ? 0.5 : 0.05;
    if (e.key === 'ArrowLeft') nudge(-by, 0);
    else if (e.key === 'ArrowRight') nudge(by, 0);
    else if (e.key === 'ArrowUp') nudge(0, by);
    else if (e.key === 'ArrowDown') nudge(0, -by);
    else if (e.key === 'Delete' || e.key === 'Backspace') drop(sel);
    else if ((e.key === '[' || e.key === ']') && item.type === 'piece') {
      const turn = e.key === '[' ? 5 : -5;
      change(setPiece(level, sel, (p) => patch(p, { angle: (((p.angle ?? 0) + turn + 540) % 360) - 180 || undefined })), `turn ${sel}`);
    } else return;
    e.preventDefault();
  };
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    if (testing) return;
    const onKey = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [testing]);

  /** On the board, Tab goes from piece to piece, and off the end of the list to the next control. */
  const onBoardKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const all = allItems(level);
    const i = sel ? all.indexOf(sel) + (e.shiftKey ? -1 : 1) : e.shiftKey ? -1 : 0;
    if (i < 0 || i >= all.length) return;
    e.preventDefault();
    setSel(all[i]);
    setSpoken(`${titleOf(level, itemAt(level, all[i])!)}, ${i + 1} of ${all.length}`);
  };

  // ---- trying it out
  const test = () => {
    const problem = unfinished(level);
    if (problem) {
      setSel(null);
      setTab('goal');
      say(problem);
    } else onTest();
  };
  /** The level as it was when the test began. New star targets must not restart the attempt they came from. */
  const [onTrial, setOnTrial] = useState<LevelDef | null>(testing ? level : null);
  if (testing && !onTrial) setOnTrial(level);
  if (!testing && onTrial) setOnTrial(null);

  const [won, setWon] = useState(false);
  const current = useRef({ level, solved });
  current.current = { level, solved };
  const onSolved = useCallback((_: string, r: Result) => {
    const { level, solved: was } = current.current;
    setWon(true);
    if (!betterThan(r, isSolved(level, was) ? was : undefined)) return;
    const now = solveOf(level, r);
    setSolved(now);
    // The star targets follow the author's best run until they set their own.
    const theirs = !samePar(level.par, DEFAULT_PAR) && !(was && samePar(level.par, suggestPar(was)));
    if (!theirs) setHistory((h) => amend(h, finish(h.now, { ...h.now, par: suggestPar(now) })));
  }, []);
  useEffect(() => {
    // Back from a winning test: the next thing to do is on the last tab.
    if (testing || !won) return;
    setWon(false);
    setSel(null);
    setTab('share');
  }, [testing, won]);

  const problem = unfinished(level);
  const ready = isSolved(level, solved);
  return (
    <>
      <main className="edit" hidden={testing}>
        <header className="edit-bar">
          <button type="button" className="btn btn-quiet btn-back" onClick={onList} aria-label="My levels" title="My levels (Esc)">
            <BackIcon />
          </button>
          <h1 className="edit-title">{level.title || 'New level'}</h1>
          <button type="button" className="btn btn-icon" onClick={() => step(undo)} disabled={history.past.length === 0} aria-label="Undo" title="Undo (Ctrl+Z)">
            <UndoIcon />
          </button>
          <button type="button" className="btn btn-icon" onClick={() => step(redo)} disabled={history.future.length === 0} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <RedoIcon />
          </button>
          <button type="button" className="btn btn-primary btn-test" onClick={test} title="Try it out">
            <PlayIcon />
            Try it
          </button>
        </header>

        <EditorBoard
          level={level}
          sel={sel}
          names={tab === 'goal' && !sel}
          label="The board. Tab goes through the pieces, arrow keys move one, square brackets turn it, Delete removes it."
          pen={byHand}
          onDrawn={(next) => {
            setByHand(false);
            change(next);
          }}
          onSelect={setSel}
          onChange={change}
          onKeyDown={onBoardKey}
        />

        <section className={`tray tray-${tab}${item ? ' tray-item' : ''}`}>
          {item && sel ? (
            <Inspector level={level} sel={sel} onChange={change} drawing={byHand} onDraw={() => setByHand((was) => !was)} onDuplicate={() => copy(sel)} onDelete={() => drop(sel)} onDone={() => setSel(null)} />
          ) : (
            <nav className="tray-tabs" aria-label="Editor">
              {TABS.map((t) => (
                <button key={t.id} type="button" aria-current={t.id === tab} onClick={() => setTab(t.id)}>
                  {t.label}
                  {t.id === 'goal' && problem && <i className="dot" title="Needs a goal" />}
                  {t.id === 'share' && ready && <i className="dot dot-ok" title="Ready to share" />}
                </button>
              ))}
            </nav>
          )}
          <div className="tray-body" key={item ? 'item' : tab}>
            {(tab === 'pieces' || item) && <Palette level={level} onAdd={add} />}
            {!item && tab === 'goal' && <GoalPanel level={level} onChange={change} />}
            {!item && tab === 'level' && <LevelPanel level={level} solved={ready ? solved! : null} onChange={change} />}
            {!item && tab === 'share' && <SharePanel level={level} solved={solved} onTest={test} onGoals={() => setTab('goal')} />}
          </div>
        </section>

        {(note || unsaved) && (
          <div className={`edit-note${unsaved ? ' edit-note-warn' : ''}`} role="status">
            {unsaved ? (
              <span>
                This can’t be saved: the browser’s storage is full or switched off. Once you have solved it, its link will keep it safe.
              </span>
            ) : (
              <>
                <span>{note!.text}</span>
                {note!.undo && (
                  <button type="button" className="btn" onClick={() => step(undo)}>
                    Undo
                  </button>
                )}
              </>
            )}
          </div>
        )}
        <p className="hidden-text" aria-live="polite">
          {spoken}
        </p>
      </main>
      {testing && onTrial && <PlayLevel level={onTrial} label="Trying" back="Back to editor" onBack={onBack} onSolved={onSolved} />}
    </>
  );
}

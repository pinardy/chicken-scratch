import { other, type Hand, type Stroke } from './duoGame';

/**
 * Whose turn it is on a board for two. Before every turn there is a moment to hand the device over, and nobody can change
 * what was drawn in an earlier turn, not even their own.
 */
export interface Table {
  phase: 'handover' | 'draw' | 'run' | 'over';
  hand: Hand;
  /** What was on the board when this turn began. It is there to stay. */
  laid: readonly Stroke[];
  /** How many turns there have been, this one included. */
  turns: number;
}

/** `once`: each draws in one turn only, and the second lets go. Otherwise it goes to and fro for as long as they like. */
export interface Rules {
  once: boolean;
}

export const sitDown = (): Table => ({ phase: 'handover', hand: 0, laid: [], turns: 1 });

export const ready = (t: Table): Table => (t.phase === 'handover' ? { ...t, phase: 'draw' } : t);

export const canUndo = (t: Table, strokes: readonly Stroke[]): boolean => t.phase === 'draw' && strokes.length > t.laid.length;

export const canPass = (t: Table, { once }: Rules): boolean => (t.phase === 'draw' || t.phase === 'handover') && !(once && t.hand === 1);

/** Both have to have had a part in it. */
export const canLetGo = (t: Table, { once }: Rules, strokes: readonly Stroke[]): boolean =>
  t.phase === 'draw' && (once ? t.hand === 1 : strokes.some((s) => s.hand === other(t.hand)));

export const pass = (t: Table, rules: Rules, strokes: readonly Stroke[]): Table =>
  canPass(t, rules) ? { phase: 'handover', hand: other(t.hand), laid: [...strokes], turns: t.turns + 1 } : t;

export const letGo = (t: Table, rules: Rules, strokes: readonly Stroke[]): Table => (canLetGo(t, rules, strokes) ? { ...t, phase: 'run', laid: [...strokes] } : t);

export const over = (t: Table): Table => (t.phase === 'run' ? { ...t, phase: 'over' } : t);

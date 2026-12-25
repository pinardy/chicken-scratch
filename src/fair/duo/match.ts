import type { Pen } from './pens';

/*
 * A match of hen against fox. The two take turns at being the fox, and every board comes up twice in a row, the second
 * time the other way round, so that nobody gets the better half of it.
 */

/** Whoever is first to win so many rounds has won the match. */
export const ROUNDS_TO_WIN = 3;

export interface Match {
  /** Who won each round so far. */
  rounds: readonly Pen[];
  /** The fox in the first round. */
  firstFox: Pen;
  /** The number of its first board, going on for ever. */
  from: number;
}

export const newMatch = (firstFox: Pen, from: number): Match => ({ rounds: [], firstFox, from });

export const foxIn = (match: Match, round = match.rounds.length): Pen => ((match.firstFox + round) % 2) as Pen;
export const henIn = (match: Match, round?: number): Pen => (foxIn(match, round) ? 0 : 1);

/** Which board a round is played on, out of so many, and whether it is the other way round. */
export const boardIn = (match: Match, boards: number, round = match.rounds.length) => ({ board: (match.from + (round >> 1)) % boards, flipped: round % 2 === 1 });

export const wonBy = (match: Match, pen: Pen): number => match.rounds.filter((p) => p === pen).length;

export function winnerOf(match: Match): Pen | null {
  return ([0, 1] as const).find((pen) => wonBy(match, pen) >= ROUNDS_TO_WIN) ?? null;
}

/** The match with the round that is up decided. */
export function scored(match: Match, henIsHome: boolean): Match {
  if (winnerOf(match) !== null) return match;
  return { ...match, rounds: [...match.rounds, henIsHome ? henIn(match) : foxIn(match)] };
}

/** Where the match after this one takes the boards up. */
export const nextFrom = (match: Match): number => match.from + ((match.rounds.length + 1) >> 1);

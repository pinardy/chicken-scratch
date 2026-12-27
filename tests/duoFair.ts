import { describe, expect, it } from 'vitest';
import { VERSUS } from '../src/fair/duo/versusBoards';
import { anyPlay, answer, dice, duel } from './duoBot';

/**
 * Whether hen against fox is fair, found out by playing thousands of rounds. A test file only ever gets one processor, so
 * the boards are dealt out to duoFairA, B and C: every `of`-th board from number `part` on.
 */
export function fairOnBoards(part: number, of: number): void {
  const boards = VERSUS.filter((_, i) => i % of === part);

  describe('hen against fox', () => {
    it.each(boards.map((b) => [b.level.id, b] as const))('%s is a fair one', (_id, b) => {
      // A sample of random plays, so the bounds are wide. With fewer foxes there may be no good one among them. Neither side has it in the bag, though.
      const { share } = duel(b, 24, 48, 11);
      expect(share(12)).toBeGreaterThan(0.2);
      expect(share(12)).toBeLessThan(0.8);
    }, 120_000);

    it.each(boards.map((b) => [b.level.id, b] as const))('%s always leaves the hen a way', (_id, b) => {
      const rnd = dice(21);
      for (let n = 0; n < 3; n++) expect(answer(b, anyPlay(b, 0, rnd), rnd, 600).answers).toHaveLength(1);
    }, 120_000);
  });
}

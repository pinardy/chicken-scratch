/**
 * What it takes for bronze, silver and gold on each board, smallest board first. Found with scripts/chain.ts: bronze is
 * within a few tries of anybody, and gold takes a line that sets off most of the board.
 */
export const MEDALS: Record<string, readonly [bronze: number, silver: number, gold: number]> = {
  knock: [200, 500, 1200],
  breakfast: [200, 500, 1100],
  bounce: [300, 900, 1700],
  balloons: [200, 700, 1200],
  burrows: [200, 800, 1700],
  'button-up': [150, 1500, 2800],
  'hay-fever': [250, 700, 1200],
  scrap: [250, 1000, 2300],
  mills: [200, 700, 1200],
  farm: [250, 1200, 2400],
};

export const MEDAL_NAMES = ['Bronze', 'Silver', 'Gold'] as const;

/** How many of the three this score is good for. Surprise boards have none. */
export const medalsFor = (id: string, score: number): number => MEDALS[id]?.filter((at) => score >= at).length ?? 0;

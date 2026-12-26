import { endOf, pointsOf } from './run';
import { loadBook } from './store';

/** What the hub says about this booth, or null before anyone has played there. Kept free of the engine, as the hub loads it. */
export function gauntletBest(): string | null {
  const { best, runs } = loadBook();
  if (best) return `Best run: ${pointsOf(best)} points`;
  return Object.values(runs).some((run) => !endOf(run)) ? 'A run is under way' : null;
}

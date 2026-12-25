import { MEDALS, medalsFor } from './medals';
import { loadChain } from './store';

/** What the hub says about the player's best at this booth, or null before there is one. Kept free of the engine, as the hub loads it. */
export function chainBest(): string | null {
  const { best } = loadChain();
  const won = Object.keys(MEDALS).map((id) => medalsFor(id, best[id]?.score ?? 0)).filter(Boolean);
  const gold = won.filter((n) => n === 3).length;
  const medals = (n: number, kind = '') => `${n} ${kind}${n === 1 ? 'medal' : 'medals'}`;
  if (won.length) return gold === won.length ? medals(gold, 'gold ') : `${medals(won.length)}${gold ? `, ${gold} of them gold` : ''}`;
  const top = Math.max(0, ...Object.values(best).map((b) => b.score));
  return top ? `Best score ${top.toLocaleString('en')}` : null;
}

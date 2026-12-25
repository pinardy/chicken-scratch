import type { PieceDef } from '../../game/types';
import { Check, Slider } from './fields';

/** What makes a boss of a fox. */
export function FoxFields({ p, set }: { p: PieceDef; set: (change: Partial<PieceDef>, tag: string) => void }) {
  return (
    <>
      {p.patrol && (
        <>
          <Check label="Cunning" on={Boolean(p.cunning)} onChange={(on) => set({ cunning: on || undefined }, 'cunning')} />
          {p.cunning && <p className="field-note">He hops over anything that is no taller and no longer than he is, if he has room to land.</p>}
        </>
      )}
      <Check label="Can be scared off" on={Boolean(p.nerve)} onChange={(on) => set({ nerve: on ? 3 : undefined }, 'nerve')} />
      {p.nerve && (
        <>
          <Slider label="Nerve" value={p.nerve} min={1} max={5} step={1} show={(v) => `${v} ${v === 1 ? 'hit' : 'hits'}`} onChange={(nerve) => set({ nerve }, 'hits')} />
          <p className="field-note">Only something heavy from high up is a hit: a bale from over a metre, or a good scribble from three.</p>
        </>
      )}
    </>
  );
}

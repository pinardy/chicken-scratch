import type { PieceDef } from '../../game/types';
import { NUM } from '../../editor/limits';
import { Check, Slider } from './fields';

/** For whatever can be made to need power: fans, magnets, windmills, motors on hubs, belts and gates. */
export function NeedsPower({ p, set }: { p: PieceDef; set: (change: Partial<PieceDef>, tag: string) => void }) {
  return (
    <>
      <Check label="Needs power" on={Boolean(p.wired)} onChange={(on) => set({ wired: on ? true : undefined }, 'wired')} />
      {p.wired && <p className="field-note">{p.gate ? 'It opens while power gets to it, or to the place where it stands when it is shut.' : 'It only works while power gets to it.'} Power comes from a battery, by copper ink or metal.</p>}
    </>
  );
}

export const BatteryNote = () => (
  <p className="field-note">Whatever is joined to it by copper ink or metal gets power. One line is enough. Water shorts it out.</p>
);

export function BulbFields({ p, set }: { p: PieceDef; set: (change: Partial<PieceDef>, tag: string) => void }) {
  return (
    <>
      <Slider label="Lights up" value={p.bulb!} min={NUM.bulb.min} max={NUM.bulb.max} step={0.1} show={(v) => `${v.toFixed(1)} m around`} onChange={(bulb) => set({ bulb }, 'bulb')} />
      <p className="field-note">Needs a battery, and copper ink or metal in between. At night it does what a lantern does, for as long as it is on.</p>
    </>
  );
}

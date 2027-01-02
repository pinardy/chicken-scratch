import type { PieceDef } from '../../game/types';
import { Check } from './fields';

interface Props {
  p: PieceDef;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** Whether something loose has a parachute (chutes.ts). */
export function ChuteFields({ p, onChange }: Props) {
  return (
    <Check
      label="Parachute"
      on={Boolean(p.chute)}
      onChange={(on) =>
        onChange((q) => {
          const { chute: _, ...rest } = q;
          return on ? { ...rest, chute: true } : rest;
        }, 'chute')
      }
    />
  );
}

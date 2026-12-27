import { useLayoutEffect, useRef } from 'react';
import { CATALOG, KINDS, REGIONS, type Kind, type Region } from '../../editor/catalog';
import { full } from '../../editor/ops';
import type { LevelDef } from '../../game/types';
import { FlipIcon, MudIcon, PlaceIcon, PondIcon, SketchIcon, WireIcon, ZoneIcon } from './icons';
import { paintPiece } from './scene';

function PiecePicture({ kind }: { kind: Kind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => paintPiece(ref.current!, kind, 44), [kind]);
  return <canvas ref={ref} aria-hidden />;
}

const REGION_ICONS: Record<Region, () => React.JSX.Element> = { zone: ZoneIcon, wire: WireIcon, pond: PondIcon, mud: MudIcon, flip: FlipIcon, place: PlaceIcon, sketch: SketchIcon };
/** The things most levels are made of come first; the areas follow the pieces they are used with. */
const ORDER: Array<Kind | Region> = [...KINDS, ...(Object.keys(REGIONS) as Region[])];

export function Palette({ level, onAdd }: { level: LevelDef; onAdd: (what: Kind | Region) => void }) {
  return (
    <ul className="palette" aria-label="Add to the board">
      {ORDER.map((what) => {
        const region = what in REGIONS;
        const Icon = region ? REGION_ICONS[what as Region] : null;
        const label = region ? REGIONS[what as Region].label : CATALOG[what as Kind].label;
        return (
          <li key={what}>
            <button type="button" className="palette-item" disabled={full(level, what)} onClick={() => onAdd(what)}>
              {Icon ? <Icon /> : <PiecePicture kind={what as Kind} />}
              <span>{label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

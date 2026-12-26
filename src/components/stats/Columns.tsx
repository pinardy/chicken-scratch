import type { CSSProperties, PointerEvent } from 'react';

export interface Column {
  key: string | number;
  /** How high it is, from 0 to 1. Null if there is nothing to say about it. */
  share: number | null;
  /** All of it in words. */
  text: string;
  foot?: string;
}

interface Props {
  className: string;
  label: string;
  columns: Column[];
  /** The one that is picked out. What it stands for goes under the chart. */
  at: number;
  onPick: (at: number) => void;
}

/**
 * A chart of upright columns. A finger can slide along it, a mouse only has to point, and for the keyboard and screen
 * readers it is a slider that says what each column stands for.
 */
export function Columns({ className, label, columns, at, onPick }: Props) {
  const point = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(columns.length - 1, Math.floor(((e.clientX - left) / width) * columns.length))));
  };
  return (
    <div className={`tb-chart ${className}`} style={{ '--n': columns.length } as CSSProperties} onPointerMove={point}>
      <div className="tb-columns" aria-hidden>
        {columns.map(({ key, share, foot }, i) => (
          <span key={key} className={`tb-column${i === at ? ' tb-column-at' : ''}${share === null ? ' tb-column-none' : ''}${share === 1 ? ' tb-column-full' : ''}`}>
            <span className="tb-column-room">{share !== null && share > 0 && <i style={{ height: `${Math.max(4, 100 * share)}%` }} />}</span>
            {foot !== undefined && <span className="tb-column-foot">{foot}</span>}
          </span>
        ))}
      </div>
      <input type="range" min={0} max={columns.length - 1} value={at} aria-label={label} aria-valuetext={columns[at].text} onChange={(e) => onPick(Number(e.target.value))} />
    </div>
  );
}

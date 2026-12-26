import { lazy, useEffect, useRef } from 'react';
import '../../styles/fair.css';
import { chainBest } from '../../fair/chain/best';
import { climbBest } from '../../fair/climb/best';
import { duoBest } from '../../fair/duo/best';
import { gauntletBest } from '../../fair/gauntlet/best';
import { golfBest } from '../../fair/golf/best';
import { rushBest } from '../../fair/rush/best';
import { BackIcon } from '../icons';
import type { Booth } from './booths';

/** Every booth is a screen of its own, and only fetched when somebody walks up to it. */
const SCREENS = {
  chain: lazy(() => import('./ChainBooth')),
  climb: lazy(() => import('./ClimbBooth')),
  golf: lazy(() => import('./GolfBooth')),
  duo: lazy(() => import('./DuoBooth')),
  gauntlet: lazy(() => import('./GauntletBooth')),
  rush: lazy(() => import('./RushBooth')),
};

const BOOTHS: Array<{ id: Booth; name: string; blurb: string; /** What the player did best there, in words. */ best: () => string | null }> = [
  { id: 'chain', name: 'Chain reaction', blurb: 'One shape. Score for everything it sets off.', best: chainBest },
  { id: 'climb', name: 'Endless climb', blurb: 'Keep drawing steps, and the hen keeps climbing.', best: climbBest },
  { id: 'golf', name: 'Ink golf', blurb: 'Nine holes, and every metre of ink counts.', best: golfBest },
  { id: 'duo', name: 'Two players', blurb: 'One device, two pens. Work together, or don\u2019t.', best: duoBest },
  { id: 'gauntlet', name: 'Gauntlet', blurb: 'Five levels in a row, one pot of ink, three lives.', best: gauntletBest },
  { id: 'rush', name: 'Boss rush', blurb: 'The bosses you have beaten, in a row, against the clock.', best: rushBest },
];

export interface BoothProps {
  /** Back to where the player came from: the fairground. */
  onBack: () => void;
}

interface Props {
  place: 'hub' | Booth;
  onOpen: (booth: Booth) => void;
  onBack: () => void;
}

export default function Fairground({ place, onOpen, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  /** The booth the player was at last gets the focus back. */
  const last = useRef<Booth | null>(null);
  const stalls = useRef<Partial<Record<Booth, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (place !== 'hub') {
      last.current = place;
      return;
    }
    window.scrollTo(0, 0);
    (last.current ? stalls.current[last.current] : heading.current)?.focus({ preventScroll: true });
  }, [place]);

  useEffect(() => {
    if (place !== 'hub') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place, onBack]);

  if (place !== 'hub') {
    const Screen = SCREENS[place];
    return <Screen onBack={onBack} />;
  }

  return (
    <main className="select fair">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Barn (Esc)">
        <BackIcon />
        Barn
      </button>
      <h1 className="wordmark" ref={heading} tabIndex={-1}>
        Fairground
      </h1>
      <ul className="booths">
        {BOOTHS.map(({ id, name, blurb, best }) => (
          <li key={id}>
            <button className={`booth booth-${id}`} ref={(el) => void (stalls.current[id] = el)} onClick={() => onOpen(id)}>
              <span className="booth-awning" aria-hidden />
              <strong>{name}</strong>
              <span>{blurb}</span>
              <span className="booth-best">{best() ?? 'Not played yet'}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

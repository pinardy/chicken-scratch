import type { BoothProps } from './Fairground';

/** TODO: this booth is being built. */
export default function ChainBooth({ onBack }: BoothProps) {
  return (
    <main className="play">
      <button className="btn" onClick={onBack}>
        Fairground
      </button>
    </main>
  );
}

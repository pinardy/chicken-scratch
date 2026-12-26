import { PinIcon } from './icons';

/** How many pins there are, and how many of them the player still has in hand. Nothing on levels without. */
export function PinStat({ pins, left }: { pins: number | undefined; left: number }) {
  if (pins === undefined) return null;
  return (
    <div className="stat-pins">
      <dt>Pins</dt>
      <dd>
        {Array.from({ length: pins }, (_, i) => (
          <PinIcon key={i} left={i < left} />
        ))}
      </dd>
      <dd className="par">{left} left</dd>
    </div>
  );
}

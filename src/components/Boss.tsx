import { useEffect } from 'react';
import { setDrums } from '../game/music';
import type { LevelDef } from '../game/types';

/** What marks the last level of a chapter: a tag with a fox on it, a plaque over the board as it opens, and drums. */

const FoxFace = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="fox-face">
    <path className="fox-coat" d="M2.5 1.5 8 5.5h8l5.5-4-.6 11L12 22.5 3.1 12.5z" />
    <path className="fox-cheek" d="M3.4 12.6 9.6 14l2.4 5 2.4-5 6.2-1.4L12 22z" />
    <path className="fox-line" d="m6.2 9.3 3.6 1.6M17.8 9.3l-3.6 1.6" />
    <circle className="fox-nose" cx="12" cy="20" r="1.7" />
  </svg>
);

/** On a stall in the barn and on the level's sign. Screen readers hear it from what it is on. */
export function BossTag({ size = 18 }: { size?: number }) {
  return (
    <span className="boss-tag" aria-hidden>
      <FoxFace size={size} />
      Boss
    </span>
  );
}

/** Drops in over the board when the level is opened, and is gone again before it is in anybody's way. */
export function BossPlaque({ level }: { level: LevelDef }) {
  useEffect(() => {
    if (!level.boss) return;
    setDrums(true);
    return () => setDrums(false);
  }, [level]);
  if (!level.boss) return null;
  return (
    <div className="boss-plaque" aria-hidden>
      <FoxFace size={52} />
      <span>Boss</span>
      <strong>{level.title}</strong>
    </div>
  );
}

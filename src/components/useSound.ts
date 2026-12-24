import { useSyncExternalStore } from 'react';
import { isMusicOn, setMusicOn, subscribeMusic } from '../game/music';
import { lessMotion, setLessMotion, subscribeMotion } from '../game/motion';
import { isSoundOn, isVibrationOn, setSoundOn, setVibrationOn, subscribeSound, subscribeVibration } from '../game/sound';

/** The settings, shared by every screen and saved between visits. This one is the sound effects. */
export function useSound(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeSound, isSoundOn);
  return [on, () => setSoundOn(!on)];
}

/** Background music setting, separate from the sound effects. */
export function useMusic(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeMusic, isMusicOn);
  return [on, () => setMusicOn(!on)];
}

export function useVibration(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeVibration, isVibrationOn);
  return [on, () => setVibrationOn(!on)];
}

/** Whether to leave out movement that is only for show. */
export function useLessMotion(): [boolean, () => void] {
  const less = useSyncExternalStore(subscribeMotion, lessMotion);
  return [less, () => setLessMotion(!less)];
}

import { useSyncExternalStore } from 'react';
import { isMusicOn, setMusicOn, subscribeMusic } from '../game/music';
import { isSoundOn, setSoundOn, subscribeSound } from '../game/sound';

/** Sound + vibration setting, shared by every screen and saved between visits. */
export function useSound(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeSound, isSoundOn);
  return [on, () => setSoundOn(!on)];
}

/** Background music setting, separate from the sound effects. */
export function useMusic(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeMusic, isMusicOn);
  return [on, () => setMusicOn(!on)];
}

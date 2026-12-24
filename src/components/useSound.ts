import { useSyncExternalStore } from 'react';
import { isSoundOn, setSoundOn, subscribeSound } from '../game/sound';

/** Sound + vibration setting, shared by every screen and saved between visits. */
export function useSound(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeSound, isSoundOn);
  return [on, () => setSoundOn(!on)];
}

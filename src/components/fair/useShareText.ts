import { useCallback, useState } from 'react';

/** Sending a few lines of text to a friend, or copying them where there is no share sheet. `said` is what came of it, for the player to read. */
export function useShareText(text: () => string) {
  const [said, setSaid] = useState('');
  const share = useCallback(async () => {
    try {
      if (typeof navigator.share === 'function') return await navigator.share({ text: text() });
      await navigator.clipboard.writeText(text());
      setSaid('Copied. Paste it to a friend.');
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setSaid('Your browser won\u2019t share it. A screenshot will do.');
    }
  }, [text]);
  return { share, said };
}

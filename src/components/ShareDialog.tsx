import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import '../styles/share.css';
import type { Attempt } from '../game/undo';
import { PICTURE, makePicture } from '../share/picture';
import { boast, fileName, starsText, shapesText, timeText, type Win } from '../share/words';
import { CopyIcon, SaveIcon, ShareIcon } from './editor/icons';
import { PaperDialog } from './PaperDialog';

interface Props {
  game: Attempt;
  win: Win;
  /** The button that opened it. */
  from: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** The finished picture, in every form the buttons need: sharing and copying have to happen right inside the tap. */
interface Ready {
  blob: Blob;
  url: string;
  share: ShareData;
}

const canCopy = () =>
  typeof ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function' && (ClipboardItem.supports?.('image/png') ?? true);

const canShare = (data: ShareData) => typeof navigator.share === 'function' && (navigator.canShare?.(data) ?? false);

const SCRAMBLED = 'Your browser keeps pictures made on a page to itself, so there is nothing to share here. A screenshot will do.';
const BROKEN = 'The picture didn\u2019t come out, sorry. A screenshot will do.';

/** A picture of the win, and ways to pass it on. */
export function ShareDialog({ game, win, from, onClose }: Props) {
  const actions = useRef<HTMLDivElement>(null);
  const [hide, setHide] = useState(win.daily !== undefined);
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState('');
  const [said, setSaid] = useState('');
  // The win doesn't change while the dialog is open, but it is a new object on every render around it.
  const [{ result, title, number, link, daily }] = useState(win);

  useEffect(() => actions.current?.querySelector('button')?.focus(), []);

  useEffect(() => {
    let live = true;
    let url = '';
    setReady(null);
    const about: Win = { result, title, number, link, daily };
    makePicture(game, about, hide)
      .then((blob) => {
        if (!live) return;
        if (!blob) return setFailed(SCRAMBLED);
        url = URL.createObjectURL(blob);
        const file = new File([blob], fileName(number, daily), { type: 'image/png' });
        setReady({ blob, url, share: { files: [file], text: boast(about) } });
      })
      .catch(() => live && setFailed(BROKEN));
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [game, hide, result, title, number, link, daily]);

  const share = async ({ share }: Ready) => {
    try {
      await navigator.share(share);
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setSaid('That didn\u2019t work. Save the picture and send it yourself.');
    }
  };
  const copy = async ({ blob }: Ready) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setSaid('Copied. Paste it to a friend.');
    } catch {
      setSaid('Your browser won\u2019t copy it. Save the picture instead.');
    }
  };
  const save = ({ url }: Ready) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(number, daily);
    a.click();
    setSaid('Look for it in your downloads.');
  };

  // Only what this browser can do, the quickest first.
  const ways: Array<[ReactNode, (r: Ready) => void]> = [];
  if (sharesFiles()) ways.push([<><ShareIcon />Share</>, share]);
  if (canCopy()) ways.push([<><CopyIcon />Copy picture</>, copy]);
  ways.push([<><SaveIcon />Save picture</>, save]);

  return (
    <PaperDialog title="Share your win" className="share" from={from} onClose={onClose}>
      <div className="share-picture" style={{ aspectRatio: `${PICTURE.w} / ${PICTURE.h}` }} aria-busy={!ready && !failed}>
        {ready && (
          <img
            src={ready.url}
            alt={`${title}: ${starsText(result.stars)}, ${result.star === undefined ? shapesText(result.shapes) : `star ${result.star ? 'touched' : 'missed'}`}, ${timeText(result.time)}${hide ? '' : ', with your drawing'}`}
          />
        )}
      </div>
      <div className="share-side">
        {failed ? (
          <p role="alert">{failed}</p>
        ) : (
          <>
            <label className="share-hide">
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
              <span>
                Hide my drawing
                <small>So it doesn’t give the answer away</small>
              </span>
            </label>
            <div className="share-actions" ref={actions}>
              {ways.map(([label, go], i) => (
                <button key={i} type="button" className={`btn${i === 0 ? ' btn-primary' : ''}`} aria-disabled={!ready} onClick={() => ready && go(ready)}>
                  {label}
                </button>
              ))}
            </div>
            <p className="share-note" role="status">
              {said || 'Made on your device. Nothing is uploaded.'}
            </p>
          </>
        )}
      </div>
    </PaperDialog>
  );
}

/** Whether this browser can share a picture at all, asked with an empty one. */
function sharesFiles(): boolean {
  try {
    return canShare({ files: [new File([], 'a.png', { type: 'image/png' })], text: '' });
  } catch {
    return false;
  }
}

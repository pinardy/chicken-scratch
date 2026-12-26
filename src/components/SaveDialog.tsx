import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import '../styles/save.css';
import { CARRIED } from '../save/carried';
import { DEVICE, EASY_TO_COPY, after, before, beforeValues, load, makeCode, openCode, summaryOf, undo, valuesIn, type How, type Opened, type Summary, type Values } from '../save/code';
import { startAgain, type News } from '../save/door';
import { MOST_TEXT } from '../save/format';
import { ROWS, WHY, fileName, fileText, inShort, lettersText, whenText } from '../save/words';
import { CopyIcon, SaveIcon, ShareIcon } from './editor/icons';
import { PaperDialog } from './PaperDialog';

interface Props {
  /** The button that opened it. */
  from: RefObject<HTMLElement | null>;
  /** A game was loaded a moment ago, and the page has started again since. */
  news: News | null;
  onClose: () => void;
}

/** A code that was read, and what it would do. */
interface Code {
  opened: Extract<Opened, { ok: true }>;
  holds: Summary;
  /** What there would be with it added to what is here. */
  both: Summary;
  /** There is nothing here that the code doesn't have, so there is nothing to choose. */
  fresh: boolean;
}

/** Where the player is with a code they brought. */
type Step =
  | { at: 'start' }
  | { at: 'look'; code: Code }
  | { at: 'sure'; code: Code }
  /** There was no room to keep what is here for Undo. */
  | { at: 'no room'; code: Code; how: How }
  /** Taking back a load of some time ago: what was played since would go. */
  | { at: 'back'; then: Summary; when: number };

/** The codes for what is here: one to copy, and one with everything in it for a file. They are the same unless that is too long. */
interface Ready {
  copy: string;
  whole: string;
  /** What the one to copy does without. */
  left: string[];
  at: number;
}

const NEWS: Record<News, string> = {
  add: 'The code is in. This is your game now:',
  replace: 'The code is in, in place of what was here. This is your game now:',
  undo: 'Taken back. Everything is as it was before the code:',
};

const same = (a: Values, b: Values): boolean => a.size === b.size && [...a].every(([k, v]) => b.has(k) && JSON.stringify(b.get(k)) === JSON.stringify(v));

const fileOf = ({ whole, at }: Ready) => new File([fileText(whole, at)], fileName(at), { type: 'text/plain' });

/** Back up or move the game: make a code of what is here, or load one. */
export function SaveDialog({ from, news, onClose }: Props) {
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [ready, setReady] = useState<Ready | null>(null);
  const [said, setSaid] = useState('');
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const [here] = useState(() => summaryOf(valuesIn(DEVICE)));
  const [kept] = useState(() => before(DEVICE));
  const mine = useRef<HTMLTextAreaElement>(null);
  const theirs = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    let live = true;
    const at = Date.now();
    void (async () => {
      const short = await makeCode(DEVICE, at, { most: EASY_TO_COPY });
      const whole = short.left.length ? (await makeCode(DEVICE, at)).code : short.code;
      if (live) setReady({ copy: short.code, whole, left: short.left, at });
    })().catch(() => live && setSaid('The code didn\u2019t come out, sorry. Close this and try again.'));
    return () => {
      live = false;
    };
  }, []);

  // Each step begins at its top, where it says what it is. A frame later, as the sheet opens after this has run.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true });
      top.current?.closest('dialog')?.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  // ---- a code of what is here

  const copy = async ({ copy: code }: Ready) => {
    try {
      await navigator.clipboard.writeText(code);
      setSaid('Copied. Paste it somewhere safe, such as a note or a message to yourself.');
    } catch {
      // Older browsers, and pages that aren't allowed the clipboard.
      mine.current?.select();
      setSaid(document.execCommand?.('copy') ? 'Copied. Paste it somewhere safe.' : 'Your browser won\u2019t copy it. It is selected: copy it yourself, or save it as a file.');
    }
  };
  const save = (r: Ready) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(fileOf(r));
    a.download = fileName(r.at);
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    setSaid('Look for it in your downloads, and keep it somewhere safe.');
  };
  const canShareFile = (r: Ready) => typeof navigator.share === 'function' && (navigator.canShare?.({ files: [fileOf(r)] }) ?? false);
  const share = async (r: Ready) => {
    try {
      await navigator.share(canShareFile(r) ? { files: [fileOf(r)] } : { text: r.copy });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setSaid('That didn\u2019t work. Copy the code or save the file instead.');
    }
  };

  // ---- a code from elsewhere

  const look = (from: string) => {
    const opened = openCode(from, Date.now());
    if (!opened.ok) return setWrong(WHY[opened.why]);
    setWrong('');
    const both = after(DEVICE, opened.values, 'add');
    setStep({ at: 'look', code: { opened, holds: summaryOf(opened.values), both: summaryOf(both), fresh: same(both, opened.values) } });
  };
  const pick = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      // Before it is read: a film is not a save.
      if (picked.size > MOST_TEXT) return setWrong(WHY.big);
      const read = await picked.text();
      setText(read.length > 2000 ? '' : read);
      look(read);
    } catch {
      setWrong('That file couldn\u2019t be read. Nothing was changed.');
    } finally {
      // So that the same file can be picked again.
      if (file.current) file.current.value = '';
    }
  };
  const put = async (code: Code, how: How, keep = true) => {
    setBusy(true);
    const went = await load(DEVICE, code.opened.values, how, Date.now(), { keep });
    if (went === 'done') return startAgain(how);
    setBusy(false);
    if (went === 'no room') return setStep({ at: 'no room', code, how });
    setWrong('This device wouldn\u2019t take it: its storage is full or switched off. Nothing was changed.');
    setStep({ at: 'start' });
  };
  const askBack = () => {
    const then = beforeValues(DEVICE);
    // Right after a load there is nothing newer to lose.
    if (news || !then || !kept) return back();
    setStep({ at: 'back', then: summaryOf(then), when: kept.at });
  };
  const back = () => {
    setBusy(true);
    if (undo(DEVICE)) return startAgain('undo');
    setBusy(false);
    setWrong('That couldn\u2019t be taken back, sorry. Nothing was changed.');
    setStep({ at: 'start' });
  };

  const title = 'Back up or move your game';

  if (step.at === 'back') {
    return (
      <PaperDialog title={title} className="save" from={from} onClose={onClose}>
        <div className="save-step" ref={top} tabIndex={-1} aria-labelledby={`${id}-back`}>
          <h3 id={`${id}-back`}>Undo that load?</h3>
          <p>
            Your game goes back to how it was before the code was loaded on {whenText(step.when)}, with {inShort(step.then)}.
          </p>
          <p>What you have done since then goes with it. Now you have {inShort(here)}.</p>
          <div className="save-choices">
            <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={() => !busy && back()}>
              Yes, undo it
            </button>
            <button type="button" className="btn" onClick={() => setStep({ at: 'start' })}>
              No, go back
            </button>
          </div>
        </div>
      </PaperDialog>
    );
  }

  if (step.at !== 'start') {
    const { code } = step;
    const { opened, holds: inCode, both, fresh } = code;
    return (
      <PaperDialog title={title} className="save" from={from} onClose={onClose}>
        {step.at === 'look' && (
          <div className="save-step" ref={top} tabIndex={-1} aria-labelledby={`${id}-look`}>
            <h3 id={`${id}-look`}>What this code holds</h3>
            <p>
              {opened.made === null ? 'It doesn\u2019t say when it was made.' : `It was made on ${whenText(opened.made)}.`}
              {opened.newer && ' Part of it is from a newer version of the game, and that part can\u2019t be loaded here.'}
            </p>
            <table className="save-table">
              <thead>
                <tr>
                  <td />
                  <th scope="col">In the code</th>
                  <th scope="col">Here now</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([name, of]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>{of(inCode).toLocaleString('en-GB')}</td>
                    <td>{of(here).toLocaleString('en-GB')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>Nothing has changed yet. Sound and other settings stay as they are on this device.</p>
            <div className="save-choices">
              {fresh ? (
                <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={() => !busy && put(code, 'add')}>
                  Load this game
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-primary" aria-disabled={busy} aria-describedby={`${id}-add`} onClick={() => !busy && put(code, 'add')}>
                    Add to what is here
                  </button>
                  <small id={`${id}-add`}>The best of both, and nothing is lost. You would have {inShort(both)}.</small>
                  <button type="button" className="btn" aria-disabled={busy} aria-describedby={`${id}-replace`} onClick={() => !busy && setStep({ at: 'sure', code })}>
                    Replace what is here
                  </button>
                  <small id={`${id}-replace`}>What is here goes, and the code comes in its place.</small>
                </>
              )}
              <button type="button" className="btn" onClick={() => setStep({ at: 'start' })}>
                Not now
              </button>
            </div>
          </div>
        )}
        {step.at === 'sure' && (
          <div className="save-step" ref={top} tabIndex={-1} aria-labelledby={`${id}-sure`}>
            <h3 id={`${id}-sure`}>Replace what is here?</h3>
            <p>
              The game on this device, with {inShort(here)}, makes way for the one in the code, with {inShort(inCode)}. Sound and other settings stay as they are.
            </p>
            <p>You can take it back afterwards with Undo.</p>
            <div className="save-choices">
              <button type="button" className="btn btn-primary" aria-disabled={busy} onClick={() => !busy && put(code, 'replace')}>
                Yes, replace it
              </button>
              <button type="button" className="btn" onClick={() => setStep({ at: 'look', code })}>
                No, go back
              </button>
            </div>
          </div>
        )}
        {step.at === 'no room' && (
          <div className="save-step" ref={top} tabIndex={-1} aria-labelledby={`${id}-room`}>
            <h3 id={`${id}-room`}>No room for Undo</h3>
            <p>This device has no room left to keep a copy of what is here, so a load couldn’t be taken back. Nothing has changed yet.</p>
            <p>To be safe, go back and save a code of what is here first.</p>
            <div className="save-choices">
              <button type="button" className="btn" onClick={() => setStep({ at: 'start' })}>
                Go back
              </button>
              <button type="button" className="btn" aria-disabled={busy} onClick={() => !busy && put(code, step.how, false)}>
                Load it without Undo
              </button>
            </div>
          </div>
        )}
      </PaperDialog>
    );
  }

  const leftOut = ready?.left.map((key) => CARRIED.find((c) => c.key === key)?.what ?? 'some extras') ?? [];
  // Only what this browser can do.
  const shares = typeof navigator.share === 'function';

  return (
    <PaperDialog title={title} className="save" from={from} onClose={onClose}>
      <div className="save-step" ref={top} tabIndex={-1} aria-label={title}>
        {news && (
          <p className="save-news" role="status">
            {NEWS[news]} {inShort(here)}.
          </p>
        )}
        {kept && news !== 'undo' && (
          <div className="save-undo">
            <p>
              A code was loaded here on {whenText(kept.at)}. What was here before is kept until the next one.
            </p>
            <button type="button" className="btn" aria-disabled={busy} onClick={() => !busy && askBack()}>
              Undo that load
            </button>
          </div>
        )}
        <section aria-labelledby={`${id}-make`}>
          <h3 id={`${id}-make`}>Your game as a code</h3>
          <p>Your stars, feathers, hens and hats, the levels you made and your records, as one piece of text. Keep it somewhere safe, or load it on another phone or computer.</p>
          <textarea
            ref={mine}
            className="save-code"
            readOnly
            rows={3}
            spellCheck={false}
            aria-label="Your code"
            aria-busy={!ready}
            value={ready?.copy ?? ''}
            onFocus={(e) => e.currentTarget.select()}
          />
          <small>
            {ready ? `${lettersText(ready.copy.length)}, for ${inShort(here)}.` : 'Making it\u2026'}
            {leftOut.length > 0 && ` It would be too long to copy with ${leftOut.join(' and ')}, so the code does without. The file has everything.`}
            {ready && leftOut.length === 0 && ready.copy.length > EASY_TO_COPY && ' That is long for a message. The file is the safer way.'}
          </small>
          <div className="save-actions">
            <button type="button" className="btn btn-primary" aria-disabled={!ready} onClick={() => ready && copy(ready)}>
              <CopyIcon />
              Copy code
            </button>
            <button type="button" className="btn" aria-disabled={!ready} onClick={() => ready && save(ready)}>
              <SaveIcon />
              Save as a file
            </button>
            {shares && (
              <button type="button" className="btn" aria-disabled={!ready} onClick={() => ready && share(ready)}>
                <ShareIcon />
                Share
              </button>
            )}
          </div>
          <p className="save-said" role="status">
            {said}
          </p>
        </section>
        <section aria-labelledby={`${id}-load`}>
          <h3 id={`${id}-load`}>Load a code</h3>
          <label htmlFor={`${id}-theirs`}>Paste a code here, or pick the file. You will see what is in it before anything changes.</label>
          <textarea
            ref={theirs}
            id={`${id}-theirs`}
            className="save-code"
            rows={3}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            placeholder={'CHICKEN1\u2026'}
            value={text}
            aria-invalid={wrong !== ''}
            aria-describedby={`${id}-wrong`}
            onChange={(e) => {
              setText(e.target.value);
              setWrong('');
            }}
          />
          <div className="save-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (text.trim()) return look(text);
                setWrong('There is no code here yet. Paste one first, or pick the file.');
                theirs.current?.focus();
              }}
            >
              Look at the code
            </button>
            <button type="button" className="btn" onClick={() => file.current?.click()}>
              Pick the file
            </button>
            <input ref={file} type="file" accept=".txt,text/plain" hidden tabIndex={-1} aria-label="A file with a code" onChange={(e) => void pick(e.target.files?.[0])} />
          </div>
          <p id={`${id}-wrong`} className="save-wrong" role="alert">
            {wrong}
          </p>
        </section>
      </div>
    </PaperDialog>
  );
}

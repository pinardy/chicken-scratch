import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { canVibrate } from '../game/sound';
import { loadSaveDialog, newsTold, takeNews } from '../save/door';
import { GearIcon, MotionIcon, MusicIcon, SoundIcon, TagIcon, VibrationIcon } from './icons';
import { PaperDialog } from './PaperDialog';
import { SoundBoardRow } from './SoundBoardRow';
import { useLessMotion, useMusic, useSound, useVibration } from './useSound';

/** The gear, and the sheet it opens. The same on every screen. */
export function SettingsButton({ onOpen }: { onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
  // Backing up is a sheet of its own, and only fetched when it is asked for.
  const [SaveDialog, setSaveDialog] = useState<Awaited<ReturnType<typeof loadSaveDialog>>['SaveDialog'] | null>(null);
  const [failed, setFailed] = useState(false);
  const openSave = async () => {
    try {
      const { SaveDialog } = await loadSaveDialog();
      setSaveDialog(() => SaveDialog);
      setOpen(false);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  // A game has just been loaded, and the page started again: say how that went.
  useEffect(() => void (takeNews() && openSave()), []);
  return (
    <>
      <button
        ref={gear}
        className="btn"
        aria-haspopup="dialog"
        aria-label="Settings"
        title="Settings"
        onClick={() => {
          onOpen?.();
          setOpen(true);
        }}
      >
        <GearIcon />
      </button>
      {open && <SettingsSheet from={gear} onClose={() => setOpen(false)} onSave={openSave} failed={failed} />}
      {SaveDialog && (
        <SaveDialog
          from={gear}
          news={takeNews()}
          onClose={() => {
            newsTold();
            setSaveDialog(null);
          }}
        />
      )}
    </>
  );
}

interface SheetProps {
  from: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSave: () => void;
  /** The sheet for backing up didn't come. */
  failed: boolean;
}

function SettingsSheet({ from, onClose, onSave, failed }: SheetProps) {
  const [music, toggleMusic] = useMusic();
  const [sound, toggleSound] = useSound();
  const [vibration, toggleVibration] = useVibration();
  const [less, toggleLess] = useLessMotion();
  return (
    <PaperDialog title="Settings" className="settings" from={from} onClose={onClose}>
      <div className="settings-rows">
        <Switch icon={<MusicIcon on={music} />} label="Music" on={music} onToggle={toggleMusic} />
        <Switch icon={<SoundIcon on={sound} />} label="Sound effects" on={sound} onToggle={toggleSound} />
        {canVibrate && <Switch icon={<VibrationIcon />} label="Vibration" on={vibration} onToggle={toggleVibration} />}
        <Switch icon={<MotionIcon />} label="Less movement" note="Stills what only moves for show" on={less} onToggle={toggleLess} />
        <SoundBoardRow />
        <button type="button" className="setting setting-go" aria-haspopup="dialog" onClick={onSave}>
          <TagIcon />
          <span className="setting-name">
            Back up or move your game
            <small role={failed ? 'alert' : undefined}>{failed ? 'That didn\u2019t load. Try again when you are online.' : 'A code that holds your stars and levels'}</small>
          </span>
          <span className="setting-arrow" aria-hidden>
            {'\u203a'}
          </span>
        </button>
      </div>
      <section className="settings-keys">
        <h3>Keys while playing</h3>
        <dl>
          {KEYS.map(([what, ...keys]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </PaperDialog>
  );
}

const KEYS: Array<[what: string, ...keys: string[]]> = [
  ['Undo', 'U'],
  ['Restart', 'R'],
  ['Hint', 'H'],
  ['Fast-forward', 'F'],
  ['Let go', 'Space'],
  ['Back to the last flag', 'G'],
  ['Scroll', 'PgUp', 'PgDn'],
  ['Pick an ink', '1\u20139'],
  ['Next after a win', 'Enter'],
  ['Other levels', '[', ']'],
  ['Back', 'Esc'],
];

interface SwitchProps {
  icon: ReactNode;
  label: string;
  note?: string;
  on: boolean;
  onToggle: () => void;
}

/** One setting. The whole row is the switch; it says "On" or "Off" as well as sliding over. */
function Switch({ icon, label, note, on, onToggle }: SwitchProps) {
  const id = useId();
  return (
    <button role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={note && `${id}-note`} className="setting" onClick={onToggle}>
      {icon}
      <span className="setting-name">
        <span id={id}>{label}</span>
        {note && <small id={`${id}-note`}>{note}</small>}
      </span>
      <span className="setting-switch" aria-hidden>
        <span>{on ? 'On' : 'Off'}</span>
      </span>
    </button>
  );
}

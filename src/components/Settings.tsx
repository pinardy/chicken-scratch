import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { canVibrate } from '../game/sound';
import { GearIcon, MotionIcon, MusicIcon, SoundIcon, VibrationIcon } from './icons';
import { useModal } from './modal';
import { useLessMotion, useMusic, useSound, useVibration } from './useSound';

/** The gear, and the sheet it opens. The same on every screen. */
export function SettingsButton({ onOpen }: { onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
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
      {open &&
        // Out of the panel, or the styles for the buttons in it would reach the ones in here.
        createPortal(
          <SettingsSheet
            onClose={() => {
              setOpen(false);
              // Browsers do this by themselves, except the ones that never focused the gear when it was tapped.
              gear.current?.focus({ preventScroll: true });
            }}
          />,
          document.body,
        )}
    </>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const heading = useId();
  /** Whether the press now ending began on the backdrop. Sliding off the sheet is not a tap beside it. */
  const outside = useRef(false);
  const [music, toggleMusic] = useMusic();
  const [sound, toggleSound] = useSound();
  const [vibration, toggleVibration] = useVibration();
  const [less, toggleLess] = useLessMotion();
  useModal();

  useEffect(() => {
    const el = sheet.current!;
    if (!el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={sheet}
      className="settings"
      aria-labelledby={heading}
      onClose={onClose}
      // The paper inside covers all of the dialog, so what lands on the dialog itself landed on its backdrop.
      onPointerDown={(e) => (outside.current = e.target === e.currentTarget)}
      onClick={(e) => outside.current && e.target === e.currentTarget && sheet.current?.close()}
    >
      <div className="settings-paper">
        <h2 id={heading}>Settings</h2>
        <div className="settings-rows">
          <Switch icon={<MusicIcon on={music} />} label="Music" on={music} onToggle={toggleMusic} />
          <Switch icon={<SoundIcon on={sound} />} label="Sound effects" on={sound} onToggle={toggleSound} />
          {canVibrate && <Switch icon={<VibrationIcon />} label="Vibration" on={vibration} onToggle={toggleVibration} />}
          <Switch icon={<MotionIcon />} label="Less movement" note="Stills what only moves for show" on={less} onToggle={toggleLess} />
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
        <button className="settings-done" onClick={() => sheet.current?.close()}>
          Done
        </button>
      </div>
    </dialog>
  );
}

const KEYS: Array<[what: string, ...keys: string[]]> = [
  ['Undo', 'U'],
  ['Restart', 'R'],
  ['Hint', 'H'],
  ['Fast-forward', 'F'],
  ['Let go', 'Space'],
  ['Pick an ink', '1\u20135'],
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

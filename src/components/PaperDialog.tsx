import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from './modal';

interface Props {
  title: string;
  className: string;
  /** The button that opened it, which gets the focus back. */
  from: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A sheet of paper laid over the whole game, with its title on a wooden sign. The Close button, Esc and a tap
 * beside it all put it away. The game waits for as long as it is there.
 */
export function PaperDialog({ title, className, from, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  /** Whether the press now ending began on the backdrop. Sliding off the paper is not a tap beside it. */
  const outside = useRef(false);
  useModal();

  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
  }, []);

  // Out of where it was opened from, or the styles for the buttons there would reach the ones in here.
  return createPortal(
    <dialog
      ref={dialog}
      className={`paper ${className}`}
      aria-labelledby={heading}
      onClose={(e) => {
        // React hands the `close` of a dialog opened from this one on to this one, which stays.
        if (e.target !== dialog.current) return;
        onClose();
        // Browsers do this by themselves, except the ones that never focused the button when it was tapped.
        from.current?.focus({ preventScroll: true });
      }}
      // The card covers all of the dialog, so what lands on the dialog itself landed on its backdrop.
      onPointerDown={(e) => {
        outside.current = e.target === dialog.current;
      }}
      onClick={(e) => outside.current && e.target === dialog.current && dialog.current.close()}
    >
      <div className="paper-card">
        <h2 id={heading}>{title}</h2>
        {children}
        <button type="button" className="btn paper-close" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

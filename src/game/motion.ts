/**
 * Whether to keep movement that is only there for show to a minimum. It follows the device's own setting until the
 * player picks one here. The choice is also on the page as `data-motion`, for the stylesheets.
 */
const KEY = 'chicken-scratch.motion.v1';
const device = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)');
const listeners = new Set<() => void>();

function saved(): boolean | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'less' ? true : value === 'full' ? false : null;
  } catch {
    return null;
  }
}

let picked = saved();

export const lessMotion = (): boolean => picked ?? device?.matches ?? false;

function show(): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.motion = lessMotion() ? 'less' : 'full';
}

function changed(): void {
  show();
  listeners.forEach((fn) => fn());
}

export function setLessMotion(value: boolean): void {
  picked = value;
  try {
    localStorage.setItem(KEY, value ? 'less' : 'full');
  } catch {
    /* lasts for this visit only */
  }
  changed();
}

export function subscribeMotion(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

device?.addEventListener?.('change', () => picked === null && changed());
show();

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEG } from '../game/geometry';

/** Tipping the board by tipping the phone. Browsers leave the motion sensor out on pages that aren't secure, and most computers have none. */
const KEY = 'chicken-scratch.tilt-phone.v1';
/** A phone this close to level is level (degrees). */
const DEAD = 3;
/** It goes in steps of this many degrees, and has to be this far off the last one to go to another. */
const NOTCH = 2;
const STICK = 1.4;
/** How long to wait for a first reading (ms). */
const PATIENCE = 2000;
/** Browsers that know of no sensor say so within this time (ms), if they say anything. */
const SOON = 500;

interface Reading {
  beta: number | null;
  gamma: number | null;
}

/**
 * How far the right side of the screen is down, in degrees, or with minus the left side. `turned` is `screen.orientation.angle`. It
 * comes to the same whether the phone lies flat or is held up, and it doesn't matter which way the player faces.
 */
export function leanOfPhone(beta: number, gamma: number, turned = 0): number {
  const [b, g, t] = [beta * DEG, gamma * DEG, turned * DEG];
  // Which way is down, along the two sides of the phone, and what of that is to the right as the player sees it.
  const [x, y] = [Math.cos(b) * Math.sin(g), -Math.sin(b)];
  return Math.asin(Math.max(-1, Math.min(1, x * Math.cos(t) - y * Math.sin(t)))) / DEG;
}

/** How far the board should go: `lean` as it is now, `level` as it was when the player said that this is level, and `was` the last answer. */
export function tipFor(lean: number, level: number, was: number, most: number): number {
  const by = lean - level;
  const to = Math.abs(by) < DEAD ? 0 : by;
  if (Math.abs(to) >= most) return Math.sign(to) * most;
  if (Math.abs(to - was) < STICK) return was;
  return Math.round(to / NOTCH) * NOTCH + 0;
}

type Asks = { requestPermission?: () => Promise<string> };
/**
 * What asks the player whether the page may use the sensor. It only works in answer to a tap. An iPhone gives no readings without it.
 * Other browsers may have it as well and give readings all the same, so where those come nobody is asked.
 */
const asker = () => (typeof DeviceOrientationEvent === 'undefined' ? undefined : (DeviceOrientationEvent as unknown as Asks).requestPermission);
const turnedBy = () => window.screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;

function wanted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}
function want(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* lasts for this level only */
  }
}

/** `onTip` hears how far to tip the board whenever that changes. */
export function useDeviceTilt(most: number, onTip: (angle: number) => void) {
  /** Whether there is a sensor to offer, as far as can be told. */
  const [offered, setOffered] = useState(false);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState('');
  /** Whether to listen. Without a player who wants it, only until it is clear whether there is a sensor. */
  const [listening, setListening] = useState(false);
  /** Readings have come, so there is nothing to ask for. */
  const seen = useRef(false);
  const state = useRef({ on: false, level: null as number | null, tip: 0 });
  const tell = useRef(onTip);
  tell.current = onTip;

  const turnOn = useCallback((value: boolean) => {
    state.current = { on: value, level: null, tip: 0 };
    setOn(value);
    if (!value) tell.current(0);
  }, []);

  useEffect(() => {
    if (!most || typeof DeviceOrientationEvent === 'undefined') return;
    setListening(true);
    if (!asker() || !navigator.maxTouchPoints) return;
    // Not a word, not even that there is no sensor: that is how it is on an iPhone before it has been asked for.
    const timer = setTimeout(() => setOffered(true), SOON);
    const none = ({ beta }: Reading) => beta === null && clearTimeout(timer);
    window.addEventListener('deviceorientation', none);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('deviceorientation', none);
    };
  }, [most]);

  useEffect(() => {
    if (!listening) return;
    let wants = wanted();
    const onReading = ({ beta, gamma }: Reading) => {
      // Without a sensor there may be a single empty reading.
      if (beta === null || gamma === null) return;
      seen.current = true;
      setOffered(true);
      const now = state.current;
      if (wants && !now.on) turnOn(true);
      wants = false;
      if (!state.current.on) {
        setListening(false);
        return;
      }
      const lean = leanOfPhone(beta, gamma, turnedBy());
      const s = state.current;
      s.level ??= lean;
      const tip = tipFor(lean, s.level, s.tip, most);
      if (tip === s.tip) return;
      s.tip = tip;
      tell.current(tip);
    };
    // Once the screen has turned, the phone is held in another way altogether.
    const again = () => {
      state.current.level = null;
    };
    window.addEventListener('deviceorientation', onReading);
    window.addEventListener('orientationchange', again);
    window.screen.orientation?.addEventListener?.('change', again);
    return () => {
      window.removeEventListener('deviceorientation', onReading);
      window.removeEventListener('orientationchange', again);
      window.screen.orientation?.removeEventListener?.('change', again);
    };
  }, [listening, most, turnOn]);

  // Allowed, but nothing comes.
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => {
      if (state.current.level !== null) return;
      turnOn(false);
      setNote('No word from the motion sensor. The Tip buttons work just as well.');
    }, PATIENCE);
    return () => clearTimeout(timer);
  }, [on, turnOn]);

  // It has been read by then.
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 7000);
    return () => clearTimeout(timer);
  }, [note]);

  /** Only ever from a tap or a click. */
  const toggle = useCallback(async () => {
    if (state.current.on) {
      want(false);
      return turnOn(false);
    }
    setNote('');
    const ask = asker();
    if (ask && !seen.current) {
      // Refused, or not asked in the right way: either way there is no sensor for us.
      const answer = await ask.call(DeviceOrientationEvent).catch(() => 'denied');
      if (answer !== 'granted') return setNote('The phone keeps its motion sensor to itself. No harm done: the Tip buttons work just as well.');
    }
    want(true);
    turnOn(true);
    setListening(true);
    setNote('The way you hold it now is level. Tip it left or right.');
  }, [turnOn]);

  return { offered, on, note, toggle };
}

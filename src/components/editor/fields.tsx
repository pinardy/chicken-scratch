import { useId, useState, type ReactNode } from 'react';
import { snapAngle } from '../../editor/handles';

/** The few kinds of control the editor's trays are made of. */

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value in words, for eyes and screen readers. */
  show: (v: number) => string;
  onChange: (v: number) => void;
}

export function Slider({ label, value, min, max, step, show, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="field field-slider">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        // A shared level may be outside what the slider offers. It stays that way until the slider is touched.
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={show(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output htmlFor={id}>{show(value)}</output>
    </div>
  );
}

export const m = (v: number) => `${Number(v.toFixed(2))} m`;
export const deg = (v: number) => `${Math.round(v)}°`;

/** Which way a piece is turned. Upright is no angle at all. */
export function Turned({ angle = 0, onChange }: { angle?: number; onChange: (angle: number | undefined) => void }) {
  return <Slider label="Turned" value={angle} min={-180} max={180} step={1} show={deg} onChange={(a) => onChange(snapAngle(a) || undefined)} />;
}

interface ChoiceProps<T> {
  label: string;
  options: Array<{ value: T; label: ReactNode }>;
  /** More than one can be on for a list of inks. */
  value: T | T[];
  onChange: (v: T) => void;
}

export function Choice<T extends string | number | boolean>({ label, options, value, onChange }: ChoiceProps<T>) {
  const id = useId();
  return (
    <div className="field field-choice" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div className="choices">
        {options.map((o) => {
          const on = Array.isArray(value) ? value.includes(o.value) : value === o.value;
          return (
            <button key={String(o.value)} type="button" className="choice" aria-pressed={on} onClick={() => onChange(o.value)}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Check({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="field field-check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

interface TextProps {
  label: string;
  value: string;
  max: number;
  placeholder?: string;
  lines?: number;
  onChange: (v: string) => void;
}

/**
 * While it has the focus the field keeps the text exactly as typed. The level gets a tidied copy each time,
 * and writing that back mid-word would eat spaces and upset keyboards that compose letters.
 */
export function TextField({ label, value, max, placeholder, lines = 1, onChange }: TextProps) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const shared = {
    id,
    value: typed ?? value,
    maxLength: max,
    placeholder,
    autoComplete: 'off',
    onFocus: () => setTyped(value),
    onBlur: () => setTyped(null),
    onChange: (e: { target: { value: string } }) => {
      setTyped(e.target.value);
      onChange(e.target.value);
    },
  };
  return (
    <div className="field field-text">
      <label htmlFor={id}>{label}</label>
      {lines > 1 ? <textarea rows={lines} {...shared} /> : <input type="text" {...shared} />}
    </div>
  );
}

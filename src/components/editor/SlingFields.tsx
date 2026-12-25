import { patch } from '../../editor/ops';
import type { PieceDef } from '../../game/types';
import { Slider, Turned, m } from './fields';

interface Props {
  p: PieceDef;
  gravity: number;
  onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void;
}

/** How wide a slingshot is for its height. */
const SLIM = 1.4 / 1.6;
const round = (v: number) => Math.round(v * 1000) / 1000;

/** What can be changed about a slingshot. It keeps its shape at any size, and its feet where they are. */
export function SlingFields({ p, gravity, onChange }: Props) {
  if (p.shape.kind !== 'box') return null;
  const { h } = p.shape;
  const size = (v: number) =>
    onChange((q) => {
      const a = ((q.angle ?? 0) * Math.PI) / 180;
      const up = (v - (q.shape.kind === 'box' ? q.shape.h : v)) / 2;
      return { ...q, shape: { kind: 'box', w: round(v * SLIM), h: v }, x: round(q.x - up * Math.sin(a)), y: round(q.y + up * Math.cos(a)) };
    }, 'size');
  return (
    <>
      <Slider
        label="Power"
        value={p.sling!}
        min={4}
        max={20}
        step={0.5}
        // Straight up from the pouch. Speeds say little to most people.
        show={(v) => `shoots ${Number(((v * v) / (2 * gravity)).toFixed(1))} m high`}
        onChange={(sling) => onChange((q) => patch(q, { sling }), 'sling')}
      />
      <p className="field-note">Press on the pouch, pull back and let go. Whatever lies in it flies off, a heavy thing as fast as a light one.</p>
      <Slider label="Size" value={h} min={1.2} max={3.2} step={0.1} show={m} onChange={size} />
      <Turned angle={p.angle} onChange={(a) => onChange((q) => patch(q, { angle: a }), 'angle')} />
    </>
  );
}

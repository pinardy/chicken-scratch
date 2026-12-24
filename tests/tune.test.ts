import { describe, expect, it } from 'vitest';
import { STEPS_PER_BAR, TUNE_STEPS, frequency, notesAt } from '../src/game/tune';

describe('background tune', () => {
  it('names pitches correctly', () => {
    expect(frequency('A4')).toBeCloseTo(440);
    expect(frequency('C5')).toBeCloseTo(523.25, 1);
  });

  it('has only valid notes, none ringing past its bar', () => {
    expect(TUNE_STEPS).toBe(32 * STEPS_PER_BAR);
    for (let step = 0; step < TUNE_STEPS; step++) {
      for (const n of notesAt(step)) {
        if (n.voice !== 'shaker') expect(n.freq).toBeGreaterThan(80);
        expect(n.freq).toBeLessThan(1100);
        if (n.voice === 'pluck' || n.voice === 'whistle') {
          expect((step % STEPS_PER_BAR) + n.steps).toBeLessThanOrEqual(STEPS_PER_BAR);
        }
      }
    }
  });

  it('loops', () => {
    expect(notesAt(TUNE_STEPS + 3)).toEqual(notesAt(3));
  });
});

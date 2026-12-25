import type { ScriptedShape } from './shapes';

export const CART_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'cart-push-off': [{ at: 0, points: [[1, 3.7], [1.6, 7.5]] }],
  'cart-no-brakes': [{ at: 0, points: [[5, 2.4], [7, 2.4], [7, 3.6], [5, 2.4]] }],
  'cart-engine': [{ at: 0, points: [[5.25, 2.5], [7.55, 2.5]] }],
  'cart-handbrake': [{ at: 0, points: [[3.3, 4.25], [2.85, 4.25], [2.85, 4.8], [3.3, 4.8], [3.3, 4.25]], rub: 5.5 }],
  'cart-counterweight': [{ at: 0, points: [[1.9, 7.1], [3.9, 4], [7.7, 1]] }],
  'cart-moving-day': [
    { at: 0, points: [[4, 8], [3.1, 8], [3.1, 8.4], [4, 8]], rub: 5.6 },
    { at: 1, points: [[5.35, 7.2], [7.05, 6.85]] },
  ],
};

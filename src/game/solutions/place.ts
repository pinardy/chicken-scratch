import { place, type ScriptedShape } from './shapes';

export const PLACE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'place-over-the-hill': [place(4.8, 7.6)],
  'place-two-chutes': [place(2, 9.4)],
  'place-boing-voyage': [place(2.05, 7.35)],
  'place-seesaw': [place(2.5, 10)],
  'place-chain-of-events': [place(1, 11.62)],
  'place-fowl-shot': [place(1.2, 11.6)],
};

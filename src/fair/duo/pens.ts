/** The two players go by the names of their pens. Which of them is the fox changes, but the pens never do. */
export type Pen = 0 | 1;

export interface PenLook {
  name: string;
  /** Dark enough to read on paper, and in the light of day on the board. */
  color: string;
  pale: string;
  /** The mark on everything it draws, in a square of 24 with the middle at 12, 12. */
  mark: string;
  /** The rhythm of the line down the middle of what it draws in plain ink (metres): one is solid, the other dotted. */
  dash: number[];
}

const leaf = (x: number, y: number) => `M${x - 4.4} ${y}a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0-8.8 0z`;
const drop = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`;

export const PENS: readonly [PenLook, PenLook] = [
  // Three leaves on a stalk.
  { name: 'Clover', color: '#1f6b3a', pale: '#cfe8c6', mark: `${leaf(12, 7.4)}${leaf(7.6, 13.4)}${leaf(16.4, 13.4)}M11 12h2l1.4 9h-3z`, dash: [] },
  // A bunch of round ones under a leaf.
  { name: 'Berry', color: '#8a2a72', pale: '#f0cfe4', mark: `${drop(8, 12, 3.5)}${drop(16, 12, 3.5)}${drop(12, 17.6, 3.5)}M12 8.6C8.4 8.2 6.6 6 6.4 3c3.2 0 5 1.6 5.6 4 .6-2.4 2.4-4 5.6-4-.2 3-2 5.2-5.6 5.6z`, dash: [0.02, 0.26] },
];

/** Where something comes when lots are drawn: the same on every device, and unlike anything else. FNV-1a, stirred once more. */
export function lot(seed: string, id: string): number {
  let h = 0x811c9dc5;
  for (const c of `${seed}/${id}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

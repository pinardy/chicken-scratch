/*
 * Unpacking what CompressionStream('deflate') packed: a zlib stream (RFC 1950) around deflate (RFC 1951). Browsers
 * have DecompressionStream for it, but not all that the game runs on, and a code made on a new phone must open on
 * an old one. This also stops at a size given beforehand, so that a few letters can't unfold into a gigabyte.
 *
 * What comes in is a stranger's: every read is checked, and anything out of order throws a RangeError.
 */

const damaged = (): never => {
  throw new RangeError('damaged');
};

/** The codes of one alphabet: how many there are of each length, and their symbols in order of code. */
interface Codes {
  count: Uint16Array;
  symbol: Uint16Array;
}

function codesOf(lengths: ArrayLike<number>): Codes {
  const count = new Uint16Array(16);
  for (let i = 0; i < lengths.length; i++) count[lengths[i]]++;
  // More codes of a length than there is room for can't be told apart.
  let left = 1;
  for (let len = 1; len < 16; len++) {
    left = left * 2 - count[len];
    if (left < 0) damaged();
  }
  const offset = new Uint16Array(16);
  for (let len = 1; len < 15; len++) offset[len + 1] = offset[len] + count[len];
  const symbol = new Uint16Array(lengths.length);
  for (let i = 0; i < lengths.length; i++) if (lengths[i]) symbol[offset[lengths[i]]++] = i;
  return { count, symbol };
}

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
/** The order the lengths of the code-length alphabet come in. */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

let fixed: [Codes, Codes] | null = null;
function fixedCodes(): [Codes, Codes] {
  if (fixed) return fixed;
  const lengths = new Uint8Array(288);
  lengths.fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280);
  return (fixed = [codesOf(lengths), codesOf(new Uint8Array(30).fill(5))]);
}

/** A zlib stream unpacked, of at most `most` bytes. Throws a RangeError for anything else. */
export function inflate(src: Uint8Array, most: number): Uint8Array {
  let pos = 2;
  let hold = 0;
  let held = 0;
  let out = new Uint8Array(Math.min(most, Math.max(1024, src.length * 4)));
  let n = 0;

  // Deflate with a window of at most 32K, no preset dictionary.
  if (src.length < 6 || (src[0] & 15) !== 8 || src[0] >> 4 > 7 || ((src[0] << 8) | src[1]) % 31 !== 0 || src[1] & 32) damaged();
  const end = src.length - 4;

  const bits = (want: number): number => {
    while (held < want) {
      if (pos >= end) damaged();
      hold |= src[pos++] << held;
      held += 8;
    }
    const v = hold & ((1 << want) - 1);
    hold >>>= want;
    held -= want;
    return v;
  };

  const room = (more: number): void => {
    if (n + more > most) throw new RangeError('too big');
    if (n + more <= out.length) return;
    const bigger = new Uint8Array(Math.min(most, Math.max(out.length * 2, n + more)));
    bigger.set(out.subarray(0, n));
    out = bigger;
  };

  const symbolOf = ({ count, symbol }: Codes): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      if (code - count[len] < first) return symbol[index + (code - first)];
      index += count[len];
      first = (first + count[len]) << 1;
      code <<= 1;
    }
    return damaged();
  };

  const block = (lit: Codes, dist: Codes): void => {
    for (;;) {
      const s = symbolOf(lit);
      if (s < 256) {
        room(1);
        out[n++] = s;
      } else if (s === 256) {
        return;
      } else {
        if (s > 285) damaged();
        const len = LENGTH_BASE[s - 257] + bits(LENGTH_EXTRA[s - 257]);
        const d = symbolOf(dist);
        if (d > 29) damaged();
        const back = DIST_BASE[d] + bits(DIST_EXTRA[d]);
        if (back > n) damaged();
        room(len);
        // One at a time: the copy may run into what it is writing.
        for (let i = 0; i < len; i++, n++) out[n] = out[n - back];
      }
    }
  };

  const dynamic = (): [Codes, Codes] => {
    const nlit = bits(5) + 257;
    const ndist = bits(5) + 1;
    const ncode = bits(4) + 4;
    if (nlit > 286 || ndist > 30) damaged();
    const first = new Uint8Array(19);
    for (let i = 0; i < ncode; i++) first[ORDER[i]] = bits(3);
    const lenCodes = codesOf(first);
    const lengths = new Uint8Array(nlit + ndist);
    for (let i = 0; i < lengths.length; ) {
      const s = symbolOf(lenCodes);
      if (s < 16) {
        lengths[i++] = s;
        continue;
      }
      if (s === 16 && i === 0) damaged();
      const what = s === 16 ? lengths[i - 1] : 0;
      const times = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
      if (i + times > lengths.length) damaged();
      lengths.fill(what, i, (i += times));
    }
    // Without an end there is no way out of the block.
    if (!lengths[256]) damaged();
    return [codesOf(lengths.subarray(0, nlit)), codesOf(lengths.subarray(nlit))];
  };

  for (let last = 0; !last; ) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      hold = held = 0;
      if (pos + 4 > end) damaged();
      const len = src[pos] | (src[pos + 1] << 8);
      if ((len ^ 0xffff) !== (src[pos + 2] | (src[pos + 3] << 8))) damaged();
      pos += 4;
      if (pos + len > end) damaged();
      room(len);
      out.set(src.subarray(pos, pos + len), n);
      pos += len;
      n += len;
    } else if (type === 1) {
      block(...fixedCodes());
    } else if (type === 2) {
      block(...dynamic());
    } else {
      damaged();
    }
  }

  const result = out.subarray(0, n);
  if (pos !== end || adler32(result) !== ((src[end] << 24) | (src[end + 1] << 16) | (src[end + 2] << 8) | src[end + 3]) >>> 0) damaged();
  return result;
}

/** The sum at the end of a zlib stream, over what was packed. */
export function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; ) {
    // As many as fit before the sums have to be brought back in range.
    for (const stop = Math.min(bytes.length, i + 3800); i < stop; i++) b += a += bytes[i];
    a %= 65521;
    b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

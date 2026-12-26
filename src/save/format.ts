import { inflate } from './inflate';

/*
 * A save code: everything a player has earned, as one piece of text that can be copied, sent or kept as a file,
 * and loaded on another device. No server is involved.
 *
 * THE TEXT
 *
 *     CHICKEN1.z.eJxdykEKgCAQRuG7_GuTzEU1t7FpSCkLNIIQ7x5Bq972ewWLiwIC-8Cr7E3m5E72UIhuFpDpx8G2Xwqr3BlU_rvmLcRJX-Y1L2HxJ8h0CnykHWRrrQ_8eyG9.877741df
 *     \_____/| | \______________________________________________________________________________________________________________________/ \______/
 *      name  | packing                                                      body                                                           check
 *         version
 *
 *   name     Always CHICKEN, so that a code can be found in the middle of a message.
 *   version  Of this layout, in decimal. It is 1. A reader that meets a higher one says the code is from a newer game.
 *   packing  One letter for how the body was packed:
 *              z  the JSON below as UTF-8, packed as a zlib stream (RFC 1950, what CompressionStream('deflate') makes)
 *              p  the JSON below as UTF-8, as it is (browsers without CompressionStream write this)
 *            Every reader understands both. A letter it doesn't know is a code from a newer game.
 *   body     The packed bytes in base64url (RFC 4648 section 5), without padding.
 *   check    CRC-32 of the characters before the last dot, as eight lowercase hex digits.
 *
 * White space anywhere in a code is ignored, as mail and chat programs break long lines. So is any text around it:
 * the file that "Save as a file" writes begins with a line for people.
 *
 * THE JSON
 *
 *     { "game": "chicken-scratch", "made": 1798300000000, "keys": { "chicken-scratch.progress.v1": {...}, ... } }
 *
 *   game  Always "chicken-scratch".
 *   made  When, in milliseconds since 1970.
 *   keys  What was saved, by its key in localStorage. Each value is what the game keeps under that key, parsed
 *         (a few keys hold plain text; those are JSON strings here). Which keys are carried, and how each is
 *         checked and merged, is in carried.ts.
 *
 * KEEPING OLD CODES WORKING: from the day this ships, only ever append. A new saved key is a new name in "keys";
 * anything else new is a new field beside them. A reader skips the names it doesn't know (and says that it did), so
 * an older copy of the game still loads what it understands of a newer code. What a key holds only changes with the
 * key's own version (`.v2` is a new name). Raise the version in the text only for a change that can't be made that
 * way, and keep the reader for the old one.
 *
 * A code is a stranger's text. Nothing in here trusts it: sizes are capped before and after unpacking, the JSON is
 * only ever parsed, and what comes out goes through the checks in carried.ts before any of it is used.
 */

export const NAME = 'CHICKEN';
export const VERSION = 1;
/** The longest text that is looked at, and the most that a body may unpack to. Far above any real save. */
export const MOST_TEXT = 4_000_000;
export const MOST_BYTES = 6_000_000;

/** What a code holds before any of it has been checked. */
export interface Body {
  made: unknown;
  keys: Record<string, unknown>;
  /** Names beside the ones above, which this version doesn't know. */
  more: boolean;
}

export type Unpacked =
  | { ok: true; body: Body }
  /**
   * `none`: no code in the text. `cut`: one that stops early. `damaged`: one that was changed on the way.
   * `newer`: made by a version of the game that knows more than this one. `big`: more than any real save.
   */
  | { ok: false; why: 'none' | 'cut' | 'damaged' | 'newer' | 'big' };

// --------------------------------------------------------------------- small tools

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** CRC-32 of a text of plain letters. */
export function checkOf(text: string): string {
  let c = 0xffffffff;
  for (let i = 0; i < text.length; i++) c = CRC[(c ^ text.charCodeAt(i)) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function toBase64url(bytes: Uint8Array): string {
  let text = '';
  // In pieces, as a call takes only so many arguments.
  for (let i = 0; i < bytes.length; i += 0x6000) text += String.fromCharCode(...bytes.subarray(i, i + 0x6000));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws for what isn't base64url. */
export function fromBase64url(text: string): Uint8Array {
  if (!/^[\w-]*$/.test(text) || text.length % 4 === 1) throw new RangeError('damaged');
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** A zlib stream of these bytes, or null where the browser can't make one. */
async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const packed = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(packed).arrayBuffer());
  } catch {
    return null;
  }
}

// --------------------------------------------------------------------- packing

/** Any text as a packing letter, a dot and base64url. Also used for what is kept for Undo. */
export async function packText(text: string, plain = false): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const packed = plain ? null : await deflate(bytes);
  // What wouldn't come back the same is not worth having.
  if (packed) {
    try {
      const back = inflate(packed, bytes.length);
      if (back.length === bytes.length && back.every((b, i) => b === bytes[i])) return `z.${toBase64url(packed)}`;
    } catch {
      /* then as it is */
    }
  }
  return `p.${toBase64url(bytes)}`;
}

/** The other way. Throws a RangeError for what `packText` didn't make, or what unpacks to more than `most` bytes. */
export function unpackText(packed: string, most = MOST_BYTES): string {
  const how = packed.slice(0, 2);
  if (how !== 'z.' && how !== 'p.') throw new RangeError('damaged');
  const bytes = fromBase64url(packed.slice(2));
  if (how === 'p.' && bytes.length > most) throw new RangeError('too big');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(how === 'z.' ? inflate(bytes, most) : bytes);
  } catch (e) {
    throw e instanceof RangeError ? e : new RangeError('damaged');
  }
}

/** The code for what is saved. `keys` must be plain data. */
export async function packCode(keys: Record<string, unknown>, made: number, plain = false): Promise<string> {
  const start = `${NAME}${VERSION}.${await packText(JSON.stringify({ game: 'chicken-scratch', made, keys }), plain)}`;
  return `${start}.${checkOf(start)}`;
}

const whole = new RegExp(`${NAME}(\\d{1,4})\\.([a-z])\\.([\\w-]*)\\.([0-9a-f]{8})`, 'g');
const begun = new RegExp(`${NAME}\\d`);

/** Find the code in a text from anywhere, and unpack it. What comes back is still unchecked. */
export function unpackCode(text: unknown): Unpacked {
  if (typeof text !== 'string') return { ok: false, why: 'none' };
  if (text.length > MOST_TEXT) return { ok: false, why: 'big' };
  // Lines are broken on the way, and some programs put marks that don't show between the letters.
  const tight = text.replace(/[\s\u200b-\u200d\u2060\ufeff]+/g, '');
  let first: Unpacked | null = null;
  // Whoever pastes a second time after a bad one has two in there: the first that is whole counts.
  for (const m of tight.matchAll(whole)) {
    const unpacked = unpackOne(m);
    if (unpacked.ok) return unpacked;
    first ??= unpacked;
  }
  return first ?? { ok: false, why: begun.test(tight) ? 'cut' : 'none' };
}

function unpackOne([, version, how, payload, check]: RegExpMatchArray): Unpacked {
  if (checkOf(`${NAME}${version}.${how}.${payload}`) !== check) return { ok: false, why: 'damaged' };
  if (Number(version) !== VERSION || (how !== 'z' && how !== 'p')) return { ok: false, why: Number(version) < VERSION ? 'damaged' : 'newer' };
  try {
    const data: unknown = JSON.parse(unpackText(`${how}.${payload}`));
    const { game, made, keys, ...rest } = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    if (game !== 'chicken-scratch' || !keys || typeof keys !== 'object' || Array.isArray(keys)) return { ok: false, why: 'damaged' };
    return { ok: true, body: { made, keys: keys as Record<string, unknown>, more: Object.keys(rest).length > 0 } };
  } catch (e) {
    // The check was right, so nothing was lost on the way: it was made like this.
    return { ok: false, why: e instanceof RangeError && e.message === 'too big' ? 'big' : 'damaged' };
  }
}

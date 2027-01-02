import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, constants as zlib } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encodeLevel } from '../src/editor/codec';
import { finish, starter } from '../src/editor/ops';
import { MOST_SEED, surpriseId } from '../src/fair/chain/store';
import { LEVELS } from '../src/game/levels';
import { STOPS } from '../src/game/journey';
import { isLevelId } from '../src/game/storage';
import { CARRIED, STAYS, allOf, checked, eachBest, fillIn, plainData, records, type Carried } from '../src/save/carried';
import { EASY_TO_COPY, after, before, beforeValues, load, makeCode, openCode, summaryOf, undo, valuesIn, type Store } from '../src/save/code';
import { BEFORE_KEY } from '../src/save/door';
import { MOST_BYTES, MOST_TEXT, NAME, VERSION, checkOf, fromBase64url, packCode, packText, toBase64url, unpackCode, unpackText } from '../src/save/format';
import { adler32, inflate } from '../src/save/inflate';
import { WHY, fileName, fileText, inShort } from '../src/save/words';

/** Small seeded generator, so a failure can be repeated. */
function dice(seed: number) {
  let a = seed;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { rnd, int: (n: number) => Math.floor(rnd() * n), pick: <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)] };
}

/** A device's storage. It can be given a size that it won't go over, as a full phone has. */
function shelf(start: Record<string, string> = {}, room = Infinity) {
  const kept = new Map(Object.entries(start));
  const size = () => [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const store: Store = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => {
      const was = kept.get(k);
      kept.set(k, v);
      if (size() <= room) return;
      if (was === undefined) kept.delete(k);
      else kept.set(k, was);
      throw new Error('QuotaExceededError');
    },
    removeItem: (k) => void kept.delete(k),
  };
  return { store, kept, all: () => Object.fromEntries([...kept].sort()) };
}

const K = (name: string) => `chicken-scratch.${name}.v1`;
const NOW = Date.UTC(2026, 11, 26, 14, 5);
const text = (v: unknown) => JSON.stringify(v);

const level = (n: number, title: string) => encodeLevel(finish(starter(n), { ...starter(n), title }));
const line = (n: number): Array<[number, number]> => Array.from({ length: n }, (_, i) => [1 + (i % 50) / 10, 2 + i / 100]);

/** A game that has been played everywhere, as it is in storage. */
function played(): Record<string, string> {
  const progress = Object.fromEntries(LEVELS.slice(0, 200).map((l, i) => [l.id, { stars: 1 + (i % 3), time: 3 + i / 60, shapes: 1 + (i % 4) }]));
  return {
    [K('progress')]: text(progress),
    [K('feathers')]: text(LEVELS.filter((l) => l.bonus).slice(0, 30).map((l) => l.id)),
    [K('favourites')]: text(['nudge', 'rope-well', 'not-here-yet']),
    [K('eggs')]: text(['catch', 'not-here-yet']),
    [K('flock-kept')]: text(['rhode', 'straw', 'daisy', 'golden']),
    [K('flock-seen')]: text(['rhode', 'straw']),
    [K('outfit')]: text({ breed: 'rhode', hat: 'daisy' }),
    [K('my-levels')]: text({ levels: [{ id: 'abc1', code: level(1, 'One'), at: 1000 }, { id: 'abc2', code: level(2, 'Two'), at: 2000 }] }),
    [K('daily')]: text({ days: { 1: { stars: 3, time: 9.5, shapes: 2 }, 2: { stars: 2, time: 20, shapes: 3 }, 4: { stars: 1, time: 30, shapes: 5, late: true } }, longest: 2 }),
    [K('journey')]: text({ at: STOPS[3], on: true }),
    [K('last-level')]: LEVELS[7].id,
    [K('chain')]: text({ best: { knock: { score: 700, line: line(40) }, [surpriseId(12)]: { score: 90, line: line(5) } }, last: 'knock' }),
    [K('climb')]: text({ height: 240, corn: 31 }),
    [K('golf')]: text({ rounds: { front: { scores: [30, 41], fines: 1, begun: true } }, best: { front: [30, 30, 30, 30, 30, 30, 30, 30, 30] }, holes: { front: [30, 30, 30, 30, 30, 30, 30, 30, 30], back: [null, 55, null, null, null, null, null, null, null] } }),
    [K('duo')]: text({ stars: { meet: 3, hop: 1 }, wins: [4, 2], next: 3 }),
    [K('gauntlet')]: text({ runs: {}, best: { passed: 3, ink: 40, lives: 1 }, today: { day: 5, best: { passed: 2, ink: 10, lives: 0 } } }),
    [K('rush')]: text({ runs: {}, best: { full: { bosses: 6, time: 2000, par: 1500 } }, today: { day: 5, best: { bosses: 5, time: 900, par: 800 } } }),
    [K('stickers')]: text({ earned: ['first-win', 'one-dot'], fresh: ['one-dot'], tallies: { kernels: 4, burrows: 0, splashes: 12, ink: 310.25 } }),
    [K('stats')]: text({ since: 2, counts: { time: 5400, tries: 40, wins: 21, 'ink.rope': 6, 'end.fox': 5 }, open: { seesaw: 3 }, toughest: { id: 'nudge', tries: 8 }, days: { 2: [3000, 12], 4: [2400, 9] } }),
    [K('runs')]: text({ nudge: { f: '1biaiiplsy57i', w: 178, n: 1, o: 1, i: [['s', 0, 0, 0, 'zve 1qby b56 -f4j', 2.4348847417854165, 0]] } }),
    [K('free')]: text({ code: level(3, ''), lines: [['normal', [[2, 2], [3, 2.5], [4, 2]]]] }),
  };
}

/** The settings of a device, which a code leaves alone. */
const DEVICE = { [K('sound')]: 'off', [K('music')]: 'off', [K('vibration')]: 'on', [K('motion')]: 'less', [K('tilt-phone')]: 'on' };

const open = (code: string, carried?: readonly Carried[]) => {
  const opened = openCode(code, NOW, carried);
  if (!opened.ok) throw new Error(`not read: ${opened.why}`);
  return opened;
};

/** Put what is on one device into another, the whole way: make a code, read it, load it. */
async function move(from: Store, to: Store, how: 'add' | 'replace', carried?: readonly Carried[]) {
  const { code } = await makeCode(from, NOW, { carried });
  return load(to, open(code, carried).values, how, NOW + 1, { carried });
}

// ---------------------------------------------------------------------------------------------

describe('unpacking', () => {
  const samples = (): Uint8Array[] => {
    const { int } = dice(7);
    const words = new TextEncoder().encode(text(played()));
    const noise = Uint8Array.from({ length: 70_000 }, () => int(256));
    const runs = new Uint8Array(200_000).fill(7);
    return [new Uint8Array(0), Uint8Array.of(65), words, noise, runs, Uint8Array.from({ length: 3000 }, (_, i) => (i * i) & 255)];
  };

  it('reads what zlib writes, whichever way it was packed', () => {
    for (const data of samples()) {
      const ways = [deflateSync(data), deflateSync(data, { level: 0 }), deflateSync(data, { level: 1 }), deflateSync(data, { level: 9 }), deflateSync(data, { strategy: zlib.Z_FIXED }), deflateSync(data, { strategy: zlib.Z_HUFFMAN_ONLY })];
      for (const packed of ways) expect(Buffer.from(inflate(new Uint8Array(packed), data.length)).equals(Buffer.from(data))).toBe(true);
    }
  });

  it('reads what the browser writes', async () => {
    for (const data of samples()) {
      const packed = new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      expect(Buffer.from(inflate(packed, data.length)).equals(Buffer.from(data))).toBe(true);
    }
  });

  it('stops at the size it was given, however little there is to read', () => {
    const bomb = new Uint8Array(deflateSync(new Uint8Array(20_000_000), { level: 9 }));
    expect(bomb.length).toBeLessThan(30_000);
    expect(() => inflate(bomb, 1_000_000)).toThrow('too big');
    expect(() => inflate(new Uint8Array(deflateSync(new Uint8Array(101))), 100)).toThrow('too big');
  });

  it('never hangs or reads past the end of a stream that was tampered with', () => {
    const { int } = dice(11);
    const good = samples().map((d) => new Uint8Array(deflateSync(d)));
    let refused = 0;
    for (let i = 0; i < 4000; i++) {
      const bytes = good[i % good.length].slice();
      const changes = 1 + int(3);
      for (let c = 0; c < changes && bytes.length; c++) bytes[int(bytes.length)] = int(256);
      const cut = i % 5 === 0 ? bytes.subarray(0, int(bytes.length + 1)) : bytes;
      try {
        expect(inflate(cut, 300_000).length).toBeLessThanOrEqual(300_000);
      } catch (e) {
        expect(e).toBeInstanceOf(RangeError);
        refused++;
      }
    }
    // The sum at the end catches nearly all of them.
    expect(refused).toBeGreaterThan(3500);
    for (let i = 0; i < 2000; i++) {
      const rubbish = Uint8Array.from({ length: int(300) }, () => int(256));
      // A header that passes, so that the rest is looked at.
      if (i % 2 && rubbish.length > 1) rubbish.set([0x78, 0x9c]);
      expect(() => inflate(rubbish, 100_000)).toThrow(RangeError);
    }
  });

  it('checks the sum of what came out', () => {
    expect(adler32(new TextEncoder().encode('Wikipedia'))).toBe(0x11e60398);
    const packed = new Uint8Array(deflateSync(Buffer.from('a hen')));
    packed[packed.length - 1] ^= 1;
    expect(() => inflate(packed, 100)).toThrow('damaged');
  });
});

describe('the text of a code', () => {
  const keys = { [K('climb')]: { height: 12, corn: 3 } };

  it('is a name, a version, how it is packed, the body and a check', async () => {
    const code = await packCode(keys, NOW);
    expect(code).toMatch(/^CHICKEN1\.z\.[\w-]+\.[0-9a-f]{8}$/);
    const [start, check] = [code.slice(0, -9), code.slice(-8)];
    expect(checkOf(start)).toBe(check);
    expect(unpackCode(code)).toEqual({ ok: true, body: { made: NOW, keys, more: false } });
    // The well-known check value of CRC-32.
    expect(checkOf('123456789')).toBe('cbf43926');
  });

  it('is read the same when it was not packed', async () => {
    const plain = await packCode(keys, NOW, true);
    expect(plain).toMatch(/^CHICKEN1\.p\./);
    expect(unpackCode(plain)).toEqual(unpackCode(await packCode(keys, NOW)));
    // A browser that can't pack writes it like that.
    const had = globalThis.CompressionStream;
    try {
      // @ts-expect-error not there in older browsers
      delete globalThis.CompressionStream;
      expect(await packCode(keys, NOW)).toBe(plain);
    } finally {
      globalThis.CompressionStream = had;
    }
  });

  it('reads the example in its own description', () => {
    const example = /^ \* {5}(CHICKEN1\.\S+)$/m.exec(readFileSync('src/save/format.ts', 'utf8'))![1];
    expect(unpackCode(example)).toEqual({ ok: true, body: { made: 1798300000000, keys: { 'chicken-scratch.climb.v1': { height: 12, corn: 3 } }, more: false } });
  });

  it('is found in the middle of a message, broken over lines', async () => {
    const code = await packCode(keys, NOW);
    const broken = code.replace(/(.{20})/g, '$1\r\n  ').replace(/(.{7})/, '$1\u200b');
    const want = unpackCode(code);
    expect(unpackCode(`Here it is:\n${broken}\nSee you!`)).toEqual(want);
    expect(unpackCode(`\ufeff${code}\n`)).toEqual(want);
    expect(unpackCode(fileText(code, NOW))).toEqual(want);
    expect(fileName(new Date(2026, 11, 26, 9).getTime())).toBe('chicken-scratch-save-2026-12-26.txt');
  });

  it('takes the first whole one of several', async () => {
    const [code, other] = [await packCode(keys, NOW), await packCode({}, NOW)];
    const want = unpackCode(code);
    const spoilt = code.replace(/.(.{12})$/, '_$1');
    expect(unpackCode(spoilt)).toEqual({ ok: false, why: 'damaged' });
    for (const before of [spoilt, code.slice(0, -5), `${code.slice(0, 30)}\n`, 'CHICKEN1', `CHICKEN2.z.${code.split('.')[2]}.00000000 `]) expect(unpackCode(before + code + other), before).toEqual(want);
    expect(unpackCode(`${spoilt} ${code.slice(0, -5)}`)).toEqual({ ok: false, why: 'damaged' });
  });

  it('says what is wrong with one that is not whole', async () => {
    const code = await packCode(keys, NOW);
    for (const none of ['', '   ', 'hello', 'chicken1.z.abc.00000000', 12, null, undefined, {}, [code]]) expect(unpackCode(none)).toEqual({ ok: false, why: 'none' });
    for (let n = NAME.length + 1; n < code.length; n++) expect(unpackCode(code.slice(0, n)), `cut at ${n}`).toEqual({ ok: false, why: 'cut' });
    expect(unpackCode('x'.repeat(MOST_TEXT + 1))).toEqual({ ok: false, why: 'big' });
  });

  it('notices any letter that was changed', async () => {
    for (const plain of [false, true]) {
      const code = await packCode(keys, NOW, plain);
      for (let i = 0; i < code.length; i++) {
        for (const other of ['A', 'b', '0', '-', '.']) {
          if (code[i] === other) continue;
          const got = unpackCode(code.slice(0, i) + other + code.slice(i + 1));
          expect(got.ok, `"${other}" at ${i}`).toBe(false);
        }
      }
      // Two letters the wrong way round, and one left out.
      for (let i = 12; i < code.length - 10; i++) {
        if (code[i] !== code[i + 1]) expect(unpackCode(code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2)).ok).toBe(false);
        expect(unpackCode(code.slice(0, i) + code.slice(i + 1)).ok).toBe(false);
      }
    }
  });

  /** A code with a check that is right, whatever is in it. */
  const sealed = (start: string) => `${start}.${checkOf(start)}`;
  const withBody = async (body: unknown) => sealed(`${NAME}${VERSION}.${await packText(text(body), true)}`);

  it('says so when it is from a newer game', async () => {
    const [, how, body] = (await packCode(keys, NOW)).split('.');
    expect(unpackCode(sealed(`${NAME}2.${how}.${body}`))).toEqual({ ok: false, why: 'newer' });
    expect(unpackCode(sealed(`${NAME}1.q.${body}`))).toEqual({ ok: false, why: 'newer' });
    expect(unpackCode(sealed(`${NAME}0.${how}.${body}`))).toEqual({ ok: false, why: 'damaged' });
    // More beside the keys is skipped, and noted.
    expect(unpackCode(await withBody({ game: 'chicken-scratch', made: 1, keys: {}, friends: [1] }))).toEqual({ ok: true, body: { made: 1, keys: {}, more: true } });
  });

  it('refuses a body that is not a save, though its check is right', async () => {
    for (const body of [null, 1, 'x', [], {}, { game: 'other', keys: {} }, { game: 'chicken-scratch' }, { game: 'chicken-scratch', keys: [] }, { game: 'chicken-scratch', keys: 'x' }]) {
      expect(unpackCode(await withBody(body)), text(body)).toEqual({ ok: false, why: 'damaged' });
    }
    expect(unpackCode(sealed(`${NAME}1.p.${toBase64url(new TextEncoder().encode('{"game":'))}`))).toEqual({ ok: false, why: 'damaged' });
    expect(unpackCode(sealed(`${NAME}1.p.${toBase64url(Uint8Array.of(0xff, 0xfe, 0x80))}`))).toEqual({ ok: false, why: 'damaged' });
    expect(unpackCode(sealed(`${NAME}1.z.${toBase64url(Uint8Array.of(1, 2, 3, 4, 5, 6, 7))}`))).toEqual({ ok: false, why: 'damaged' });
    expect(unpackCode(sealed(`${NAME}1.z.a`))).toEqual({ ok: false, why: 'damaged' });
    // Nested deeper than anything can be read.
    expect(unpackCode(sealed(`${NAME}1.p.${toBase64url(new TextEncoder().encode('['.repeat(200_000)))}`)).ok).toBe(false);
  });

  it('will not unfold into more than a save can be', () => {
    const bomb = new Uint8Array(deflateSync(Buffer.alloc(MOST_BYTES + 1, 32), { level: 9 }));
    expect(unpackCode(sealed(`${NAME}1.z.${toBase64url(bomb)}`))).toEqual({ ok: false, why: 'big' });
    expect(() => unpackText(`z.${toBase64url(bomb)}`)).toThrow('too big');
  });

  it('packs any text and brings it back', async () => {
    for (const words of ['', 'a', 'h\u00e9n \ud83d\udc14 \u2603', text(played()), '\u0000\u0001'.repeat(5000)]) {
      for (const plain of [false, true]) expect(unpackText(await packText(words, plain))).toBe(words);
    }
    expect((await packText(text(played()))).length).toBeLessThan(text(played()).length / 2);
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i & 255);
    expect([...fromBase64url(toBase64url(bytes))]).toEqual([...bytes]);
    for (const bad of ['x.abc', 'zabc', 'z.', 'p.a', 'p.a b', 'p.****', '']) expect(() => unpackText(bad), bad).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------------------------

describe('what is carried', () => {
  it('has made up its mind about every key the game saves under', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
    const used = new Set(files('src').flatMap((f) => readFileSync(f, 'utf8').match(/chicken-scratch\.[a-z-]+\.v\d+/g) ?? []));
    // The one in the example of how to add a key.
    used.delete(K('thing'));
    const known = [...CARRIED.map((c) => c.key), ...STAYS];
    // A new saved key goes in CARRIED (src/save/carried.ts) if the player earned or made what is in it, or else in STAYS.
    expect([...used].filter((k) => !known.includes(k))).toEqual([]);
    expect(known.filter((k) => !used.has(k))).toEqual([]);
    expect(new Set(known).size).toBe(known.length);
  });

  it('knows every level by its name', () => {
    expect(LEVELS.filter((l) => !isLevelId(l.id))).toEqual([]);
    for (const bad of ['', '__proto__', 'toString', 'A', 'a b', 'a'.repeat(65), 7, null]) expect(isLevelId(bad)).toBe(false);
  });

  it('goes from one device to another whole', async () => {
    const a = shelf({ ...played(), ...DEVICE });
    const b = shelf();
    expect(await move(a.store, b.store, 'replace')).toBe('done');
    const { [BEFORE_KEY]: _, ...there } = b.all();
    // As the game reads it, it is all the same.
    expect(Object.keys(there)).toEqual(Object.keys(played()).sort());
    expect(valuesIn(b.store)).toEqual(valuesIn(a.store));
    expect(valuesIn(b.store).size).toBe(CARRIED.length);
    for (const [key, raw] of Object.entries(played())) {
      if (key === K('last-level')) expect(there[key]).toBe(raw);
      // My levels come the newest first.
      else if (key === K('my-levels')) expect(JSON.parse(there[key]).levels).toEqual(JSON.parse(raw).levels.reverse());
      else expect(JSON.parse(there[key]), key).toEqual(JSON.parse(raw));
    }
    // And once more round changes nothing.
    const c = shelf();
    await move(b.store, c.store, 'add');
    expect(valuesIn(c.store)).toEqual(valuesIn(a.store));
  });

  it('leaves the settings of both devices alone', async () => {
    const a = shelf({ ...played(), ...DEVICE });
    const mine = { [K('sound')]: 'on', [K('motion')]: 'full', 'sketchfall.sound.v1': 'off', 'somebody.else': '1' };
    for (const how of ['add', 'replace'] as const) {
      const b = shelf(mine);
      await move(a.store, b.store, how);
      for (const [k, v] of Object.entries(mine)) expect(b.kept.get(k)).toBe(v);
      for (const k of Object.keys(DEVICE)) if (!(k in mine)) expect(b.kept.has(k)).toBe(false);
    }
    const { code } = await makeCode(a.store, NOW, { plain: true });
    expect(Object.keys(unpackCodeKeys(code)).sort()).toEqual(CARRIED.map((c) => c.key).sort());
  });

  const unpackCodeKeys = (code: string) => {
    const u = unpackCode(code);
    if (!u.ok) throw new Error(u.why);
    return u.body.keys;
  };

  it('sums up what a game holds', async () => {
    const a = shelf(played());
    const sum = summaryOf(valuesIn(a.store));
    expect(sum).toEqual({ stars: 399, solved: 200, feathers: 30, made: 2, days: 3 });
    expect(inShort(sum)).toBe('399 stars, 200 levels solved');
    expect(inShort({ ...sum, stars: 1, solved: 1 })).toBe('1 star, 1 level solved');
    expect(summaryOf(new Map())).toEqual({ stars: 0, solved: 0, feathers: 0, made: 0, days: 0 });
    const opened = open((await makeCode(a.store, NOW)).code);
    expect(opened.made).toBe(NOW);
    expect(opened.newer).toBe(false);
    expect(summaryOf(opened.values)).toEqual(sum);
  });

  it('carries a save of the working title, and replaces it', async () => {
    const old = { 'sketchfall.progress.v1': text({ [LEVELS[0].id]: { stars: 3, time: 5, shapes: 1 }, [LEVELS[1].id]: { stars: 1, time: 50, shapes: 4 } }), 'sketchfall.sound.v1': 'off' };
    const a = shelf(old);
    const b = shelf();
    await move(a.store, b.store, 'add');
    expect(JSON.parse(b.kept.get(K('progress'))!)).toEqual(JSON.parse(old['sketchfall.progress.v1']));
    expect(b.kept.has('sketchfall.sound.v1')).toBe(false);

    // Adding to it: the old save is read, and the result is under the name of today.
    const c = shelf({ [K('progress')]: text({ [LEVELS[1].id]: { stars: 3, time: 60, shapes: 2 }, [LEVELS[2].id]: { stars: 2, time: 7, shapes: 2 } }) });
    await move(c.store, a.store, 'add');
    expect(JSON.parse(a.kept.get(K('progress'))!)).toEqual({
      [LEVELS[0].id]: { stars: 3, time: 5, shapes: 1 },
      [LEVELS[1].id]: { stars: 3, time: 50, shapes: 2 },
      [LEVELS[2].id]: { stars: 2, time: 7, shapes: 2 },
    });
    expect(a.kept.get('sketchfall.progress.v1')).toBe(old['sketchfall.progress.v1']);

    // Replacing it with a game that has no progress: the old save must not show through.
    const d = shelf(old);
    await move(shelf({ [K('climb')]: text({ height: 3, corn: 0 }) }).store, d.store, 'replace');
    expect(d.kept.has('sketchfall.progress.v1')).toBe(false);
    expect(d.kept.has(K('progress'))).toBe(false);
    expect(d.kept.get('sketchfall.sound.v1')).toBe('off');
    expect(undo(d.store)).toBe(true);
    expect(d.all()).toEqual(old);
  });

  it('makes a code of a device with nothing on it, which loads as nothing', async () => {
    const empty = shelf();
    const { code, left } = await makeCode(empty.store, NOW);
    expect(code.length).toBeLessThan(120);
    expect(left).toEqual([]);
    const opened = open(code);
    expect(opened.values.size).toBe(0);
    const b = shelf(played());
    expect(await load(b.store, opened.values, 'add', NOW)).toBe('done');
    const { [BEFORE_KEY]: _, ...same } = b.all();
    expect(same).toEqual(played());
    expect(await load(b.store, opened.values, 'replace', NOW)).toBe('done');
    expect(Object.keys(b.all())).toEqual([BEFORE_KEY]);
    expect(undo(b.store)).toBe(true);
    expect(b.all()).toEqual(played());
  });

  it('keeps a game of every level, with all there is, to a size that can be sent', async () => {
    const { int, rnd } = dice(3);
    const huge = {
      ...played(),
      [K('progress')]: text(Object.fromEntries(LEVELS.map((l) => [l.id, { stars: 1 + int(3), time: (60 + int(6000)) / 60, shapes: 1 + int(5) }]))),
      [K('feathers')]: text(LEVELS.filter((l) => l.bonus).map((l) => l.id)),
      [K('my-levels')]: text({ levels: Array.from({ length: 60 }, (_, i) => ({ id: `lvl${i}`, code: level(i, `Level ${i}`), at: 1000 + i })) }),
      [K('daily')]: text({ days: Object.fromEntries(Array.from({ length: 900 }, (_, d) => [d, { stars: 1 + int(3), time: Math.round(rnd() * 9000) / 60, shapes: 1 + int(6) }])), longest: 900 }),
      [K('chain')]: text({ best: Object.fromEntries(['knock', 'breakfast', 'bounce', 'balloons', 'burrows', 'farm'].map((id) => [id, { score: 100 + int(900), line: Array.from({ length: 400 }, () => [Math.round(rnd() * 1000) / 100, Math.round(rnd() * 600) / 100]) }])) }),
    };
    const a = shelf(huge);
    const { code } = await makeCode(a.store, NOW);
    const b = shelf();
    expect(await load(b.store, open(code).values, 'replace', NOW)).toBe('done');
    expect(valuesIn(b.store)).toEqual(valuesIn(a.store));
    expect(summaryOf(valuesIn(b.store))).toMatchObject({ solved: LEVELS.length, feathers: LEVELS.filter((l) => l.bonus).length, made: 60, days: 900 });
    // All of the game's own progress is some twenty letters a level, far from what is hard to copy; random lines and times don't pack as well.
    const size = Object.values(huge).reduce((n, v) => n + v.length, 0);
    expect(code.length).toBeLessThan(size / 2);
    const progressOnly = await makeCode(shelf({ [K('progress')]: huge[K('progress')], [K('feathers')]: huge[K('feathers')] }).store, NOW);
    expect(progressOnly.code.length).toBeLessThan(24 * LEVELS.length);
  });

  it('leaves out what is heavy when the code would be too long to copy, and only then', async () => {
    const { int } = dice(5);
    const noise = (n: number) => Array.from({ length: n }, () => int(1e9));
    const carried: Carried[] = [...CARRIED, { key: K('reels'), clean: plainData, merge: fillIn, most: 2_000_000, heavy: true, what: 'your best runs' }, { key: K('films'), clean: plainData, merge: fillIn, most: 2_000_000, heavy: true }];
    const a = shelf({ ...played(), [K('reels')]: text({ runs: noise(30_000) }), [K('films')]: text({ films: noise(40) }) });
    const whole = await makeCode(a.store, NOW, { carried });
    expect(whole.left).toEqual([]);
    expect(whole.code.length).toBeGreaterThan(EASY_TO_COPY);
    expect(open(whole.code, carried).values.get(K('reels'))).toEqual(JSON.parse(a.kept.get(K('reels'))!));
    // The biggest goes first, and that is enough.
    const short = await makeCode(a.store, NOW, { carried, most: EASY_TO_COPY });
    expect(short.left).toEqual([K('reels')]);
    expect(short.code.length).toBeLessThan(EASY_TO_COPY);
    const opened = open(short.code, carried);
    expect(opened.values.has(K('reels'))).toBe(false);
    expect(opened.values.has(K('films'))).toBe(true);
    expect(opened.values.size).toBe(CARRIED.length + 1);
    // With little of it, it all goes in.
    const little = shelf({ ...played(), [K('reels')]: text({ runs: noise(30) }) });
    expect((await makeCode(little.store, NOW, { carried, most: EASY_TO_COPY })).left).toEqual([]);
    // What is too heavy for anything is not carried at all.
    const far = shelf({ [K('reels')]: text({ runs: noise(300_000) }) });
    expect(open((await makeCode(far.store, NOW, { carried })).code, carried).values.size).toBe(0);
  });

  it('skips what a newer game put in, and says that it did', async () => {
    const code = await packCode({ [K('climb')]: { height: 5, corn: 1 }, [K('spaceship')]: { fuel: 3 }, [K('sound')]: 'off' }, NOW);
    const opened = open(code);
    expect(opened.newer).toBe(true);
    expect([...opened.values.keys()]).toEqual([K('climb')]);
    const b = shelf({ [K('sound')]: 'on' });
    await load(b.store, opened.values, 'replace', NOW);
    expect(b.kept.get(K('sound'))).toBe('on');
    expect(b.kept.has(K('spaceship'))).toBe(false);
  });

  it('believes a date only if it can be true', async () => {
    const made = async (at: unknown) => open(await packCode({}, at as number)).made;
    expect(await made(NOW - 1000)).toBe(NOW - 1000);
    expect(await made(NOW + 86_400_000)).toBe(NOW + 86_400_000);
    for (const at of [NOW + 10 * 86_400_000, 0, -5, 1e300, '2026', null, {}]) expect(await made(at)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------

describe('adding a code to what is here', () => {
  const entry = (name: string) => CARRIED.find((c) => c.key === K(name))!;
  const merged = (name: string, here: unknown, code: unknown) => {
    const e = entry(name);
    return e.merge(checked(e, here, true), checked(e, code));
  };

  it('keeps the best of each measure for every level', () => {
    const here = { a: { stars: 2, time: 10, shapes: 3 }, b: { stars: 3, time: 5, shapes: 1 }, odd: { stars: 3 } };
    const code = { a: { stars: 3, time: 12, shapes: 2 }, c: { stars: 1, time: 99, shapes: 9 }, odd: { stars: 1, time: 4, shapes: 4 } };
    expect(merged('progress', here, code)).toEqual({ a: { stars: 3, time: 10, shapes: 2 }, b: here.b, c: code.c, odd: code.odd });
    // What is only here is left exactly as it is, also if a code would not be let in with it.
    expect(merged('progress', { odd: { stars: 3 }, 'Not An Id': 5 }, {})).toEqual({ odd: { stars: 3 }, 'Not An Id': 5 });
  });

  it('puts lists of names together', () => {
    expect(merged('feathers', ['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(merged('flock-kept', ['rhode'], ['crown', 'rhode'])).toEqual(['rhode', 'crown']);
    expect(merged('flock-seen', [], ['straw'])).toEqual(['straw']);
  });

  it('leaves the hen in what she wears here', () => {
    expect(merged('outfit', { breed: 'rhode', hat: 'bare' }, { breed: 'silkie', hat: 'crown' })).toEqual({ breed: 'rhode', hat: 'bare' });
    expect(merged('outfit', { hat: 'straw' }, { breed: 'silkie', hat: 'crown' })).toEqual({ breed: 'silkie', hat: 'straw' });
  });

  it('keeps every level made, and of one that is in both the one changed last', () => {
    const [one, two, three] = [level(1, 'One'), level(2, 'Two'), level(1, 'One, but better')];
    const solve = { rules: '', time: 9, shapes: 2 };
    const rules = (code: string) => entry('my-levels').clean({ levels: [{ id: 'x', code, at: 1, solved: solve }] });
    expect(rules(one).levels[0].solved).toBeUndefined();
    const here = { levels: [{ id: 'a', code: one, at: 10 }, { id: 'b', code: two, at: 10 }, { id: 'broken', code: 'from a newer game', at: 3 }] };
    const code = { levels: [{ id: 'a', code: three, at: 20 }, { id: 'c', code: two, at: 5 }, { id: 'b', code: one, at: 9 }] };
    const both = merged('my-levels', here, code) as { levels: Array<{ id: string; code: string; at: number }> };
    expect(both.levels.map((l) => [l.id, l.code, l.at])).toEqual([['a', three, 20], ['b', two, 10], ['broken', 'from a newer game', 3], ['c', two, 5]]);
  });

  it('keeps the better run at a level that is the same in both', async () => {
    const { rulesOf, decodeLevel } = await import('../src/editor/codec');
    const one = level(1, 'One');
    const d = decodeLevel(one, { draft: true });
    const rules = d.ok ? rulesOf(d.level) : '';
    const run = (time: number, shapes: number) => ({ rules, time, shapes });
    const at = (n: number, solved?: object) => ({ levels: [{ id: 'a', code: one, at: n, ...(solved && { solved }) }] });
    const solvedOf = (here: unknown, code: unknown) => (merged('my-levels', here, code) as { levels: Array<{ solved?: unknown }> }).levels[0].solved;
    expect(solvedOf(at(1, run(9, 3)), at(2, run(5, 4)))).toEqual(run(9, 3));
    expect(solvedOf(at(2, run(9, 3)), at(1, run(5, 2)))).toEqual(run(5, 2));
    expect(solvedOf(at(2), at(1, run(5, 2)))).toEqual(run(5, 2));
    expect(solvedOf(at(1, run(5, 2)), at(2))).toEqual(run(5, 2));
    // A run at other rules doesn't count for these.
    expect(solvedOf(at(2), at(1, { rules: 'other', time: 1, shapes: 1 }))).toBeUndefined();
  });

  it('joins the days of the daily puzzle, and the streaks with them', () => {
    const day = (stars: number, time: number, shapes: number, late?: true) => ({ stars, time, shapes, ...(late && { late }) });
    const here = { days: { 1: day(1, 30, 4), 2: day(2, 20, 2), 5: day(3, 9, 1, true), 6: day(1, 9, 9, true) }, longest: 2 };
    const code = { days: { 2: day(3, 25, 3), 3: day(1, 50, 5), 5: day(1, 20, 2), 6: day(3, 8, 8, true), 9: day(2, 2, 2) }, longest: 1 };
    expect(merged('daily', here, code)).toEqual({
      days: { 1: day(1, 30, 4), 2: day(3, 20, 2), 3: day(1, 50, 5), 5: day(3, 9, 1), 6: day(3, 8, 8, true), 9: day(2, 2, 2) },
      // One to three in a row, which neither had alone.
      longest: 3,
    });
    expect(merged('daily', { days: {}, longest: 40 }, { days: {}, longest: 7 })).toEqual({ days: {}, longest: 40 });
  });

  it('stays where the player is here', () => {
    expect(merged('journey', { at: STOPS[2], on: false }, { at: STOPS[9], on: true })).toEqual({ at: STOPS[2], on: false });
    expect(merged('last-level', LEVELS[3].id, LEVELS[9].id)).toBe(LEVELS[3].id);
    const mine = { code: level(4, ''), lines: [] };
    expect(merged('free', mine, { code: level(5, ''), lines: [] })).toEqual(mine);
  });

  it('keeps the higher score on every chain board, and the newest surprises', () => {
    const best = (score: number) => ({ score, line: line(3) });
    const here = { best: { knock: best(500), farm: best(300), [surpriseId(1)]: best(10) }, last: 'farm' };
    const code = { best: { knock: best(400), farm: best(900), mills: best(250), [surpriseId(1)]: best(70), [surpriseId(2)]: best(20) }, last: 'mills' };
    expect(merged('chain', here, code)).toEqual({ best: { knock: best(500), farm: best(900), mills: best(250), [surpriseId(1)]: best(70), [surpriseId(2)]: best(20) }, last: 'farm' });
    expect(merged('chain', { best: {} }, code)).toEqual(code);
    // No more surprises than the booth keeps, and those here are the last to go.
    const many = (from: number) => ({ best: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [surpriseId(from + i), best(5)])) });
    const kept = Object.keys((merged('chain', many(100), many(200)) as { best: object }).best);
    expect(kept).toHaveLength(30);
    expect(kept.slice(-25)).toEqual(Object.keys(many(100).best));
    expect(MOST_SEED).toBeGreaterThan(300);
  });

  it('keeps the higher of every record at the other booths', () => {
    expect(merged('climb', { height: 100, corn: 9 }, { height: 80, corn: 12 })).toEqual({ height: 100, corn: 12 });
    expect(merged('duo', { stars: { meet: 1, fair: 3 }, wins: [5, 1], next: 2 }, { stars: { meet: 2, hop: 1 }, wins: [2, 4], next: 6 })).toEqual({ stars: { meet: 2, fair: 3, hop: 1 }, wins: [5, 4], next: 6 });

    const nine = (n: number) => Array.from({ length: 9 }, () => n);
    const holes = (list: Array<number | null>) => [...list, ...Array.from({ length: 9 - list.length }, () => null)];
    const hereGolf = { rounds: { front: { scores: [20], fines: 2, begun: true } }, best: { front: nine(40), back: nine(50) }, holes: { front: holes([20, null, 35]), back: holes([]) } };
    const codeGolf = { rounds: { front: { scores: [22, 23], fines: 0, begun: false }, back: { scores: [60], fines: 0, begun: false } }, best: { front: nine(45), back: nine(48) }, holes: { front: holes([25, 30, 31]), back: holes([44]) } };
    expect(merged('golf', hereGolf, codeGolf)).toEqual({
      rounds: { front: hereGolf.rounds.front, back: codeGolf.rounds.back },
      best: { front: nine(40), back: nine(48) },
      holes: { front: holes([20, 30, 31]), back: holes([44]) },
    });

    const score = (passed: number, ink: number, lives = 1) => ({ passed, ink, lives });
    expect(merged('gauntlet', { runs: {}, best: score(3, 10), today: { day: 7, best: score(2, 5) } }, { runs: {}, best: score(2, 90), today: { day: 7, best: score(2, 50) } })).toEqual({ runs: {}, best: score(3, 10), today: { day: 7, best: score(2, 50) } });
    expect(merged('gauntlet', { runs: {}, best: null, today: { day: 9, best: score(1, 5) } }, { runs: {}, best: score(1, 1), today: { day: 7, best: score(5, 50) } })).toEqual({ runs: {}, best: score(1, 1), today: { day: 9, best: score(1, 5) } });
  });

  it('keeps the better boss rush of each kind, and the quicker run of each level to race against', () => {
    const rush = (bosses: number, time: number, par = 1000) => ({ bosses, time, par });
    // A full rush counts by its bosses first; a short one by how far over its target it was.
    expect(merged('rush', { runs: {}, best: { full: rush(6, 900), short: rush(5, 1300) }, today: null }, { runs: {}, best: { full: rush(8, 5000), short: rush(5, 1100) }, today: { day: 7, best: rush(5, 1100) } })).toEqual({
      runs: {},
      best: { full: rush(8, 5000), short: rush(5, 1100) },
      today: { day: 7, best: rush(5, 1100) },
    });
    expect(merged('rush', { runs: {}, best: { full: rush(8, 4000) }, today: null }, { runs: {}, best: { full: rush(8, 5000) }, today: null }).best).toEqual({ full: rush(8, 4000) });
    const run = (w: number, o = 1) => ({ f: '1biaiiplsy57i', w, n: 1, o, i: [['s', 0, 0, 0, 'zve 1qby b56 -f4j', 2.4348847417854165, 0]] });
    expect(merged('runs', { nudge: run(178), 'first-drop': run(90) }, { nudge: run(120), 'the-gap': run(200) })).toEqual({ nudge: run(120), 'first-drop': run(90), 'the-gap': run(200) });
    expect(merged('runs', { nudge: run(100) }, { nudge: run(120) })).toEqual({ nudge: run(100) });
  });

  it('is the same done twice, and loses nothing either way round', async () => {
    const { int, rnd } = dice(21);
    const some = (): Record<string, string> => {
      const all = played();
      const ids = LEVELS.slice(0, 40).filter(() => rnd() < 0.5).map((l) => l.id);
      all[K('progress')] = text(Object.fromEntries(ids.map((id) => [id, { stars: 1 + int(3), time: 1 + int(90), shapes: 1 + int(5) }])));
      all[K('feathers')] = text(ids.filter(() => rnd() < 0.3));
      all[K('climb')] = text({ height: int(500), corn: int(50) });
      all[K('daily')] = text({ days: Object.fromEntries(Array.from({ length: 12 }, () => [int(20), { stars: 1 + int(3), time: int(60), shapes: 1 + int(4), ...(rnd() < 0.3 && { late: true }) }])), longest: int(4) });
      for (const k of Object.keys(all)) if (rnd() < 0.25) delete all[k];
      return all;
    };
    for (let round = 0; round < 12; round++) {
      const [a, b] = [some(), some()];
      const ab = shelf(a);
      await move(shelf(b).store, ab.store, 'add');
      const once = valuesIn(ab.store);
      await move(shelf(b).store, ab.store, 'add');
      expect(valuesIn(ab.store)).toEqual(once);
      // Nothing that either had is gone, and no record is lower.
      for (const from of [a, b]) {
        const had = valuesIn(shelf(from).store);
        const sum = summaryOf(had);
        const now = summaryOf(once);
        for (const k of Object.keys(sum) as Array<keyof typeof sum>) expect(now[k]).toBeGreaterThanOrEqual(sum[k]);
        for (const key of had.keys()) expect(once.has(key)).toBe(true);
        const was = had.get(K('progress')) as Record<string, { stars: number; time: number }> | undefined;
        const is = once.get(K('progress')) as Record<string, { stars: number; time: number }>;
        for (const [id, best] of Object.entries(was ?? {})) {
          expect(is[id].stars).toBeGreaterThanOrEqual(best.stars);
          expect(is[id].time).toBeLessThanOrEqual(best.time);
        }
      }
      // The records come out the same whichever device the code was made on.
      const ba = shelf(b);
      await move(shelf(a).store, ba.store, 'add');
      const other = valuesIn(ba.store);
      for (const name of ['progress', 'climb', 'daily', 'golf', 'duo', 'gauntlet']) expect(other.get(K(name)), name).toEqual(once.get(K(name)));
      expect(new Set(other.get(K('feathers')) as string[])).toEqual(new Set(once.get(K('feathers')) as string[]));
      }
  });

  it('shows beforehand what there will be', async () => {
    const a = shelf({ [K('progress')]: text({ [LEVELS[0].id]: { stars: 1, time: 5, shapes: 1 } }), [K('climb')]: text({ height: 5, corn: 5 }) });
    const code = open((await makeCode(shelf({ [K('progress')]: text({ [LEVELS[0].id]: { stars: 3, time: 9, shapes: 2 }, [LEVELS[1].id]: { stars: 2, time: 9, shapes: 2 } }) }).store, NOW)).code).values;
    expect(summaryOf(after(a.store, code, 'add'))).toMatchObject({ stars: 5, solved: 2 });
    expect(after(a.store, code, 'add').get(K('climb'))).toEqual({ height: 5, corn: 5 });
    expect(after(a.store, code, 'replace')).toBe(code);
    // Looking changes nothing.
    expect(Object.keys(a.all())).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------

describe('loading and taking it back', () => {
  it('keeps what was there, and puts it back exactly', async () => {
    const mine = { ...played(), [K('progress')]: `{"${LEVELS[0].id}":{"stars":1,"time":3,"shapes":1},  "odd one": 5}`, [K('daily')]: 'not json at all', 'sketchfall.progress.v1': '{}', ...DEVICE };
    delete (mine as Record<string, string>)[K('golf')];
    for (const how of ['add', 'replace'] as const) {
      const b = shelf(mine);
      expect(before(b.store)).toBeNull();
      expect(await move(shelf(played()).store, b.store, how)).toBe('done');
      expect(before(b.store)).toEqual({ at: NOW + 1, how });
      expect(b.all()).not.toEqual(mine);
      // What Undo would bring back can be looked at first.
      expect(beforeValues(b.store)).toEqual(valuesIn(shelf(mine).store));
      expect(summaryOf(beforeValues(b.store)!)).toMatchObject({ stars: 1, solved: 1, made: 2, days: 0 });
      expect(b.kept.has(K('golf'))).toBe(true);
      expect(undo(b.store)).toBe(true);
      expect(b.all()).toEqual(mine);
      expect(before(b.store)).toBeNull();
      expect(beforeValues(b.store)).toBeNull();
      expect(undo(b.store)).toBe(false);
    }
  });

  it('writes its note last, and only once it is all in says so', async () => {
    const b = shelf(played());
    const writes: Array<[string, string | null]> = [];
    const spy: Store = {
      getItem: b.store.getItem,
      setItem: (k, v) => (writes.push([k, v]), b.store.setItem(k, v)),
      removeItem: (k) => (writes.push([k, null]), b.store.removeItem(k)),
    };
    await load(spy, new Map([[K('climb'), { height: 999, corn: 1 }]]), 'add', NOW);
    expect(writes.map(([k]) => k)).toEqual([BEFORE_KEY, K('climb'), BEFORE_KEY]);
    expect(writes[0][1]).toContain('"pending":true');
    expect(writes[2][1]).not.toContain('pending');
    // Without Undo there is still a note, for the other tabs, and nothing to take back.
    writes.length = 0;
    await load(spy, new Map([[K('climb'), { height: 1000, corn: 1 }]]), 'add', NOW, { keep: false });
    expect(writes.map(([k]) => k)).toEqual([BEFORE_KEY, K('climb'), BEFORE_KEY]);
    expect(before(spy)).toBeNull();
    expect(undo(spy)).toBe(false);
    await load(spy, new Map([[K('climb'), { height: 2000, corn: 1 }]]), 'add', NOW);
    writes.length = 0;
    expect(undo(spy)).toBe(true);
    expect(writes).toEqual([[K('climb'), text({ height: 1000, corn: 31 })], [BEFORE_KEY, null]]);
  });

  it('takes back only the last load', async () => {
    const b = shelf({ [K('climb')]: text({ height: 1, corn: 1 }) });
    await move(shelf({ [K('climb')]: text({ height: 2, corn: 0 }) }).store, b.store, 'replace');
    await move(shelf({ [K('climb')]: text({ height: 3, corn: 0 }) }).store, b.store, 'replace');
    expect(undo(b.store)).toBe(true);
    expect(JSON.parse(b.kept.get(K('climb'))!)).toEqual({ height: 2, corn: 0 });
    expect(undo(b.store)).toBe(false);
  });

  it('changes nothing at all when the device will not take all of it', async () => {
    const code = open((await makeCode(shelf(played()).store, NOW)).code).values;
    const mine = { [K('climb')]: text({ height: 1, corn: 1 }), [K('feathers')]: '["a"]' };
    const size = Object.entries(mine).reduce((n, [k, v]) => n + k.length + v.length, 0);
    let failed = 0;
    for (let room = size; room < size + 60_000; room += 997) {
      for (const how of ['add', 'replace'] as const) {
        const b = shelf(mine, room);
        const went = await load(b.store, code, how, NOW);
        if (went === 'done') {
          expect(valuesIn(b.store).size).toBe(CARRIED.length);
          continue;
        }
        failed++;
        expect(b.all()).toEqual(mine);
        if (went === 'failed') continue;
        // No room for what Undo needs: it can go in without, if there is room for that.
        expect(went).toBe('no room');
        const without = await load(b.store, code, how, NOW, { keep: false });
        if (without === 'done') expect(before(b.store)).toBeNull();
        else expect(b.all()).toEqual(mine);
      }
    }
    expect(failed).toBeGreaterThan(10);
  });

  it('gives up without harm where there is no storage', async () => {
    const dead: Store = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(valuesIn(dead).size).toBe(0);
    expect((await makeCode(dead, NOW)).code).toMatch(/^CHICKEN1/);
    expect(await load(dead, new Map([[K('climb'), { height: 1, corn: 1 }]]), 'add', NOW)).toBe('failed');
    expect(undo(dead)).toBe(false);
    expect(before(dead)).toBeNull();
    // One that forgets what it is told.
    const deaf: Store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    expect(await load(deaf, new Map([[K('climb'), { height: 1, corn: 1 }]]), 'add', NOW)).toBe('no room');
    expect(await load(deaf, new Map([[K('climb'), { height: 1, corn: 1 }]]), 'add', NOW, { keep: false })).toBe('failed');
  });

  it('keeps an older undo when a load fails', async () => {
    const b = shelf({ [K('climb')]: text({ height: 1, corn: 1 }) });
    await move(shelf({ [K('climb')]: text({ height: 2, corn: 0 }) }).store, b.store, 'replace');
    const note = b.kept.get(BEFORE_KEY)!;
    const full = shelf(b.all(), Object.entries(b.all()).reduce((n, [k, v]) => n + k.length + v.length, 0) + 300);
    expect(await load(full.store, open((await makeCode(shelf(played()).store, NOW)).code).values, 'add', NOW + 5)).not.toBe('done');
    expect(full.kept.get(BEFORE_KEY)).toBe(note);
  });

  it('takes nothing from a note for Undo that was tampered with', async () => {
    const b = shelf({ [K('climb')]: text({ height: 1, corn: 1 }), [K('sound')]: 'on' });
    const forged = { [K('climb')]: '{"height":9,"corn":9}', [K('sound')]: 'off', 'somebody.else': 'x', [K('feathers')]: 7 };
    b.kept.set(BEFORE_KEY, text({ at: 5, how: 'add', was: await packText(text(forged)) }));
    expect(undo(b.store)).toBe(true);
    expect(b.all()).toEqual({ [K('climb')]: forged[K('climb')], [K('sound')]: 'on' });
    for (const bad of ['', 'x', '{}', '{"at":1,"how":"add"}', '{"at":1,"how":"add","was":"z.AAAA"}', '{"at":"1","how":"add","was":"p.e30"}', '{"at":1,"how":"sideways","was":"p.e30"}']) {
      b.kept.set(BEFORE_KEY, bad);
      const was = b.all();
      expect(undo(b.store), bad).toBe(false);
      expect(b.all()).toEqual(was);
    }
  });
});

// ---------------------------------------------------------------------------------------------

describe('a code from a stranger', () => {
  const sealedCode = (keys: unknown) => packCode(keys as Record<string, unknown>, NOW);

  /** What the game's own readers make of what is in storage: none of them may trip over it. */
  const readBack = async (store: Store) => {
    const g = globalThis as { localStorage?: unknown };
    const had = g.localStorage;
    g.localStorage = store;
    try {
      const out = [
        (await import('../src/game/storage')).loadProgress(),
        [...(await import('../src/game/feathers')).loadFeathers()],
        (await import('../src/editor/store')).myLevels(),
        (await import('../src/game/daily/calendar')).loadLog(),
        (await import('../src/game/journey')).cleanWhereabouts(JSON.parse(store.getItem(K('journey')) ?? 'null')),
        (await import('../src/fair/chain/store')).loadChain(),
        (await import('../src/fair/climb/best')).loadClimb(),
        (await import('../src/fair/golf/book')).loadBook(),
        (await import('../src/fair/duo/best')).loadDuo(),
        (await import('../src/fair/gauntlet/store')).loadBook(),
        (await import('../src/free/store')).loadBoard(),
      ];
      return text(out);
    } finally {
      g.localStorage = had;
    }
  };

  it('takes only what the game would have kept itself', async () => {
    const hostile = {
      [K('progress')]: {
        [LEVELS[0].id]: { stars: 3, time: 5, shapes: 1, extra: '<img src=x onerror=alert(1)>' },
        [LEVELS[1].id]: { stars: 99, time: 5, shapes: 1 },
        [LEVELS[2].id]: { stars: 2, time: -1, shapes: 1 },
        [LEVELS[3].id]: { stars: 2, time: '5', shapes: 1 },
        [LEVELS[4].id]: { stars: 2.5, time: 5, shapes: 1 },
        [LEVELS[5].id]: { stars: 2, time: 5, shapes: 1e9 },
        [LEVELS[6].id]: null,
        [LEVELS[7].id]: [3, 5, 1],
        '<script>alert(1)</script>': { stars: 3, time: 5, shapes: 1 },
        'UPPER': { stars: 3, time: 5, shapes: 1 },
        'a-level-of-tomorrow': { stars: 1, time: 5, shapes: 1 },
      },
      [K('feathers')]: [LEVELS[0].id, LEVELS[0].id, 7, null, '<b>', { id: 'x' }, 'ok-id'],
      [K('flock-kept')]: ['golden', 'golden', 'javascript:alert(1)', 5, 'crown'],
      [K('flock-seen')]: 'golden',
      [K('outfit')]: { breed: 'dragon', hat: 'crown', extra: 1 },
      [K('my-levels')]: {
        levels: [
          { id: 'good', code: level(1, 'Fine'), at: 5, solved: { rules: 'made up', time: 1, shapes: 1 } },
          { id: 'good', code: level(2, 'Twice'), at: 4 },
          { id: 'bad', code: 'AAAA', at: 5 },
          { id: 'x'.repeat(50), code: level(1, 'Long name'), at: 5 },
          { id: 'when', code: level(1, 'When'), at: -1 },
          { id: 'huge', code: 'A'.repeat(9000), at: 5 },
          null,
          'level',
        ],
        evil: true,
      },
      [K('daily')]: { days: { 1: { stars: 3, time: 5, shapes: 1 }, x: { stars: 3, time: 5, shapes: 1 }, 2: { stars: 0, time: 5, shapes: 1 }, 3: 'yes' }, longest: 1e12 },
      [K('journey')]: { at: 'nowhere', on: true },
      [K('last-level')]: '../../etc/passwd',
      [K('chain')]: { best: { knock: { score: 1e9, line: line(3) }, farm: { score: 50, line: [[1e9, 1]] }, mills: { score: 60, line: line(2) }, nonsense: { score: 5, line: line(2) } }, last: 'nonsense' },
      [K('climb')]: { height: 1e99, corn: -5 },
      [K('golf')]: { rounds: { front: { scores: [1, 2, 'x'] } }, best: { front: [1] }, holes: { front: 'all' } },
      [K('duo')]: { stars: { meet: 9, nope: 3 }, wins: [-1, 'lots'], next: 1.5 },
      [K('gauntlet')]: { runs: { daily: { levels: ['nope'] } }, best: { passed: 99, ink: 1, lives: 1 }, today: { day: 'x' } },
      [K('free')]: { code: 'AAAA', lines: [['normal', [[1, 1]]]] },
    };
    const values = open(await sealedCode(hostile)).values;
    expect(values.get(K('progress'))).toEqual({ [LEVELS[0].id]: { stars: 3, time: 5, shapes: 1 }, 'a-level-of-tomorrow': { stars: 1, time: 5, shapes: 1 } });
    expect(values.get(K('feathers'))).toEqual([LEVELS[0].id, 'ok-id']);
    expect(values.get(K('flock-kept'))).toEqual(['golden', 'crown']);
    expect(values.has(K('flock-seen'))).toBe(false);
    expect(values.get(K('outfit'))).toEqual({ hat: 'crown' });
    expect(values.get(K('my-levels'))).toEqual({ levels: [{ id: 'good', code: level(1, 'Fine'), at: 5 }] });
    // However long it says the streak was, it is counted.
    expect(values.get(K('daily'))).toEqual({ days: { 1: { stars: 3, time: 5, shapes: 1 } }, longest: 1 });
    expect(values.has(K('journey'))).toBe(false);
    expect(values.has(K('last-level'))).toBe(false);
    expect(values.get(K('chain'))).toEqual({ best: { mills: { score: 60, line: line(2) } } });
    expect(values.get(K('climb'))).toEqual({ height: 99_999, corn: 0 });
    expect(values.get(K('duo'))).toEqual({ stars: { meet: 3 }, wins: [0, 0], next: 1 });
    expect(values.get(K('gauntlet'))).toEqual({ runs: {}, best: null, today: null });
    expect(values.has(K('free'))).toBe(false);
    // Nothing of what was dropped is anywhere in what is kept.
    expect(text([...values])).not.toMatch(/script|onerror|javascript|passwd|evil|extra|nonsense|dragon/);
  });

  it('can not reach into the game through the names of things', async () => {
    const body = `{"game":"chicken-scratch","made":${NOW},"keys":{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"${K('progress')}":{"__proto__":{"stars":3,"time":1,"shapes":1},"constructor":{"stars":3,"time":1,"shapes":1},"toString":{"stars":3,"time":1,"shapes":1}},"${K('duo')}":{"stars":{"__proto__":3,"meet":2},"__proto__":{"wins":[5,5]}},"${K('chain')}":{"best":{"__proto__":{"score":5,"line":[[1,1]]},"hasOwnProperty":{"score":5,"line":[[1,1]]}}}}}`;
    const start = `${NAME}${VERSION}.${await packText(body, true)}`;
    const opened = open(`${start}.${checkOf(start)}`);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    expect(opened.newer).toBe(true);
    const progress = opened.values.get(K('progress')) as object;
    expect(Object.getPrototypeOf(progress)).toBe(Object.prototype);
    expect(Object.keys(progress)).toEqual(['constructor']);
    expect(opened.values.get(K('duo'))).toEqual({ stars: { meet: 2 }, wins: [0, 0], next: 0 });
    expect(opened.values.get(K('chain'))).toEqual({ best: {} });
    const b = shelf(played());
    expect(await load(b.store, opened.values, 'add', NOW)).toBe('done');
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    expect(Object.keys(JSON.parse(b.kept.get(K('progress'))!))).toHaveLength(201);
  });

  it('caps what one key may bring', async () => {
    const lots = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`level-${i}`, { stars: 3, time: 1, shapes: 1 }]));
    const levels = Array.from({ length: 2000 }, (_, i) => ({ id: `l${i}`, code: level(i % 50, `Level ${i}`), at: i }));
    const days = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [i, { stars: 3, time: 1, shapes: 1 }]));
    const values = open(await sealedCode({ [K('progress')]: lots, [K('feathers')]: Object.keys(lots), [K('my-levels')]: { levels }, [K('daily')]: { days, longest: 3 }, [K('flock-kept')]: Array.from({ length: 5000 }, (_, i) => `hat${'a'.repeat(i % 20)}`) })).values;
    expect(Object.keys(values.get(K('progress')) as object)).toHaveLength(5000);
    expect(values.get(K('feathers'))).toHaveLength(5000);
    const made = (values.get(K('my-levels')) as { levels: Array<{ id: string }> }).levels;
    // The newest ones.
    expect(made).toHaveLength(300);
    expect(made[0].id).toBe('l1999');
    expect(values.has(K('daily'))).toBe(false);
    expect((values.get(K('flock-kept')) as string[]).length).toBeLessThanOrEqual(500);
    // One value that is too big for its key is not carried; the rest still is.
    const big = open(await sealedCode({ [K('climb')]: { height: 4, corn: 4 }, [K('free')]: { code: level(1, ''), lines: Array.from({ length: 20 }, () => ['normal', Array.from({ length: 800 }, (_, i) => [1 + (i % 90) / 10 + 0.001, 1 + (i % 50) / 10 + 0.001])]) } })).values;
    expect([...big.keys()]).toEqual([K('climb'), K('free')]);
  });

  it('survives whatever is thrown at it, and the game survives what it lets in', async () => {
    const { int, pick, rnd } = dice(99);
    const junk = (depth = 0): unknown => {
      const kinds = ['n', 's', 'b', 'null', 'big', 'neg', 'id', 'word'];
      const kind = pick(depth > 3 ? kinds : [...kinds, 'list', 'list', 'record', 'record', 'record']);
      if (kind === 'n') return int(10);
      if (kind === 's') return pick(['', 'x', '__proto__', '<script>', 'CHICKEN1.p.e30.00000000', '\u0000', 'normal', 'knock', 'front', 'daily', 'surprise-3', 'rhode', 'crown']);
      if (kind === 'b') return rnd() < 0.5;
      if (kind === 'null') return null;
      if (kind === 'big') return pick([1e308, 1e21, Number.MAX_SAFE_INTEGER, 2 ** 31, 0.1, 1e-9]);
      if (kind === 'neg') return -int(1000);
      if (kind === 'id') return pick(LEVELS).id;
      if (kind === 'word') return level(int(9), 'Fuzz');
      if (kind === 'list') return Array.from({ length: int(5) }, () => junk(depth + 1));
      const names = ['stars', 'time', 'shapes', 'levels', 'id', 'code', 'at', 'solved', 'rules', 'days', 'longest', 'late', 'best', 'last', 'score', 'line', 'height', 'corn', 'rounds', 'holes', 'front', 'back', 'scores', 'fines', 'begun', 'wins', 'next', 'meet', 'runs', 'today', 'day', 'daily', 'random', 'passed', 'ink', 'lives', 'pot', 'used', 'trying', 'lines', 'breed', 'hat', 'on', 'knock', '1', '2', '__proto__', pick(LEVELS).id];
      return Object.fromEntries(Array.from({ length: int(6) }, () => [pick(names), junk(depth + 1)]));
    };
    /** Something that looks like what a key holds, with parts of it swapped for junk. */
    const spoil = (v: unknown): unknown => {
      if (rnd() < 0.12) return junk();
      if (Array.isArray(v)) return v.map(spoil);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, inner]) => [rnd() < 0.05 ? pick(['__proto__', 'x', '']) : k, spoil(inner)]));
      return v;
    };
    const good = Object.fromEntries(Object.entries(played()).map(([k, raw]) => [k, k === K('last-level') ? raw : JSON.parse(raw)]));
    const here = played();
    for (let i = 0; i < 300; i++) {
      const keys = Object.fromEntries(CARRIED.map((c) => [c.key, i % 3 === 0 ? junk() : spoil(good[c.key])]));
      const opened = openCode(await sealedCode(keys), NOW);
      expect(opened.ok).toBe(true);
      if (!opened.ok) continue;
      // What was let in is what a second look lets in too: it is in the game's own form already.
      const again = open(await sealedCode(Object.fromEntries(opened.values))).values;
      expect(text([...again]), `round ${i}`).toBe(text([...opened.values]));
      for (const how of ['add', 'replace'] as const) {
        const b = shelf(here);
        expect(await load(b.store, opened.values, how, NOW)).toBe('done');
        await expect(readBack(b.store)).resolves.toBeTypeOf('string');
        for (const v of b.kept.values()) expect(v.length).toBeLessThan(2_500_000);
        expect(valuesIn(b.store).size).toBeGreaterThan(0);
        expect(undo(b.store)).toBe(true);
        expect(b.all()).toEqual(here);
      }
    }
  });

  it('survives a text that was mangled anywhere, and changes nothing for it', async () => {
    const { int } = dice(4);
    const code = (await makeCode(shelf(played()).store, NOW)).code;
    const letters = 'ABCxyz019-_. \n=+/';
    let read = 0;
    for (let i = 0; i < 1500; i++) {
      let mangled = code;
      for (let c = 0; c <= int(3); c++) {
        const at = int(mangled.length);
        const way = int(4);
        mangled = way === 0 ? mangled.slice(0, at) + letters[int(letters.length)] + mangled.slice(at + 1) : way === 1 ? mangled.slice(0, at) + mangled.slice(at + 1 + int(40)) : way === 2 ? mangled.slice(0, at) : mangled.slice(0, at) + mangled.slice(int(mangled.length), int(mangled.length)) + mangled.slice(at);
      }
      const opened = openCode(mangled, NOW);
      // White space, and losing nothing, are the only changes it comes through.
      if (opened.ok) expect(mangled.replace(/\s/g, '')).toBe(code);
      if (opened.ok) read++;
      else expect(WHY[opened.why]).toMatch(/Nothing was changed\.$/);
    }
    expect(read).toBeLessThan(200);
  });
});

// ---------------------------------------------------------------------------------------------

describe('a key that somebody adds', () => {
  it('is not carried until it is in the list', async () => {
    const a = shelf({ ...played(), [K('badges')]: '["first-egg"]', [K('boat-race')]: '{"best":3}' });
    const b = shelf();
    await move(a.store, b.store, 'replace');
    expect(b.kept.has(K('badges'))).toBe(false);
    expect(b.kept.has(K('boat-race'))).toBe(false);
    // Nor is one that is on the device touched by a load.
    const c = shelf({ [K('badges')]: '["first-egg"]' });
    await move(a.store, c.store, 'replace');
    expect(c.kept.get(K('badges'))).toBe('["first-egg"]');
  });

  it('is carried with one line, by rules that need not know what is in it', async () => {
    const carried: Carried[] = [
      ...CARRIED,
      { key: K('badges'), clean: plainData, merge: records({ sets: ['seen'] }), most: 100_000 },
      { key: K('boat-race'), clean: plainData, merge: records({ higher: ['bosses', 'streak'], lower: ['time'] }) },
      { key: K('reels'), clean: plainData, merge: eachBest((a, b) => a.time < b.time), most: 2_000_000, heavy: true, what: 'your best runs' },
    ];
    const a = shelf({ [K('badges')]: text({ got: { egg: 5, fox: 9 }, seen: ['egg'] }), [K('boat-race')]: text({ bosses: 4, time: 300, streak: 1, last: 'a' }), [K('reels')]: text({ 'barn-door': { time: 5, inputs: [1, 2, 3] }, yard: { time: 9, inputs: [[1, 2]] } }) });
    const b = shelf({ [K('badges')]: text({ got: { egg: 7, hen: 1 }, seen: ['hen'] }), [K('boat-race')]: text({ bosses: 6, time: 400, streak: 0 }), [K('reels')]: text({ 'barn-door': { time: 4, inputs: [9] }, yard: { time: 12, inputs: [7] } }) });
    expect(await move(a.store, b.store, 'add', carried)).toBe('done');
    expect(JSON.parse(b.kept.get(K('badges'))!)).toEqual({ got: { egg: 7, hen: 1, fox: 9 }, seen: ['hen', 'egg'] });
    expect(JSON.parse(b.kept.get(K('boat-race'))!)).toEqual({ bosses: 6, time: 300, streak: 1, last: 'a' });
    expect(JSON.parse(b.kept.get(K('reels'))!)).toEqual({ 'barn-door': { time: 4, inputs: [9] }, yard: { time: 9, inputs: [[1, 2]] } });
    expect(undo(b.store, carried)).toBe(true);
    expect(JSON.parse(b.kept.get(K('boat-race'))!)).toEqual({ bosses: 6, time: 400, streak: 0 });
    const c = shelf();
    await move(a.store, c.store, 'replace', carried);
    expect(c.kept.get(K('boat-race'))).toBe(a.kept.get(K('boat-race')));
  });

  it('has rules for plain data that hold whatever comes', () => {
    expect(fillIn({ a: 1, b: [1, 2], c: { d: 'x' } }, { a: 2, b: [2, 3], c: { e: 'y' }, f: null })).toEqual({ a: 1, b: [1, 2], c: { d: 'x', e: 'y' }, f: null });
    expect(fillIn([1, 2], [3])).toEqual([1, 2]);
    expect(allOf(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(allOf(['a', ['b']], ['c'])).toEqual(['a', ['b']]);
    expect(allOf({ a: [1] }, { a: [2] })).toEqual({ a: [1] });
    expect(fillIn(null, { a: 1 })).toEqual({ a: 1 });
    expect(fillIn('here', 'code')).toBe('here');
    expect(fillIn({ a: 1 }, [1])).toEqual({ a: 1 });
    const best = records({ higher: ['score'], lower: ['time'], sets: ['got'] });
    expect(best({ score: 1, time: 9, n: 1, deep: { score: 5, time: 1, got: ['a'], moves: [1] } }, { score: 3, time: 4, n: 2, deep: { score: 2, time: 8, got: ['b'], moves: [2] } })).toEqual({ score: 3, time: 4, n: 1, deep: { score: 5, time: 1, got: ['a', 'b'], moves: [1] } });
    const quicker = eachBest((a, b) => a.time < b.time);
    expect(quicker({ a: { time: 5, moves: [1] }, b: { time: 2, moves: [2] } }, { a: { time: 3, moves: [3] }, b: { time: 2, moves: [4] }, c: { time: 9, moves: [5] } })).toEqual({ a: { time: 3, moves: [3] }, b: { time: 2, moves: [2] }, c: { time: 9, moves: [5] } });
    expect(quicker(null, { a: 1 })).toEqual({ a: 1 });
    expect(quicker([1], { a: 1 })).toEqual([1]);
    // Names that mean something to an object are names like any other.
    const odd = JSON.parse('{"__proto__":{"x":1},"constructor":2}') as unknown;
    const out = fillIn({ a: 1 }, odd) as Record<string, unknown>;
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(Object.keys(out)).toEqual(['a', '__proto__', 'constructor']);
    expect(({} as { x?: number }).x).toBeUndefined();
    expect(plainData({ a: [1, { b: null }] })).toEqual({ a: [1, { b: null }] });
    expect(plainData(undefined)).toBeNull();
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = [deep];
    expect(plainData(deep)).toBeNull();
    const entry: Carried = { key: 'k', clean: plainData, merge: fillIn };
    expect(checked(entry, 'x'.repeat(30_000))).toBeNull();
    expect(checked(entry, 'x'.repeat(30_000), true)).toHaveLength(30_000);
    expect(checked({ ...entry, clean: () => { throw new Error('no'); } }, 1)).toBeNull();
  });

  it('can not undo a merge that goes wrong into losing what is here', async () => {
    const carried: Carried[] = [{ key: K('boat-race'), clean: plainData, merge: () => { throw new Error('no'); } }, { key: K('badges'), clean: plainData, merge: () => null }];
    const b = shelf({ [K('boat-race')]: '{"best":3}', [K('badges')]: '[1]' });
    await move(shelf({ [K('boat-race')]: '{"best":9}', [K('badges')]: '[2]' }).store, b.store, 'add', carried);
    expect(b.kept.get(K('boat-race'))).toBe('{"best":3}');
    expect(b.kept.get(K('badges'))).toBe('[1]');
  });
});

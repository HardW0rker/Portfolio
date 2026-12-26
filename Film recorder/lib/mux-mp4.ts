import type { Mp4Sample, Mp4Track } from '../model/types';

// Минимальный MP4 с одной дорожкой H.264: ftyp, moov с таблицами кадров и mdat одним куском. moov идёт перед mdat,
// чтобы ролик начинал играть, не дочитывая файл. Кадры — в порядке показа, без B-кадров: их WebCodecs здесь не даёт

/** Тиков в секунде у дорожки: кадр 60 к/с — ровно 1500 тиков. */
const TIMESCALE = 90000;
/** Единичная матрица поворота роликов MP4. */
const MATRIX = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000];
/** Язык дорожки «und» в упаковке ISO 639-2. */
const LANGUAGE_UND = 0x55c4;

type Part = number[] | Uint8Array<ArrayBuffer>;

const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

const box = (type: string, ...parts: Part[]): Uint8Array<ArrayBuffer> => {
  const size = 8 + parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  out.set([...u32(size), ...ascii(type)]);
  let at = 8;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const fullBox = (type: string, flags: number, ...parts: Part[]): Uint8Array<ArrayBuffer> =>
  box(type, [0, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255], ...parts);

// [Step] Длительность кадра — до следующего, последнего — как у соседей; подряд одинаковые сжимаются в одну строку stts
const sampleDeltas = (samples: readonly Mp4Sample[], frameTicks: number): number[] =>
  samples.map((sample, i) => {
    const next = samples[i + 1];
    return next ? Math.round(((next.timestamp - sample.timestamp) * TIMESCALE) / 1e6) : frameTicks;
  });

const timeToSample = (deltas: readonly number[]): number[] => {
  const runs: [number, number][] = [];
  for (const delta of deltas) {
    const last = runs[runs.length - 1];
    if (last && last[1] === delta) last[0] += 1;
    else runs.push([1, delta]);
  }
  return [...u32(runs.length), ...runs.flatMap(([count, delta]) => [...u32(count), ...u32(delta)])];
};

const sampleEntry = (track: Mp4Track): Uint8Array<ArrayBuffer> =>
  box(
    'avc1',
    [0, 0, 0, 0, 0, 0, ...u16(1), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(0)],
    [...u16(track.width), ...u16(track.height), ...u32(0x00480000), ...u32(0x00480000), ...u32(0), ...u16(1)],
    new Uint8Array(32),
    [...u16(0x0018), ...u16(0xffff)],
    box('avcC', track.avcC),
  );

const sampleTable = (
  track: Mp4Track,
  samples: readonly Mp4Sample[],
  deltas: number[],
  offset: number,
): Uint8Array<ArrayBuffer> => {
  const keys = samples.flatMap((sample, i) => (sample.isKey ? [i + 1] : []));
  return box(
    'stbl',
    fullBox('stsd', 0, u32(1), sampleEntry(track)),
    fullBox('stts', 0, timeToSample(deltas)),
    fullBox('stss', 0, u32(keys.length), keys.flatMap(u32)),
    fullBox('stsc', 0, u32(1), u32(1), u32(samples.length), u32(1)),
    fullBox(
      'stsz',
      0,
      u32(0),
      u32(samples.length),
      samples.flatMap((sample) => u32(sample.data.length)),
    ),
    fullBox('stco', 0, u32(1), u32(offset)),
  );
};

const movie = (track: Mp4Track, samples: readonly Mp4Sample[], offset: number): Uint8Array<ArrayBuffer> => {
  const deltas = sampleDeltas(samples, Math.round(track.frameUs * (TIMESCALE / 1e6)));
  const duration = deltas.reduce((sum, delta) => sum + delta, 0);
  const matrix = MATRIX.flatMap(u32);
  const media = box(
    'mdia',
    fullBox('mdhd', 0, u32(0), u32(0), u32(TIMESCALE), u32(duration), u16(LANGUAGE_UND), u16(0)),
    fullBox('hdlr', 0, u32(0), ascii('vide'), u32(0), u32(0), u32(0), [...ascii('VideoHandler'), 0]),
    box(
      'minf',
      fullBox('vmhd', 1, u16(0), u16(0), u16(0), u16(0)),
      box('dinf', fullBox('dref', 0, u32(1), fullBox('url ', 1))),
      sampleTable(track, samples, deltas, offset),
    ),
  );
  // mvhd: времена, шкала, длительность, скорость 1, громкость 1, резерв, матрица, pre_defined, номер следующей дорожки
  const header = fullBox(
    'mvhd',
    0,
    [...u32(0), ...u32(0), ...u32(TIMESCALE), ...u32(duration), ...u32(0x00010000), ...u16(0x0100), ...u16(0)],
    new Uint8Array(8),
    matrix,
    new Uint8Array(24),
    u32(2),
  );
  // tkhd (включена, в ролике): времена, номер 1, резерв, длительность, резерв, слой, группа, громкость, матрица, размер
  const trackHeader = fullBox(
    'tkhd',
    3,
    [...u32(0), ...u32(0), ...u32(1), ...u32(0), ...u32(duration)],
    new Uint8Array(16),
    matrix,
    [...u32(track.width * 65536), ...u32(track.height * 65536)],
  );
  return box('moov', header, box('trak', trackHeader, media));
};

/**
 * Собирает ролик MP4 из кадров H.264 кодера WebCodecs (avc: { format: 'avc' }).
 * @example
 * muxMp4({ width: 720, height: 1556, avcC, frameUs: 16667 }, samples); // Blob video/mp4
 */
const muxMp4 = (track: Mp4Track, samples: readonly Mp4Sample[]): Blob => {
  // [Guard] Кадры не по порядку показа значат B-кадры: без таблицы ctts ролик играл бы их вперемешку
  if (samples.some((sample, i) => i > 0 && sample.timestamp <= samples[i - 1].timestamp)) {
    throw new Error('Кодер выдал кадры не по порядку показа');
  }
  const head = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2avc1mp41'));
  const mediaBytes = samples.reduce((sum, sample) => sum + sample.data.length, 0);
  const offset = head.length + movie(track, samples, 0).length + 8;
  return new Blob(
    [
      head,
      movie(track, samples, offset),
      new Uint8Array([...u32(8 + mediaBytes), ...ascii('mdat')]),
      ...samples.map((sample) => sample.data),
    ],
    {
      type: 'video/mp4',
    },
  );
};

export { muxMp4 };

'use strict';
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { promisify } = require('node:util');
const {
  ALGORITHM_VERSION,
  GAP_DETECTOR,
  MIN_CORRELATION,
  MIN_COVERAGE,
  PAIR_MAX_GAP_MS,
  SUSPECT_DIFFERENCE_DB,
} = require('./audio-verification');

const { localAlignment, offsetAt } = require('./audio-local-alignment');
const { diagnoseWindows } = require('./audio-diagnostics');

const run = promisify(execFile);
const RATE = 4000;
const MAX_SECONDS = 900;
const FRAME_SAMPLES = RATE / 20;
const WINDOW_SAMPLES = RATE / 4;
const MAX_OFFSET_FRAMES = 200;
const MIN_ENERGY = 1e-6;
const MAX_LOCAL_DIFFERENCE_DB = 1;
const MIN_LOCAL_CORRELATION = 0.98;
/** Полоса голоса, которую сохраняет декодирование в 4 кГц: форманты речи выше баса и ниже частоты Найквиста. */
const VOICE_BAND_HZ = [300, 1900];
const VOICE_FRAME = 256;
const VOICE_HOP = VOICE_FRAME / 2;
/** Соседство пропуска, по которому выравнивается громкость пары в полосе голоса. */
const VOICE_CONTEXT_MS = 1500;
/**
 * Голос кандидата в окне громче обычной разницы пары на 8 дБ — слово вырезано из голоса записи, даже если бит играет и
 * общая громкость почти не изменилась. На 372 размеченных находках (2026-11-10) порог отметил 62% вырезок, которые
 * заменил владелец, и 16% ложных находок; на 107 записях против их же перекодирования — ни одного окна.
 */
const VOICE_GAP_DB = 8;
/** Обычная разница пары в полосе голоса — медиана по 16 окнам (4 с) с каждой стороны: пропуск короче их половины. */
const VOICE_CONTEXT_WINDOWS = 16;
/** Голос кандидата тише своей медианы на 20 дБ — тишина или проигрыш, а не слово. */
const VOICE_AUDIBLE_DB = 20;
/** Кадры у самых краёв пропуска не относятся ни к нему, ни к соседству. */
const VOICE_MARGIN_MS = 100;
const HANN = Float64Array.from(
  { length: VOICE_FRAME },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (VOICE_FRAME - 1)),
);

/** Декодирование ограничено пятнадцатью минутами, одним потоком и памятью одной дорожки. */
const decode = async (file, signal) => {
  const { stdout: duration } = await run(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
    { timeout: 15_000, signal },
  );
  const seconds = Number(duration);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_SECONDS)
    throw new Error(`Длительность вне 1…${MAX_SECONDS} с: ${file}`);
  const { stdout } = await run(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-threads',
      '1',
      '-i',
      file,
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(RATE),
      '-f',
      'f32le',
      '-',
    ],
    { encoding: 'buffer', timeout: 90_000, maxBuffer: MAX_SECONDS * RATE * 4 + 4096, signal },
  );
  const pcm = new Float32Array(stdout.length / 4);
  for (let i = 0; i < pcm.length; i++) pcm[i] = stdout.readFloatLE(i * 4);
  if (!pcm.length || pcm.some((sample) => !Number.isFinite(sample))) throw new Error(`Повреждённое аудио: ${file}`);
  return pcm;
};

const envelope = (pcm) => {
  const result = new Float64Array(Math.floor(pcm.length / FRAME_SAMPLES));
  for (let i = 0; i < result.length; i++) {
    let energy = 0;
    for (let j = 0; j < FRAME_SAMPLES; j++) energy += pcm[i * FRAME_SAMPLES + j] ** 2;
    result[i] = Math.log(Math.max(MIN_ENERGY, energy / FRAME_SAMPLES));
  }
  // [Step] Изменение громкости устойчивее к общему усилению и помогает совместить ритмические атаки.
  return result.map((level, i) => (i ? level - result[i - 1] : 0));
};

const correlation = (reference, candidate, offset, step = 1) => {
  const start = Math.max(0, -offset);
  const end = Math.min(reference.length, candidate.length - offset);
  let cross = 0;
  let left = 0;
  let right = 0;
  for (let i = start; i < end; i += step) {
    cross += reference[i] * candidate[i + offset];
    left += reference[i] ** 2;
    right += candidate[i + offset] ** 2;
  }
  return left > 0 && right > 0 ? Math.max(-1, Math.min(1, cross / Math.sqrt(left * right))) : 0;
};

/** Сначала атаки с шагом 50 мс, затем волна с точностью одного отсчёта. */
const align = (reference, candidate) => {
  const left = envelope(reference);
  const right = envelope(candidate);
  let coarse = 0;
  let best = -1;
  for (let offset = -MAX_OFFSET_FRAMES; offset <= MAX_OFFSET_FRAMES; offset++) {
    const score = correlation(left, right, offset, 2);
    if (score > best) {
      best = score;
      coarse = offset * FRAME_SAMPLES;
    }
  }
  let fine = coarse;
  let score = -1;
  for (let offset = coarse - FRAME_SAMPLES; offset <= coarse + FRAME_SAMPLES; offset++) {
    const value = Math.abs(correlation(reference, candidate, offset, 23));
    if (value > score) {
      score = value;
      fine = offset;
    }
  }
  return { offset: fine, score: Math.abs(correlation(reference, candidate, fine, 7)) };
};

const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

// Поворотные множители прохода размера size: те же Math.cos и Math.sin от step * k, посчитанные один раз, а не в
// каждой бабочке — на паре без совпадения это десятки тысяч преобразований
const TWIDDLES = new Map();
const twiddlesOf = (size) => {
  const cached = TWIDDLES.get(size);
  if (cached) return cached;
  const step = (-2 * Math.PI) / size;
  const table = { cos: new Float64Array(size / 2), sin: new Float64Array(size / 2) };
  for (let k = 0; k < size / 2; k++) {
    table.cos[k] = Math.cos(step * k);
    table.sin[k] = Math.sin(step * k);
  }
  TWIDDLES.set(size, table);
  return table;
};

// Быстрое преобразование Фурье по основанию 2 на месте; порядок действий прежний — числа совпадают до бита
const fft = (re, im) => {
  for (let i = 1, j = 0; i < re.length; i++) {
    let bit = re.length >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const real = re[i];
      re[i] = re[j];
      re[j] = real;
      const imaginary = im[i];
      im[i] = im[j];
      im[j] = imaginary;
    }
  }
  for (let size = 2; size <= re.length; size <<= 1) {
    const half = size / 2;
    const { cos, sin } = twiddlesOf(size);
    for (let start = 0; start < re.length; start += size)
      for (let k = 0; k < half; k++) {
        const a = start + k;
        const b = a + half;
        const xr = re[b] * cos[k] - im[b] * sin[k];
        const xi = re[b] * sin[k] + im[b] * cos[k];
        const ar = re[a];
        const ai = im[a];
        re[b] = ar - xr;
        im[b] = ai - xi;
        re[a] = ar + xr;
        im[a] = ai + xi;
      }
  }
};

// Мощность полосы голоса в кадре записи, начинающемся с отсчёта at
const spectralPower = (pcm, at) => {
  const re = Float64Array.from(HANN, (weight, i) => pcm[at + i] * weight);
  const im = new Float64Array(VOICE_FRAME);
  fft(re, im);
  let power = 0;
  const last = Math.floor((VOICE_BAND_HZ[1] * VOICE_FRAME) / RATE);
  for (let k = Math.ceil((VOICE_BAND_HZ[0] * VOICE_FRAME) / RATE); k <= last; k++) power += re[k] ** 2 + im[k] ** 2;
  const bins = Array.from({ length: VOICE_FRAME / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2);
  const total = bins.slice(1).reduce((sum, value) => sum + value, 0);
  let peak = 0;
  for (let k = 2; k < bins.length - 1; k++) peak = Math.max(peak, bins[k - 1] + bins[k] + bins[k + 1]);
  return { power, tone: total > 1e-8 ? peak / total : 0 };
};
const voicePower = (pcm, at) => spectralPower(pcm, at).power;

const toDb = (power) => 10 * Math.log10(power + 1e-10);

// Уровень полосы голоса в кадре записи, начинающемся с отсчёта at, дБ
const voiceLevel = (pcm, at) => toDb(voicePower(pcm, at));

// Насколько голос кандидата громче, чем у записи, в отрезке startMs–endMs записи: средняя разница уровня полосы голоса
// минус обычная разница пары в соседних 1,5 с. Вырезанное из голоса слово даёт +5…+20 дБ, лишний звук другой версии
// песни — около нуля. null — отрезок не поместился в обе записи.
const voiceDifferenceDb = (reference, candidate, offset, { startMs, endMs }) => {
  const inside = [];
  const around = [];
  const from = Math.max(0, Math.round(((startMs - VOICE_CONTEXT_MS) * RATE) / 1000));
  const to = Math.min(reference.length, Math.round(((endMs + VOICE_CONTEXT_MS) * RATE) / 1000));
  for (let at = from; at + VOICE_FRAME <= to; at += VOICE_HOP) {
    if (at + offset < 0 || at + offset + VOICE_FRAME > candidate.length) continue;
    const centerMs = ((at + VOICE_FRAME / 2) / RATE) * 1000;
    const difference = voiceLevel(candidate, at + offset) - voiceLevel(reference, at);
    if (centerMs >= startMs && centerMs <= endMs) inside.push(difference);
    else if (centerMs < startMs - VOICE_MARGIN_MS || centerMs > endMs + VOICE_MARGIN_MS) around.push(difference);
  }
  if (!inside.length || !around.length) return null;
  return inside.reduce((sum, value) => sum + value, 0) / inside.length - median(around);
};

const windowsOf = (reference, candidate, offset, alignment) => {
  const start = Math.max(0, -offset);
  const end = Math.min(reference.length, candidate.length - offset);
  const windows = [];
  for (let at = start; at < end; at += WINDOW_SAMPLES) {
    const localOffset = alignment ? Math.round((offsetAt(alignment, (at * 1000) / RATE) * RATE) / 1000) : offset;
    const until = Math.min(at + WINDOW_SAMPLES, end, candidate.length - localOffset);
    if (at + localOffset < 0 || until <= at) continue;
    let left = 0;
    let right = 0;
    let cross = 0;
    for (let i = at; i < until; i++) {
      left += reference[i] ** 2;
      right += candidate[i + localOffset] ** 2;
      cross += reference[i] * candidate[i + localOffset];
    }
    let referenceVoice = 0;
    let candidateVoice = 0;
    let referenceTone = 0;
    let candidateTone = 0;
    let frames = 0;
    for (let frame = at; frame < until && frame + VOICE_FRAME <= end; frame += VOICE_HOP) {
      if (frame + localOffset + VOICE_FRAME > candidate.length) break;
      const leftSpectrum = spectralPower(reference, frame);
      const rightSpectrum = spectralPower(candidate, frame + localOffset);
      referenceVoice += leftSpectrum.power;
      candidateVoice += rightSpectrum.power;
      referenceTone += leftSpectrum.tone;
      candidateTone += rightSpectrum.tone;
      frames++;
    }
    windows.push({
      referenceTone: frames ? referenceTone / frames : 0,
      candidateTone: frames ? candidateTone / frames : 0,
      referenceVoiceDb: frames ? toDb(referenceVoice / frames) : null,
      candidateVoiceDb: frames ? toDb(candidateVoice / frames) : null,
      startMs: (at / RATE) * 1000,
      endMs: (until / RATE) * 1000,
      candidateStartMs: ((at + localOffset) / RATE) * 1000,
      referenceEnergy: left / (until - at),
      candidateEnergy: right / (until - at),
      correlation: left > 0 && right > 0 ? Math.abs(cross / Math.sqrt(left * right)) : 0,
      differenceDb: 10 * Math.log10(Math.max(right, 1e-12) / Math.max(left, 1e-12)),
    });
  }
  return { windows, overlap: end - start };
};

/**
 * Окна, где голос кандидата громче обычной разницы пары в соседних 4 с на VOICE_GAP_DB: голос записи там вырезан.
 * Общая громкость таких пропусков часто меняется меньше SUSPECT_DIFFERENCE_DB — бит под вырезанным словом играет.
 */
const voiceGapWindows = (windows) => {
  const audible = windows.filter((window) => window.candidateVoiceDb !== null);
  const quietest = median(audible.map((window) => window.candidateVoiceDb)) - VOICE_AUDIBLE_DB;
  const difference = (window) => window.candidateVoiceDb - window.referenceVoiceDb;
  return new Set(
    audible.filter((window, i) => {
      if (window.candidateVoiceDb <= quietest) return false;
      const around = audible
        .slice(Math.max(0, i - VOICE_CONTEXT_WINDOWS), i + VOICE_CONTEXT_WINDOWS + 1)
        .filter((other) => other !== window)
        .map(difference);
      return difference(window) - median(around) > VOICE_GAP_DB;
    }),
  );
};

/** Соседние подозрительные окна объединяются; отчёт ограничен 100 фрагментами на направление. */
const segmentsOf = (windows) => {
  const segments = [];
  for (const window of windows) {
    const last = segments.at(-1);
    if (last && last.endMs === window.startMs) {
      last.endMs = window.endMs;
      last.maximumDifferenceDb = Math.max(last.maximumDifferenceDb, Math.abs(window.differenceDb));
    } else {
      segments.push({
        startMs: window.startMs,
        endMs: window.endMs,
        candidateStartMs: window.candidateStartMs,
        maximumDifferenceDb: Math.abs(window.differenceDb),
      });
    }
  }
  return segments.slice(0, 100);
};

const evidenceOf = (reference, candidate, aligned) => {
  const { windows, overlap } = windowsOf(reference, candidate, aligned.offset);
  const active = windows.filter((window) => Math.max(window.referenceEnergy, window.candidateEnergy) > MIN_ENERGY);
  const common = active.filter((window) => Math.min(window.referenceEnergy, window.candidateEnergy) > MIN_ENERGY);
  const gainDb = median(common.map((window) => window.differenceDb));
  const voiceGaps = voiceGapWindows(windows);
  const normalized = active.map((window) => ({
    ...window,
    differenceDb: window.differenceDb - gainDb,
    isVoiceGap: voiceGaps.has(window),
  }));
  const lost = normalized.filter((window) => window.differenceDb < -SUSPECT_DIFFERENCE_DB);
  // [Step] Пропуск голоса только добавляет найденное: в обратную сторону он одинаково часто ломал верные и ложные находки
  const recovered = normalized.filter((window) => window.differenceDb > SUSPECT_DIFFERENCE_DB || window.isVoiceGap);
  const changed = normalized.filter((window) => window.correlation < MIN_LOCAL_CORRELATION);
  const evidence = {
    gapDetector: GAP_DETECTOR,
    alignmentOffsetMs: (aligned.offset / RATE) * 1000,
    referenceDurationMs: (reference.length / RATE) * 1000,
    candidateDurationMs: (candidate.length / RATE) * 1000,
    referenceCoverage: overlap / reference.length,
    candidateCoverage: overlap / candidate.length,
    correlation: aligned.score,
    gainDb,
    activeWindows: active.length,
    comparedWindows: windows.length,
    isWaveformMatch:
      active.length >= 20 &&
      active.length / windows.length >= 0.1 &&
      normalized.every(
        (window) =>
          Math.abs(window.differenceDb) <= MAX_LOCAL_DIFFERENCE_DB && window.correlation >= MIN_LOCAL_CORRELATION,
      ),
    lostWindowCount: lost.length,
    recoveredWindowCount: recovered.length,
    lostSegments: segmentsOf(lost),
    // [Step] Короткому пропуску — разница в полосе голоса: она отличает вырезанное слово от лишнего звука другой версии
    recoveredSegments: segmentsOf(recovered).map((segment) =>
      segment.endMs - segment.startMs > PAIR_MAX_GAP_MS
        ? segment
        : { ...segment, voiceDifferenceDb: voiceDifferenceDb(reference, candidate, aligned.offset, segment) },
    ),
    changedSegments: segmentsOf(changed),
  };
  evidence.localAlignment = localAlignment(reference, candidate, aligned, RATE);
  const local =
    evidence.localAlignment.maxCorrectionMs > 2
      ? windowsOf(reference, candidate, aligned.offset, evidence).windows
      : windows;
  const reverse = local.map((window) => ({
    ...window,
    referenceVoiceDb: window.candidateVoiceDb,
    candidateVoiceDb: window.referenceVoiceDb,
  }));
  const reverseGaps = voiceGapWindows(reverse);
  const voiceLosses = new Set(local.filter((_, i) => reverseGaps.has(reverse[i])));
  evidence.diagnostics = diagnoseWindows(local, evidence, voiceLosses, reference, candidate, RATE);
  if (
    evidence.correlation < 0.8 &&
    evidence.localAlignment.anchors.length < Math.ceil(evidence.referenceDurationMs / 4000) * 0.7
  )
    evidence.diagnostics = { ...evidence.diagnostics, segments: [], requiresReview: false };
  return evidence;
};

/**
 * Сравнивает запись с эталоном: совпадение наследует только уже установленное доверие к его конкретному файлу.
 * @param {object} options Параметры пары записей.
 * @param {string} options.referenceFile Путь к эталонному файлу.
 * @param {string} options.candidateFile Путь к проверяемому файлу.
 * @param {boolean} [options.referenceVerified] Подтверждено ли отсутствие цензуры именно в этом эталоне.
 * @param {AbortSignal} [options.signal] Отмена обработки пары.
 * @param {Map<string, Float32Array>} [options.decoded] Уже декодированные эталоны по SHA256: запись каталога одна на всё
 * задание, её не нужно декодировать для каждого кандидата.
 * @example
 * await compareAudio({ referenceFile: 'original.mp3', candidateFile: 'copy.mp3', referenceVerified: true });
 */
const compareAudio = async ({ referenceFile, candidateFile, referenceVerified = false, signal, decoded }) => {
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(candidateFile)).digest('hex');
  const referenceSha256 = crypto.createHash('sha256').update(fs.readFileSync(referenceFile)).digest('hex');
  // [Boundary] Ключ — хеш, только что посчитанный по файлу: изменённый файл не возьмёт чужие отсчёты
  const reference = decoded?.get(referenceSha256) ?? (await decode(referenceFile, signal));
  decoded?.set(referenceSha256, reference);
  const candidate = await decode(candidateFile, signal);
  const evidence = evidenceOf(reference, candidate, align(reference, candidate));
  const isVerified =
    referenceVerified === true &&
    evidence.referenceCoverage >= MIN_COVERAGE &&
    evidence.candidateCoverage >= MIN_COVERAGE &&
    evidence.correlation >= MIN_CORRELATION &&
    evidence.isWaveformMatch &&
    !evidence.diagnostics.requiresReview &&
    evidence.localAlignment.maxCorrectionMs <= 2;
  return {
    status: isVerified ? 'verified' : 'review',
    method: 'reference-audio',
    algorithmVersion: ALGORITHM_VERSION,
    checkedAt: Date.now(),
    sha256,
    referenceSha256,
    referenceVerified: referenceVerified === true,
    evidence,
  };
};

module.exports = { compareAudio };

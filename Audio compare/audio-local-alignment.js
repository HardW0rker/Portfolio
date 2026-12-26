'use strict';

const BLOCK_MS = 4000;
const SEARCH_MS = 150;
const MIN_SCORE = 0.8;

const scoreAt = (left, right, from, to, offset, step = 11) => {
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (let i = from; i < to; i += step) {
    const a = left[i];
    const b = right[i + offset];
    xy += a * b;
    xx += a * a;
    yy += b * b;
  }
  return xx > 1e-8 && yy > 1e-8 ? Math.abs(xy / Math.sqrt(xx * yy)) : 0;
};

const anchorAt = (left, right, center, offset, rate) => {
  const radius = Math.round((SEARCH_MS * rate) / 1000);
  const from = Math.max(center - rate / 2, 0, radius - offset);
  const to = Math.min(center + rate / 2, left.length, right.length - offset - radius);
  if (to - from < rate / 2) return null;
  const initial = scoreAt(left, right, from, to, offset);
  if (initial >= 0.995) return { atMs: (center * 1000) / rate, offsetMs: (offset * 1000) / rate, score: initial };
  let best = { offset, score: initial };
  for (let delta = -radius; delta <= radius; delta += 4) {
    const score = scoreAt(left, right, from, to, offset + delta);
    if (score > best.score) best = { offset: offset + delta, score };
  }
  const coarse = best.offset;
  for (let at = coarse - 3; at <= coarse + 3; at++) {
    if (from + at < 0 || to + at > right.length) continue;
    const score = scoreAt(left, right, from, to, at, 7);
    if (score > best.score) best = { offset: at, score };
  }
  return best.score >= MIN_SCORE
    ? { atMs: (center * 1000) / rate, offsetMs: (best.offset * 1000) / rate, score: best.score }
    : null;
};

/**
 * Локальные привязки в пределах 150 мс от общего сдвига; скачки сохраняются как структурные различия.
 * @example localAlignment(reference, candidate, { offset: 0, score: 0.9 }, 4000).anchors
 */
const localAlignment = (reference, candidate, aligned, rate) => {
  const anchors = [];
  const durationMs = (reference.length * 1000) / rate;
  if (aligned.score < 0.995) {
    for (let atMs = 500; atMs < durationMs; atMs += BLOCK_MS) {
      const anchor = anchorAt(reference, candidate, Math.round((atMs * rate) / 1000), aligned.offset, rate);
      if (anchor) anchors.push(anchor);
    }
  }
  const baseline = (aligned.offset * 1000) / rate;
  const discontinuities = anchors.flatMap((anchor, i) => {
    const previous = anchors[i - 1];
    return previous && Math.abs(anchor.offsetMs - previous.offsetMs) > 40
      ? [{ startMs: previous.atMs, endMs: anchor.atMs, offsetChangeMs: anchor.offsetMs - previous.offsetMs }]
      : [];
  });
  return {
    version: 'local-alignment-v1',
    anchors,
    discontinuities,
    maxCorrectionMs: Math.max(0, ...anchors.map((anchor) => Math.abs(anchor.offsetMs - baseline))),
  };
};

/**
 * Сдвиг ближайшей надёжной привязки; через вставку или удаление не интерполируется.
 * @example offsetAt({ alignmentOffsetMs: 10 }, 3000) // 10
 */
const offsetAt = (evidence, atMs) => {
  const anchors = evidence.localAlignment?.anchors ?? [];
  const nearest = anchors.reduce(
    (best, anchor) => (!best || Math.abs(anchor.atMs - atMs) < Math.abs(best.atMs - atMs) ? anchor : best),
    null,
  );
  return nearest && Math.abs(nearest.atMs - atMs) <= BLOCK_MS ? nearest.offsetMs : evidence.alignmentOffsetMs;
};

module.exports = { localAlignment, offsetAt };

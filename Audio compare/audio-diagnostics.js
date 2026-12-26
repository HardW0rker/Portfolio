'use strict';

const VERSION = 'censor-diagnostics-v1';
const MAX_EVENTS = 100;

const reverseCorrelation = (left, right, event, rate) => {
  const from = Math.round((event.startMs * rate) / 1000);
  const until = Math.round((event.endMs * rate) / 1000);
  const offset = Math.round((event.offsetMs * rate) / 1000);
  if (from < 0 || until > left.length || from + offset < 0 || until + offset > right.length) return 0;
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (let i = from; i < until; i++) {
    const a = left[i];
    const b = right[until - 1 - (i - from) + offset];
    xy += a * b;
    xx += a * a;
    yy += b * b;
  }
  return xx > 1e-8 && yy > 1e-8 ? Math.abs(xy / Math.sqrt(xx * yy)) : 0;
};

const mergeEvents = (events) => {
  const merged = [];
  for (const event of events.sort((a, b) => a.startMs - b.startMs || a.kind.localeCompare(b.kind))) {
    const previous = merged.findLast((item) => item.kind === event.kind && item.direction === event.direction);
    if (previous && previous.endMs === event.startMs && Math.abs(previous.offsetMs - event.offsetMs) <= 2) {
      previous.endMs = event.endMs;
      previous.strength = Math.max(previous.strength, event.strength);
    } else merged.push({ ...event });
  }
  // Сильные события сохраняются независимо от положения в песне.
  return merged.sort((a, b) => b.strength - a.strength || a.startMs - b.startMs).slice(0, MAX_EVENTS);
};

/**
 * Дополнительные признаки требуют прослушивания: края, длинные потери, тональные вставки и смена волны без провала.
 * @example diagnoseWindows(windows, evidence, lostVoiceWindows).version // 'censor-diagnostics-v1'
 */
const diagnoseWindows = (windows, evidence, lostVoiceWindows, reference, candidate, rate) => {
  const events = [];
  const add = (window, kind, direction, strength) =>
    events.push({
      kind,
      direction,
      strength,
      startMs: window.startMs,
      endMs: window.endMs,
      candidateStartMs: window.candidateStartMs,
      offsetMs: window.candidateStartMs - window.startMs,
    });
  for (const window of windows) {
    if (lostVoiceWindows.has(window)) add(window, 'vocal-loss', 'candidate', 8);
    if (window.referenceTone > 0.9 && window.candidateTone < 0.5 && window.correlation < 0.8)
      add(window, 'possible-bleep', 'current', window.referenceTone * 10);
    if (window.candidateTone > 0.9 && window.referenceTone < 0.5 && window.correlation < 0.8)
      add(window, 'possible-bleep', 'candidate', window.candidateTone * 10);
    if (
      window.correlation < 0.5 &&
      Math.abs(window.differenceDb - evidence.gainDb) < 3 &&
      window.referenceEnergy > 1e-6 &&
      window.candidateEnergy > 1e-6
    )
      add(window, 'waveform-change', 'unknown', 1 - window.correlation);
  }
  for (const [direction, segments] of [
    ['current', evidence.recoveredSegments],
    ['candidate', evidence.lostSegments],
  ]) {
    for (const segment of segments) {
      const edge = segment.startMs < 5000 || segment.endMs > evidence.referenceDurationMs - 5000;
      if (edge || segment.endMs - segment.startMs > 2000)
        add(segment, edge ? 'edge-difference' : 'long-difference', direction, segment.maximumDifferenceDb);
    }
  }
  for (const change of evidence.localAlignment.discontinuities)
    events.push({
      ...change,
      kind: 'alignment-change',
      direction: 'unknown',
      strength: Math.abs(change.offsetChangeMs),
      candidateStartMs: change.startMs + evidence.alignmentOffsetMs,
      offsetMs: evidence.alignmentOffsetMs,
    });
  const segments = mergeEvents(events);
  const suspicious = segments.filter(
    (event) => event.kind !== 'waveform-change' || event.endMs - event.startMs <= 4000,
  );
  for (const event of suspicious) {
    if (event.kind !== 'waveform-change') continue;
    const score = reverseCorrelation(reference, candidate, event, rate);
    if (score >= 0.8) {
      event.kind = 'possible-reversal';
      event.reverseCorrelation = score;
    }
  }
  return {
    version: VERSION,
    segments: suspicious,
    requiresReview: suspicious.length > 0 || evidence.localAlignment.discontinuities.length > 0,
  };
};

/**
 * Отрезки диагностики и обычных пропусков для человека; это не список доказанных вырезанных слов.
 * @example reviewSpots({ recoveredSegments: [], diagnostics: { segments: [] } }) // []
 */
const reviewSpots = (evidence) =>
  [
    ...(evidence.diagnostics?.segments ?? []),
    ...evidence.recoveredSegments.map((segment) => ({
      ...segment,
      kind: 'energy',
      direction: 'current',
      strength: segment.voiceDifferenceDb ?? segment.maximumDifferenceDb,
    })),
  ].sort((a, b) => b.strength - a.strength || a.startMs - b.startMs);

module.exports = { diagnoseWindows, reviewSpots, VERSION };

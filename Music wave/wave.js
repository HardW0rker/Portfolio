'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { validateInitData } = require('./initdata');
const { createLimiter } = require('./rate-limit');
const { createLibrary } = require('./wave-library');

// «Моя волна» — каскад в миниатюре: весь каталог → фильтры → формула → топ-30 → случайный выбор с известной
// вероятностью. Ручные веса и пороги — стартовые из плана рекомендаций (README, «Моя волна»)
const QUEUE_MAX = 5;
const TOP_K = 30;
/** τ подбирается под каждый запрос так, чтобы лучший кандидат выпадал с этой вероятностью. */
const TOP_SHARE = 0.3;
/** Доля слотов перемешивания: с ней волну сравнивают с перемешиванием у одного и того же слушателя. */
const SHUFFLE_SHARE = 0.2;
/** Вероятность, что слот берёт кандидатов только из незнакомого слушателю, по «Характеру». */
const DISCOVERY = { balanced: 0.15, favorite: 0.05, unfamiliar: 0.4 };
const CHARACTERS = Object.keys(DISCOVERY);
const MOODS = ['any', 'happy', 'calm', 'sad'];
const WEIGHTS = { artist: 1, tag: 0.3, similar: 0.8, library: 0.5, popular: 0.4, fatigue: 0.6 };
/** Шкала ценностей: лайк > дослушал > скип после 30 с > скип до 30 с > дизлайк. */
const VALUE = { like: 3, unlike: -3, ended: 1, skipLate: 0, skipEarly: -1, dislike: -4, undislike: 4 };
const EARLY_SKIP_MS = 30000;
const DAY_MS = 86400000;
const TASTE_HALF_LIFE_DAYS = 30;
const POPULAR_HALF_LIFE_DAYS = 14;
/** Сколько истории волна держит в памяти: через 180 дней, шесть полураспадов вкуса, событие весит меньше 2%. */
const HISTORY_MS = 180 * DAY_MS;
const FORGET_EVERY_MS = 3600000;
/** Сборок волны от слушателя в минуту: она синхронно перебирает каталог, а клиент просит по одной за раз. */
const WAVE_PER_MINUTE = 60;
/** Сглаживание популярности: пока своих прослушиваний мало, она держится около средней доли лайков. */
const POPULAR_PRIOR = 20;
const COOLDOWN_MS = { liked: 6 * 3600000, ended: 3 * DAY_MS, skipped: 30 * DAY_MS };
const ARTIST_COOLDOWN = 12;
const SIMILAR_CONTEXT = 5;
const ENERGY_JUMP = 0.35;
const MIN_CANDIDATES = 5;
/** «Среднее без страданий»: трек из нижних 20% хоть у одного участника комнате не ставим. */
const MISERY = 0.2;
/** Версии формулы с медиатекой слушателя (server/wave-library.js): v4 — со звуковыми векторами, v3 — без них. */
const MODEL = 'formula-v3';
const MODEL_CLAP = 'formula-v4';

const decay = (ms, halfLifeDays) => 0.5 ** (Math.max(0, ms) / DAY_MS / halfLifeDays);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const isId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 200;
const isIdList = (value, max) => Array.isArray(value) && value.length <= max && value.every(isId);

/** Вклад прослушивания во вкус по его исходу; закрытие и сбой ничего не говорят о вкусе. */
function listenValue(reason, msPlayed) {
  if (reason === 'ended') return VALUE.ended;
  if (reason === 'close' || reason === 'error') return 0;
  return msPlayed < EARLY_SKIP_MS ? VALUE.skipEarly : VALUE.skipLate;
}

// Векторы CLAP из scripts/embed-catalog.js; без них похожесть считается по артистам, альбому и тегам
function readVectors(directory) {
  const index = path.join(directory, 'vectors.json');
  const file = path.join(directory, 'vectors.f32');
  const vectors = new Map();
  if (!fs.existsSync(index) || !fs.existsSync(file)) return vectors;
  const { dim, tracks } = JSON.parse(fs.readFileSync(index, 'utf8'));
  const raw = fs.readFileSync(file);
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  if (all.length !== tracks.length * dim) return vectors;
  tracks.forEach((track, i) => vectors.set(track.id, { ...track, vector: all.subarray(i * dim, (i + 1) * dim) }));
  return vectors;
}

/** Поля событий, которые читает observe: при старте из журнала берутся только они. */
const HISTORY_FIELDS = [
  'type',
  'ts_client',
  'track_id',
  'surface',
  'reason_end',
  'ms_played',
  'request_id',
  'position',
];

/**
 * События, из которых волна собирает вкус и популярность. Остальные в историю не идут: круг повтора (repeat_lap) — это
 * только ачивка, а ошибка клиента и настройки волны вкуса не меняют.
 */
const HISTORY_TYPES = new Set([
  'play_start',
  'play_end',
  'like',
  'unlike',
  'dislike',
  'undislike',
  'hide_artist',
  'onboarding',
]);

/** Временная шкала событий каждого слушателя из журнала; дополняется на лету. */
function createHistory() {
  const byUser = new Map();
  const observe = (event) => {
    if (!Number.isSafeInteger(event.user) || !HISTORY_TYPES.has(event.type)) return;
    // Комната — общий выбор: личный вкус берёт из неё только явные оценки
    if (event.surface === 'room' && (event.type === 'play_start' || event.type === 'play_end')) return;
    const list = byUser.get(event.user) ?? [];
    list.push({
      type: event.type,
      // [Guard] Время клиента из будущего весило бы вечно: затухание и забывание считают от него
      ts: Math.min(event.ts_client, Date.now()),
      track: event.track_id,
      artists: event.artist_ids ?? (event.artist_id ? [event.artist_id] : undefined),
      reason: event.reason_end,
      ms: event.ms_played,
      key: event.request_id === undefined ? undefined : `${event.request_id}:${event.position}`,
    });
    byUser.set(event.user, list);
  };
  // По времени клиента, как и затухание вкуса и популярности
  const forget = (before) => {
    for (const [user, list] of byUser) {
      const kept = list.filter((e) => e.ts >= before);
      if (kept.length) byUser.set(user, kept);
      else byUser.delete(user);
    }
  };
  return { observe, forget, of: (user) => byUser.get(user) ?? [], all: () => byUser.values() };
}

// Популярность общая для всех: (лайки + α·p0) / (прослушивания + α) с полураспадом в 14 дней
function popularity(history, now) {
  const likes = new Map();
  const plays = new Map();
  const add = (map, id, weight) => map.set(id, (map.get(id) ?? 0) + weight);
  for (const events of history.all()) {
    // [Guard] От слушателя трек получает один лайк — по последней оценке: события like клиент шлёт сам, и их повтор
    // поднимал бы трек в волне у всех
    const rated = new Map();
    for (const e of events) {
      if (e.type === 'play_end') add(plays, e.track, decay(now - e.ts, POPULAR_HALF_LIFE_DAYS));
      if (e.type === 'like' || e.type === 'unlike') rated.set(e.track, e);
    }
    for (const e of rated.values())
      if (e.type === 'like') add(likes, e.track, decay(now - e.ts, POPULAR_HALF_LIFE_DAYS));
  }
  const totalPlays = [...plays.values()].reduce((a, b) => a + b, 0);
  const prior = totalPlays
    ? Math.max(
        0,
        [...likes.values()].reduce((a, b) => a + b, 0),
      ) / totalPlays
    : 0;
  const score = (id) =>
    (Math.max(0, likes.get(id) ?? 0) + POPULAR_PRIOR * prior) / ((plays.get(id) ?? 0) + POPULAR_PRIOR);
  return score;
}

/**
 * Вкус слушателя на сейчас: журнал, исходы из запроса, которые до журнала ещё не дошли, и медиатека (library —
 * профиль из server/wave-library.js).
 */
function tasteOf({ events, recent, onboarding, library, catalogById, now }) {
  const artist = new Map();
  const tag = new Map();
  const lastPlay = new Map();
  const shown = new Map();
  const heardTracks = new Set();
  const heardArtists = new Set();
  const played = [];
  const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value);
  const credit = (trackId, value, ts, weight = 1) => {
    const track = catalogById.get(trackId);
    if (!track || !value) return;
    const v = value * weight * decay(now - ts, TASTE_HALF_LIFE_DAYS);
    for (const a of track.artistIds ?? []) add(artist, a, v);
    for (const t of track.tags ?? []) add(tag, t, v);
  };
  const journaled = new Set();
  for (const e of events) {
    if (e.type === 'play_start') {
      add(shown, e.track, now - e.ts < 7 * DAY_MS ? 1 : 0);
      played.push(e.track);
    } else if (e.type === 'play_end') {
      if (e.key) journaled.add(e.key);
      credit(e.track, listenValue(e.reason, e.ms), e.ts);
      if (e.reason !== 'close' && e.reason !== 'error') {
        lastPlay.set(e.track, { ts: e.ts, kind: e.reason === 'ended' ? 'ended' : 'skipped' });
      }
    } else if (e.type in VALUE && e.track) credit(e.track, VALUE[e.type], e.ts);
    else if (e.type === 'onboarding' || e.type === 'hide_artist') {
      for (const a of e.artists ?? [])
        add(
          artist,
          a,
          (e.type === 'onboarding' ? VALUE.like : VALUE.dislike) * decay(now - e.ts, TASTE_HALF_LIFE_DAYS),
        );
    }
    if (e.track) heardTracks.add(e.track);
  }
  // События текущей волны весят вдвое: исход, который уже в журнале, добирает второй вес отсюда
  for (const r of recent) {
    const weight = r.key && journaled.has(r.key) ? 1 : 2;
    const value =
      r.outcome === 'like'
        ? VALUE.like
        : r.outcome === 'dislike'
          ? VALUE.dislike
          : listenValue(r.outcome === 'ended' ? 'ended' : 'skip', r.ms);
    credit(r.track, value, now, weight);
    heardTracks.add(r.track);
    if (r.outcome !== 'like' && r.outcome !== 'dislike') {
      played.push(r.track);
      lastPlay.set(r.track, { ts: now, kind: r.outcome === 'ended' ? 'ended' : 'skipped' });
    }
  }
  const chosen = new Set(onboarding?.artists ?? []);
  for (const e of events) if (e.type === 'onboarding') for (const a of e.artists ?? []) chosen.add(a);
  if (onboarding)
    for (const a of onboarding.artists) add(artist, a, VALUE.like * decay(now - onboarding.at, TASTE_HALF_LIFE_DAYS));
  // Выбранные при первом запуске артисты — уже знакомые, а не открытия
  for (const a of chosen) heardArtists.add(a);
  for (const id of heardTracks) for (const a of catalogById.get(id)?.artistIds ?? []) heardArtists.add(a);
  // До медиатеки heardArtists — те, кого слушатель встречал в приложении: по ним explain узнаёт трек «из медиатеки»
  const metArtists = new Set(heardArtists);
  for (const [a, value] of library.artist) add(artist, a, value);
  for (const id of library.tracks) heardTracks.add(id);
  for (const a of library.artists) heardArtists.add(a);
  return { artist, tag, lastPlay, shown, heardTracks, heardArtists, metArtists, chosen, played };
}

const meanOf = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const affinity = (map, keys) => (keys?.length ? Math.tanh(meanOf(keys.map((k) => map.get(k) ?? 0)) / 3) : 0);

/**
 * Формула одного слушателя: вкус к артистам и тегам, похожесть на контекст и на звук медиатеки, популярность 0…1,
 * минус усталость.
 */
function scorer({ taste, character, similarTo, soundOf, popularOf }) {
  const artistWeight = character === 'favorite' ? 1.5 : WEIGHTS.artist;
  return (t) =>
    artistWeight * affinity(taste.artist, t.artistIds) +
    WEIGHTS.tag * affinity(taste.tag, t.tags) +
    WEIGHTS.similar * similarTo(t) +
    WEIGHTS.library * soundOf(t) +
    WEIGHTS.popular * popularOf(t) -
    WEIGHTS.fatigue * Math.min(1, (taste.shown.get(t.id) ?? 0) / 3);
}

/** Похожесть двух треков 0…1: косинус CLAP, а без векторов — общий артист, альбом или тег. */
function similarity(a, b, vectors) {
  const va = vectors.get(a.id)?.vector;
  const vb = vectors.get(b.id)?.vector;
  if (va && vb) {
    let cos = 0;
    for (let i = 0; i < va.length; i++) cos += va[i] * vb[i];
    // Косинус CLAP между любыми двумя треками каталога ~0,4, у похожих ~0,8
    return clamp01((cos - 0.4) / 0.5);
  }
  if ((a.artistIds ?? []).some((x) => b.artistIds?.includes(x))) return 1;
  if (a.album && a.album === b.album) return 0.6;
  return (a.tags ?? []).some((x) => b.tags?.includes(x)) ? 0.3 : 0;
}

// τ под каждый запрос: шкала score зависит от данных, а доля лучшего кандидата — нет
function softmaxAt(scores) {
  const top = Math.max(...scores);
  const probabilities = (tau) => {
    const exps = scores.map((s) => Math.exp((s - top) / tau));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((e) => e / total);
  };
  let low = 1e-3;
  let high = 1e3;
  for (let i = 0; i < 40; i++) {
    const tau = Math.sqrt(low * high);
    if (Math.max(...probabilities(tau)) > TOP_SHARE) low = tau;
    else high = tau;
  }
  return probabilities(Math.sqrt(low * high));
}

/**
 * Лучшие TOP_K кандидатов по убыванию оценки, [{ track, score }]; при равной оценке первым идёт стоящий раньше в
 * каталоге, как у устойчивой сортировки. Один проход: сортировка всех кандидатов на каждом слоте стоила около 200 мс
 * запроса на 70 тысячах треков.
 * @example
 * topOf([a, b, c], (track) => track.score); // [{ track: b, score: 0.9 }, { track: a, score: 0.4 }, …]
 */
function topOf(candidates, scoreOf) {
  const top = [];
  for (const track of candidates) {
    const score = scoreOf(track);
    if (top.length === TOP_K && score <= top[TOP_K - 1].score) continue;
    let at = top.length;
    while (at > 0 && top[at - 1].score < score) at--;
    top.splice(at, 0, { track, score });
    if (top.length > TOP_K) top.pop();
  }
  return top;
}

/** Вероятности формулы на кандидатах слота: топ-30, а с вероятностью q — топ-30 незнакомых. */
function policy(candidates, scoreOf, isUnfamiliar, q) {
  const all = topOf(candidates, scoreOf);
  const fresh = topOf(candidates.filter(isUnfamiliar), scoreOf);
  const qEffective = fresh.length ? q : 0;
  const allP = softmaxAt(all.map((x) => x.score));
  const pAll = new Map(all.map((c, i) => [c.track.id, allP[i]]));
  const freshP = fresh.length ? softmaxAt(fresh.map((x) => x.score)) : [];
  const pFresh = new Map(fresh.map((c, i) => [c.track.id, freshP[i]]));
  const probability = (id) => qEffective * (pFresh.get(id) ?? 0) + (1 - qEffective) * (pAll.get(id) ?? 0);
  return { all, fresh, qEffective, pAll, pFresh, probability };
}

const draw = (items, weights) => {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
};

function parseRequest(body) {
  const { initData, settings, recent = [], exclude = [], current, seed, count = QUEUE_MAX, onboarding } = body ?? {};
  const isRecent = (r) =>
    r &&
    isId(r.track_id) &&
    ['ended', 'skip', 'like', 'dislike'].includes(r.outcome) &&
    (r.ms_played === undefined || (Number.isFinite(r.ms_played) && r.ms_played >= 0)) &&
    (r.request_id === undefined || isId(r.request_id));
  if (
    !settings ||
    !CHARACTERS.includes(settings.character) ||
    !MOODS.includes(settings.mood) ||
    !Array.isArray(recent) ||
    recent.length > 20 ||
    !recent.every(isRecent) ||
    !isIdList(exclude, 20) ||
    (current !== undefined && !isId(current)) ||
    (seed !== undefined && !isId(seed)) ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > QUEUE_MAX ||
    (onboarding !== undefined && (!isIdList(onboarding.artists, 20) || !Number.isSafeInteger(onboarding.at)))
  ) {
    return null;
  }
  return {
    initData,
    settings,
    recent: recent.map((r) => ({
      track: r.track_id,
      outcome: r.outcome,
      ms: r.ms_played ?? 0,
      key: r.request_id === undefined ? undefined : `${r.request_id}:${r.position}`,
    })),
    exclude: new Set(exclude),
    current,
    seed,
    count,
    onboarding,
  };
}

/**
 * «Моя волна»: POST /api/wave/next отдаёт 1–5 треков с вероятностью выбора и объяснением. missingLikesOf(userId) —
 * исполнители каталога у каждого трека, который слушатель перенёс в «Мне нравится» и которого в каталоге нет.
 */
function createWave({ getCatalog, catalogDir, users, events, botToken, missingLikesOf }) {
  const history = createHistory();
  const libraries = createLibrary({ missingOf: missingLikesOf });
  let forgotAt = Date.now();
  for (const event of events.each(HISTORY_FIELDS, forgotAt - HISTORY_MS)) history.observe(event);
  let vectors = readVectors(catalogDir);
  let indexedCatalog = null;
  let indexedTracks = new Map();
  // [Cond] load каталога возвращает новый массив: следующий запрос заменяет и индекс, без кеша прежних треков.
  const indexOf = (catalog) => {
    if (indexedCatalog !== catalog) {
      indexedCatalog = catalog;
      indexedTracks = new Map(catalog.map((track) => [track.id, track]));
    }
    return indexedTracks;
  };
  let popular = { at: 0, score: () => 0 };
  /** Популярность трека 0…1 относительно самого популярного в каталоге; пересчёт не чаще раза в минуту. */
  const popularityOf = (catalog, now) => {
    if (now - popular.at > 60000) popular = { at: now, score: popularity(history, now) };
    const maxPopular = Math.max(1e-9, ...catalog.map((t) => popular.score(t.id)));
    return (t) => popular.score(t.id) / maxPopular;
  };

  const compose = (user, request) => {
    const now = Date.now();
    const catalog = getCatalog();
    const catalogById = indexOf(catalog);
    const { likedIds, dislikedIds, hiddenArtists } = users.ratings(user);
    const profile = { liked: new Set(likedIds), disliked: new Set(dislikedIds), hidden: new Set(hiddenArtists) };
    const library = libraries.of(user, { likedIds, catalogById, vectors });
    const taste = tasteOf({
      events: history.of(user),
      recent: request.recent,
      onboarding: request.onboarding,
      library,
      catalogById,
      now,
    });
    if (now - forgotAt > FORGET_EVERY_MS) {
      history.forget(now - HISTORY_MS);
      forgotAt = now;
    }
    const popularOf = popularityOf(catalog, now);
    const recentDisliked = new Set(request.recent.filter((r) => r.outcome === 'dislike').map((r) => r.track));
    const character = request.settings.character;

    // Контекст похожести: выбранный трек или последние 5 треков волны; скипнутые до 30 с отталкивают
    const seedTrack = request.seed && catalogById.get(request.seed);
    const context = seedTrack
      ? [{ track: seedTrack, sign: 1 }]
      : request.recent
          .filter((r) => r.outcome === 'ended' || r.outcome === 'skip' || r.outcome === 'like')
          .slice(-SIMILAR_CONTEXT)
          .map((r) => ({
            track: catalogById.get(r.track),
            sign: r.outcome === 'skip' && r.ms < EARLY_SKIP_MS ? -1 : 1,
          }))
          .filter((c) => c.track);
    const isUnfamiliar = (t) =>
      !taste.heardTracks.has(t.id) && !(t.artistIds ?? []).some((a) => taste.heardArtists.has(a));
    const positiveContext = context.filter((c) => c.sign > 0);
    const negativeContext = context.filter((c) => c.sign < 0);
    // «Незнакомое» вдвое мягче к скипу незнакомого трека: открытия чаще пропускают
    const similarTo = (t) => {
      const pos = positiveContext.map((c) => similarity(t, c.track, vectors));
      const neg = negativeContext.map((c) => similarity(t, c.track, vectors));
      const skipWeight = character === 'unfamiliar' && isUnfamiliar(t) ? 0.5 : 1;
      return clamp01(meanOf(pos) - skipWeight * meanOf(neg));
    };
    const score = scorer({ taste, character, similarTo, soundOf: library.soundOf, popularOf });
    const scores = new Map();
    // [Cond] Вкус, контекст и популярность общие для всех слотов запроса; между слотами меняются только фильтры.
    const scoreOf = (track) => {
      if (!scores.has(track.id)) scores.set(track.id, score(track));
      return scores.get(track.id);
    };

    // Фильтры по строгости: пока кандидатов мало, ослабляем с конца — энергию, окно артиста, артиста подряд,
    // настроение, окно трека
    const currentEnergy = vectors.get(request.current ?? '')?.energy;
    const onCooldown = (t) => {
      const last = taste.lastPlay.get(t.id);
      if (!last) return false;
      const window = profile.liked.has(t.id) ? COOLDOWN_MS.liked : COOLDOWN_MS[last.kind];
      return now - last.ts < window;
    };
    const base = catalog.filter(
      (t) =>
        !request.exclude.has(t.id) &&
        t.id !== request.current &&
        !profile.disliked.has(t.id) &&
        !recentDisliked.has(t.id) &&
        !(t.artistIds ?? []).some((a) => profile.hidden.has(a)),
    );
    const stages = (cooledArtists, previousArtists) => [
      (t) => !onCooldown(t),
      (t) => request.settings.mood === 'any' || vectors.get(t.id)?.mood === request.settings.mood,
      (t) => !(t.artistIds ?? []).some((a) => previousArtists.includes(a)),
      (t) => !(t.artistIds ?? []).some((a) => cooledArtists.has(a)),
      (t) =>
        currentEnergy === undefined ||
        Math.abs((vectors.get(t.id)?.energy ?? currentEnergy) - currentEnergy) <= ENERGY_JUMP,
    ];
    const candidatesFor = (cooledArtists, previousArtists, picked) => {
      const pool = base.filter((t) => !picked.has(t.id));
      const filters = stages(cooledArtists, previousArtists);
      for (let strict = filters.length; strict >= 0; strict--) {
        const left = pool.filter((t) => filters.slice(0, strict).every((f) => f(t)));
        if (left.length >= MIN_CANDIDATES || strict === 0) return left;
      }
      return pool;
    };

    const requestId = randomUUID();
    const model = vectors.size ? MODEL_CLAP : MODEL;
    const q = DISCOVERY[character];
    const cooledArtists = new Set(
      [...taste.played.slice(-ARTIST_COOLDOWN), request.current].flatMap(
        (id) => catalogById.get(id ?? '')?.artistIds ?? [],
      ),
    );
    const picked = new Set();
    const tracks = [];
    let previousArtists = catalogById.get(request.current ?? '')?.artistIds ?? [];
    for (let position = 0; position < request.count; position++) {
      const candidates = candidatesFor(cooledArtists, previousArtists, picked);
      if (!candidates.length) break;
      const formula = policy(candidates, scoreOf, isUnfamiliar, q);
      const isShuffle = Math.random() < SHUFFLE_SHARE;
      let pick;
      let isDiscovery = false;
      if (isShuffle) pick = candidates[Math.floor(Math.random() * candidates.length)];
      else {
        isDiscovery = Math.random() < formula.qEffective;
        const pool = isDiscovery ? formula.fresh : formula.all;
        const probabilities = pool.map((c) => (isDiscovery ? formula.pFresh : formula.pAll).get(c.track.id));
        pick = draw(pool, probabilities).track;
      }
      // Точная вероятность показа в смеси политик: по ней IPS/SNIPS оценивают новую формулу на старых показах
      const propensity = SHUFFLE_SHARE / candidates.length + (1 - SHUFFLE_SHARE) * formula.probability(pick.id);
      picked.add(pick.id);
      previousArtists = pick.artistIds ?? [];
      for (const a of previousArtists) cooledArtists.add(a);
      const explained = explain(pick, {
        isDiscovery,
        isUnfamiliar,
        context,
        taste,
        library,
        profile,
        catalog,
        vectors,
      });
      const { _q, ...track } = pick;
      tracks.push({
        ...track,
        wave: {
          request_id: requestId,
          position,
          propensity: Number(propensity.toFixed(6)),
          source: isShuffle ? 'shuffle' : explained.source,
          model_version: isShuffle ? 'shuffle' : model,
          reason: explained.reason,
        },
      });
    }
    return { request_id: requestId, tracks };
  };

  /**
   * Волна комнаты: следующий трек под вкусы всех участников. members — id слушателей, recent — треки, уже сыгранные в
   * комнате, current — тот, что доиграл, weights — вес участника (справедливость по раундам). Возвращает трек и того,
   * кому он понравился меньше всех, или null, если ставить нечего.
   */
  const composeRoom = ({ members, recent, current, weights }) => {
    const now = Date.now();
    const catalog = getCatalog();
    const catalogById = indexOf(catalog);
    const popularOf = popularityOf(catalog, now);
    const context = recent
      .slice(-SIMILAR_CONTEXT)
      .map((id) => catalogById.get(id))
      .filter(Boolean);
    // Контекст у комнаты общий, поэтому похожесть считается один раз на трек, а не на каждого участника
    const similar = new Map();
    const similarTo = (t) => {
      if (!similar.has(t.id)) similar.set(t.id, meanOf(context.map((c) => similarity(t, c, vectors))));
      return similar.get(t.id);
    };
    const listeners = members.map((user) => {
      const { likedIds, dislikedIds, hiddenArtists } = users.ratings(user);
      const library = libraries.of(user, { likedIds, catalogById, vectors });
      // Прослушивания в комнатах createHistory пропускает: вкус каждого — личный
      const taste = tasteOf({ events: history.of(user), recent: [], library, catalogById, now });
      return {
        user,
        disliked: new Set(dislikedIds),
        hidden: new Set(hiddenArtists),
        score: scorer({ taste, character: 'balanced', similarTo, soundOf: library.soundOf, popularOf }),
      };
    });
    // Дизлайк и скрытый артист любого участника — вето
    const vetoed = (t) =>
      listeners.some((l) => l.disliked.has(t.id) || (t.artistIds ?? []).some((a) => l.hidden.has(a)));
    const played = new Set(recent);
    const cooled = new Set(
      [...recent.slice(-ARTIST_COOLDOWN), current].flatMap((id) => catalogById.get(id ?? '')?.artistIds ?? []),
    );
    const open = catalog.filter((t) => t.id !== current && !played.has(t.id) && !vetoed(t));
    const rested = open.filter((t) => !(t.artistIds ?? []).some((a) => cooled.has(a)));
    const candidates = rested.length >= MIN_CANDIDATES ? rested : open;
    if (!candidates.length) return null;
    // Перцентиль вместо score: иначе слушатель с длинной историей перетянет комнату
    const percentiles = listeners.map((l) => {
      const order = candidates.map((t) => ({ id: t.id, score: l.score(t) })).sort((a, b) => a.score - b.score);
      return new Map(order.map((x, i) => [x.id, order.length > 1 ? i / (order.length - 1) : 1]));
    });
    const weightOf = listeners.map((l) => weights.get(l.user) ?? 1);
    const totalWeight = weightOf.reduce((a, b) => a + b, 0);
    const group = candidates.map((track) => {
      const ps = percentiles.map((p) => p.get(track.id));
      return {
        track,
        score: ps.reduce((sum, p, i) => sum + weightOf[i] * p, 0) / totalWeight,
        misery: Math.min(...ps),
      };
    });
    const content = group.filter((g) => g.misery >= MISERY);
    const top = (content.length ? content : group).sort((a, b) => b.score - a.score).slice(0, TOP_K);
    const pick = draw(top, softmaxAt(top.map((g) => g.score)));
    const ps = percentiles.map((p) => p.get(pick.track.id));
    return { trackId: pick.track.id, unhappiest: listeners[ps.indexOf(Math.min(...ps))].user };
  };

  const router = express.Router();
  const allowWave = createLimiter(WAVE_PER_MINUTE, 60000);
  router.post('/next', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!botToken) return res.status(503).json({ error: 'Авторизация не настроена' });
    const request = parseRequest(req.body);
    if (!request) return res.sendStatus(400);
    const auth = validateInitData(request.initData, botToken);
    const user = auth.data?.user;
    if (!auth.ok || !Number.isSafeInteger(user?.id) || user.id <= 0) {
      return res.status(401).json({ error: 'Откройте приложение заново из Telegram' });
    }
    if (!allowWave(user.id)) return res.status(429).json({ error: 'Слишком много запросов, подождите' });
    try {
      res.json(compose(user.id, request));
    } catch (error) {
      next(error);
    }
  });
  router.use((error, _req, res, _next) => {
    console.error('Волна не собралась:', error.code || error.name, error.message);
    res.status(500).json({ error: 'Волна временно недоступна' });
  });

  return {
    router,
    pickForRoom: composeRoom,
    observe: history.observe,
    reloadVectors: () => {
      vectors = readVectors(catalogDir);
      libraries.clear();
    },
  };
}

/** Метка происхождения и объяснение для слушателя. */
function explain(track, { isDiscovery, isUnfamiliar, context, taste, library, profile, catalog, vectors }) {
  const name = track.artists?.[0] ?? track.artist ?? '';
  if (isDiscovery) return { source: 'discovery', reason: 'Новое для вас' };
  const closest = context
    .filter((c) => c.sign > 0)
    .map((c) => ({ track: c.track, value: similarity(track, c.track, vectors) }))
    .sort((a, b) => b.value - a.value)[0];
  if (closest && closest.value >= 0.5) return { source: 'similar', reason: `Похоже на «${closest.track.title}»` };
  if (isUnfamiliar(track)) return { source: 'discovery', reason: 'Новое для вас' };
  const liked = catalog.find(
    (t) =>
      t.id !== track.id && profile.liked.has(t.id) && (t.artistIds ?? []).some((a) => track.artistIds?.includes(a)),
  );
  const artistIds = track.artistIds ?? [];
  // «Из медиатеки» — исполнитель есть в «Мне нравится», а в приложении слушатель его ещё не встречал
  const libraryArtist = artistIds.some((a) => taste.metArtists.has(a))
    ? -1
    : artistIds.findIndex((a) => library.artists.has(a));
  if (libraryArtist >= 0) {
    const reason = liked
      ? `Потому что вам нравится «${liked.title}»`
      : `${track.artists?.[libraryArtist] ?? name} есть в вашей медиатеке`;
    return { source: 'library', reason };
  }
  if (liked) return { source: 'familiar', reason: `Потому что вам нравится «${liked.title}»` };
  const chosen = (track.artistIds ?? []).findIndex((a) => taste.chosen.has(a));
  if (chosen >= 0) return { source: 'familiar', reason: `Вы выбрали ${track.artists?.[chosen] ?? name}` };
  const isFan = (track.artistIds ?? []).some((a) => (taste.artist.get(a) ?? 0) > 0);
  return { source: 'familiar', reason: isFan && name ? `Вы слушали ${name}` : 'Из того, что вы слушали' };
}

module.exports = { createWave };

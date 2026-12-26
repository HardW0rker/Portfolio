/** Кадров в секунду ролика — столько же рисует живая сцена: 30 на телефоне выглядело рывками. */
const FILM_FPS = 60;

/**
 * Во сколько раз кадр ролика крупнее холста сцены (360 точек в ширину): в 1× сжатие мылит пиксельный узор сцены, в 2× он
 * совпадает с оригиналом (замер 6.11.2026).
 */
const FILM_SCALE = 2;

/** Битрейт H.264, бит/с. */
const FILM_BITRATE = 2_500_000;

/** Профили H.264 по порядку: High, Main, Baseline; уровень 4.2 держит до 1920 строк при 60 к/с. */
const FILM_CODECS = ['avc1.64002A', 'avc1.4D002A', 'avc1.42002A'];

/** Поднимите, если меняется запись или ключ ролика: прежние ролики перестанут подходить. */
const FILM_FORMAT = 1;

/**
 * Файлы, от которых зависит кадр рабочего стола: сцена с мордой кота, общий код зверей и манифесты вещей и окрасов (в них
 * имена файлов с хешами, а в манифесте окрасов — размер модели зверей). Сменился любой — прежние ролики не подходят.
 */
const FILM_SOURCES = [
  '/main-screen/',
  '/main-screen/scene.js',
  '/main-screen/pets-model.js',
  '/kotnyam/shared/nyam-pets.js',
  '/kotnyam/shared/nyam-pet-detail.js',
  '/kotnyam/shared/nyam-model-resources.js',
  '/clothes/stage/lib/manifest.json',
  '/kotnyam/coats/manifest.json',
];

/** Ролик пишется через столько после того, как облик и главная перестали меняться: человек мог ещё переодевать питомца. */
const FILM_DELAY_MS = 5000;

export { FILM_BITRATE, FILM_CODECS, FILM_DELAY_MS, FILM_FORMAT, FILM_FPS, FILM_SCALE, FILM_SOURCES };

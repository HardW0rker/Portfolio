import { recordFilm } from '../lib/record-film';
import { filmKey, markClockPet, petFilmKey, readFilm, saveFilm } from './film-cache';
import { reportFilmFailure } from './report-film';
import type { DeskGeometry } from './types';

/** Недостающие ролики облика. */
type FilmJob = {
  /** Версия кадра рабочего стола. */
  version: string;
  /** Облик питомца (petKey). */
  pet: string;
  /** Холст и раскладка живой сцены. */
  geometry: DeskGeometry;
  /** Каких шторок нет, нужная сейчас — первой. */
  sheets: readonly number[];
};

// Запись — тяжёлая работа телефона и второй WebGL-контекст: записи идут по одной, следующая ждёт предыдущую
let queue: Promise<unknown> = Promise.resolve();
// Ролики, запись которых в этом запуске не вышла: повтор до перезапуска не поможет
const failed = new Set<string>();

const recordJob = async ({ version, pet, geometry, sheets }: FilmJob): Promise<boolean> => {
  const base = petFilmKey(version, pet);
  let isChanged = false;
  for (const sheet of sheets) {
    const key = filmKey(base, geometry, sheet);
    // [Guard] Та же работа могла встать в очередь дважды: записанное раньше не пишем снова
    if (failed.has(key) || (await readFilm(key))) continue;
    try {
      const result = await recordFilm(pet, sheet, geometry);
      if (result.kind === 'clock') {
        await markClockPet(base);
        return true;
      }
      await saveFilm(key, result.film, version);
      isChanged = true;
    } catch (error) {
      // [Guard] Нет H.264, WebGL или места на устройстве — облик до перезапуска остаётся на живой сцене, а причина
      // уходит в журнал сервера: прототип проверяют на телефонах
      failed.add(key);
      reportFilmFailure(error);
    }
  }
  return isChanged;
};

/**
 * Пишет недостающие ролики облика по одному, после уже начатых записей, и кладёт их на устройство; true — записан хоть
 * один или облик помечен как идущий по часам.
 * @example
 * if (await recordFilms({ version, pet, geometry, sheets: [0, 1] })) reloadFilms();
 */
const recordFilms = (job: FilmJob): Promise<boolean> => {
  const run = queue.then(() => recordJob(job));
  queue = run.catch(() => undefined);
  return run;
};

export { recordFilms };

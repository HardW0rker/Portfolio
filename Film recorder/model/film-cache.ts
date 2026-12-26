import type { DeskGeometry } from './types';

// Ролики рабочего стола живут на устройстве в Cache Storage, как одетые питомцы (nyam-dressed в nyam-pets.js): сервер их
// не видит. Адреса /films/… только ключи кеша, по сети их не просят

const FILM_CACHE = 'nyam-films';
const FILM_PATH = '/films/';
/** Роликов на устройстве: обе шторки нынешнего облика и пара прежних, к которым возвращаются в гардеробе. */
const FILM_KEEP = 4;

const round = (share: number): string => share.toFixed(3);

const filmUrl = (key: string, kind: 'mp4' | 'clock'): string => `${FILM_PATH}${encodeURIComponent(key)}.${kind}`;

/**
 * Ключ облика: версия кадра и облик питомца. Идёт ли питомец по часам, зависит только от них.
 * @example
 * petFilmKey('1.3fa09c1e22b7', 'cat~capWash'); // '1.3fa09c1e22b7|cat~capWash'
 */
const petFilmKey = (version: string, pet: string): string => `${version}|${pet}`;

/**
 * Ключ ролика: облик, холст сцены, раскладка интерфейса и шторка — с другим из них кадр не совпал бы с живой сценой.
 * @example
 * filmKey(petFilmKey(version, pet), { width: 360, height: 778, lay }, 0); // '1.3f…|cat|360x778|0.700,0.950|0.300,0.380|0'
 */
const filmKey = (base: string, { width, height, lay }: DeskGeometry, sheet: number): string =>
  [base, `${width}x${height}`, lay.barBottom.map(round).join(','), lay.petTop.map(round).join(','), sheet].join('|');

const openFilms = (): Promise<Cache> => caches.open(FILM_CACHE);

/**
 * Ролик с устройства; null — его нет или кеша нет вовсе.
 * @example
 * const film = await readFilm(key);
 */
const readFilm = async (key: string): Promise<Blob | null> => {
  if (!('caches' in window)) return null;
  const response = await (await openFilms()).match(filmUrl(key, 'mp4'));
  return response ? response.blob() : null;
};

/**
 * Кладёт ролик на устройство и убирает ролики прежних версий и сверх FILM_KEEP, старые первыми.
 * @example
 * await saveFilm(key, film, version);
 */
const saveFilm = async (key: string, film: Blob, version: string): Promise<void> => {
  const cache = await openFilms();
  await cache.put(filmUrl(key, 'mp4'), new Response(film, { headers: { 'Content-Type': 'video/mp4' } }));
  const current = FILM_PATH + encodeURIComponent(`${version}|`);
  const requests = await cache.keys();
  const isCurrent = (request: Request): boolean => new URL(request.url).pathname.startsWith(current);
  const films = requests.filter((request) => isCurrent(request) && request.url.endsWith('.mp4'));
  const stale = [...requests.filter((request) => !isCurrent(request)), ...films.slice(0, -FILM_KEEP)];
  await Promise.all(stale.map((request) => cache.delete(request)));
};

/**
 * Помечает облик, который идёт по настоящим часам: его не пишут, на главной у него живая сцена.
 * @example
 * await markClockPet(petFilmKey(version, pet));
 */
const markClockPet = async (base: string): Promise<void> => {
  await (await openFilms()).put(filmUrl(base, 'clock'), new Response(''));
};

/**
 * Облик уже помечен как идущий по часам.
 * @example
 * if (await isClockPet(petFilmKey(version, pet))) return;
 */
const isClockPet = async (base: string): Promise<boolean> =>
  'caches' in window && Boolean(await (await openFilms()).match(filmUrl(base, 'clock')));

export { filmKey, isClockPet, markClockPet, petFilmKey, readFilm, saveFilm };

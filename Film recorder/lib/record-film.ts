import { DRESSING_ATTR, homeSceneUrl, sendSceneMessage } from '@entities/scene';
import { FILM_BITRATE, FILM_CODECS, FILM_FPS, FILM_SCALE } from '../model/config';
import type { DeskGeometry, DeskScene, FilmResult, FilmStream } from '../model/types';
import { muxMp4 } from './mux-mp4';

// Запись ролика рабочего стола на одноразовой странице сцены: та же сцена, что на главной, невидимая, но во весь экран —
// форму холста сцена берёт от окна. Её часы (performance.now) подменены: кадр i рисуется ровно в момент i / FILM_FPS, как
// бы медленно ни шла запись, а свой цикл кадров у неё погашен — кадры рисует запись. Пишет вторую петлю фильма, первая —
// разгон: шейдеры, детализация и кости питомца встают до первого кадра ролика

/** Класс одноразового окна записи (стили — desk-film.scss). */
const RECORDER_CLASS = 'desk-film-recorder';
/** Столько ждём, пока одноразовая сцена загрузится, соберёт и оденет питомца. */
const DRESS_TIMEOUT_MS = 60000;
const POLL_MS = 100;
/** Кадров разгона в конце первой петли. */
const WARMUP_FRAMES = 30;
/** Столько мс подряд пишем кадры, потом отдаём кадр экрана живому интерфейсу: окно сцены делит с ним поток. */
const SLICE_MS = 8;
/** Кадров в очереди кодера, после которых ждём его. */
const MAX_ENCODE_QUEUE = 4;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

const openScene = (src: string): Promise<{ frame: HTMLIFrameElement; scene: DeskScene }> =>
  new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    const timer = setTimeout(() => {
      frame.remove();
      reject(new Error('Страница записи не загрузилась'));
    }, DRESS_TIMEOUT_MS);
    frame.className = RECORDER_CLASS;
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.addEventListener(
      'load',
      () => {
        clearTimeout(timer);
        // as: страница того же адреса, её глобалы — DeskScene
        const scene = frame.contentWindow as DeskScene | null;
        if (!scene) {
          frame.remove();
          return reject(new Error('Окно записи пустое'));
        }
        scene.requestAnimationFrame = () => 0;
        resolve({ frame, scene });
      },
      { once: true },
    );
    frame.src = src;
    document.body.appendChild(frame);
  });

// [Boundary] Сцена прячет #status, когда звери собраны, а ошибку пишет туда же с точкой, ход работы — с многоточием
const waitDressed = async (scene: DeskScene): Promise<void> => {
  const deadline = performance.now() + DRESS_TIMEOUT_MS;
  const root = scene.document.documentElement;
  const status = scene.document.getElementById('status');
  while (!(scene.__desk?.ready() && status?.hidden && !root.hasAttribute(DRESSING_ATTR))) {
    const text = status && !status.hidden ? (status.textContent?.trim() ?? '') : '';
    if (text && !text.endsWith('…')) throw new Error(`Сцена записи: ${text}`);
    if (performance.now() > deadline) throw new Error('Сцена записи не одела питомца вовремя');
    await sleep(POLL_MS);
  }
};

const pickConfig = async (width: number, height: number): Promise<VideoEncoderConfig | null> => {
  if (!('VideoEncoder' in window)) return null;
  for (const codec of FILM_CODECS) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: FILM_BITRATE,
      framerate: FILM_FPS,
      avc: { format: 'avc' },
    };
    if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
  }
  return null;
};

const bytesOf = (source: AllowSharedBufferSource): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(source.byteLength);
  bytes.set(
    ArrayBuffer.isView(source)
      ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
      : new Uint8Array(source),
  );
  return bytes;
};

// Кадры кодера копятся до сборки MP4; первый несёт описание потока avcC
const startEncoder = (config: VideoEncoderConfig): { encoder: VideoEncoder; stream: FilmStream } => {
  const stream: FilmStream = { samples: [], avcC: null, failure: null };
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      stream.samples.push({ timestamp: chunk.timestamp, isKey: chunk.type === 'key', data });
      if (!stream.avcC && meta?.decoderConfig?.description) stream.avcC = bytesOf(meta.decoderConfig.description);
    },
    error: (error) => {
      stream.failure = error;
    },
  });
  encoder.configure(config);
  return { encoder, stream };
};

// Кадры по такту: часы окна сцены стоят на моменте кадра, кадр рисуется сразу, увеличивается без сглаживания и уходит
// в кодер; между порциями кадров живой интерфейс получает кадр экрана
const encodeFrames = async (
  scene: DeskScene,
  encoder: VideoEncoder,
  stream: FilmStream,
  canvas: HTMLCanvasElement,
): Promise<void> => {
  const desk = scene.__desk;
  const drawFrame = scene.__dbg?.drawFrame;
  const paint = canvas.getContext('2d');
  if (!desk || !drawFrame || !paint) throw new Error('Сцена записи без кадров');
  paint.imageSmoothingEnabled = false;
  const frameMs = 1000 / FILM_FPS;
  const frames = Math.round(desk.loop * FILM_FPS);
  const loopStart = (desk.t0 + desk.loop) * 1000;
  let now = 0;
  Object.defineProperty(scene.performance, 'now', { configurable: true, value: () => now });
  let sliceStart = performance.now();
  for (let i = -WARMUP_FRAMES; i < frames && !stream.failure; i++) {
    now = loopStart + i * frameMs;
    drawFrame();
    if (i < 0) continue;
    paint.drawImage(desk.canvas, 0, 0, canvas.width, canvas.height);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round(i * 1000 * frameMs),
      duration: Math.round(1000 * frameMs),
    });
    try {
      encoder.encode(frame, { keyFrame: i % FILM_FPS === 0 });
    } finally {
      frame.close();
    }
    while (encoder.encodeQueueSize > MAX_ENCODE_QUEUE) await sleep(1);
    if (performance.now() - sliceStart < SLICE_MS) continue;
    await nextFrame();
    sliceStart = performance.now();
  }
};

const encodeFilm = async (scene: DeskScene, config: VideoEncoderConfig): Promise<Blob> => {
  const canvas = document.createElement('canvas');
  canvas.width = config.width;
  canvas.height = config.height;
  const { encoder, stream } = startEncoder(config);
  try {
    await encodeFrames(scene, encoder, stream, canvas);
    if (!stream.failure) await encoder.flush();
  } finally {
    // [Guard] Кодер, сообщивший об ошибке, уже закрыт сам: второй close бросил бы и спрятал её причину
    if (encoder.state !== 'closed') encoder.close();
  }
  if (stream.failure) throw stream.failure;
  if (!stream.avcC) throw new Error('Кодер не описал поток');
  const track = { width: config.width, height: config.height, avcC: stream.avcC, frameUs: 1e6 / FILM_FPS };
  return muxMp4(track, stream.samples);
};

// [Guard] WebGL-контекстов у WebView немного: контекст одноразовой сцены отдаём сразу, а не когда соберут мусор
const releaseContext = (scene: DeskScene): void => {
  const canvas = scene.__desk?.canvas;
  const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
};

/**
 * Пишет ролик петли рабочего стола: питомец pet, шторка sheet, холст и раскладка интерфейса — как у живой сцены главной.
 * Питомец, который идёт по настоящим часам, не пишется: { kind: 'clock' }.
 * @example
 * const result = await recordFilm('cat~capWash', 0, { width: 360, height: 778, lay });
 */
const recordFilm = async (pet: string, sheet: number, geometry: DeskGeometry): Promise<FilmResult> => {
  const config = await pickConfig(geometry.width * FILM_SCALE, geometry.height * FILM_SCALE);
  if (!config) throw new Error('Устройство не пишет H.264');
  const { frame, scene } = await openScene(homeSceneUrl(pet, sheet));
  try {
    await waitDressed(scene);
    const model = scene.__dbg?.seated.pet?.model;
    const { movesOnClock, dressFailed } = scene.NyamPets ?? {};
    if (!model || !movesOnClock || !dressFailed || !scene.__desk) throw new Error('Сцена записи не та');
    // [Guard] Не оделся (сеть, библиотека) — снимать нечего: ролик зверя без надетого жил бы до новой версии файлов
    if (dressFailed(model)) throw new Error('Питомец сцены записи не оделся');
    if (movesOnClock(model)) return { kind: 'clock' };
    const { width, height } = scene.__desk.canvas;
    if (width !== geometry.width || height !== geometry.height) throw new Error('Холст сцены записи другого размера');
    sendSceneMessage(scene, { filmLay: geometry.lay, filmSheet: sheet });
    const worn = model.userData.worn;
    const film = await encodeFilm(scene, config);
    // [Guard] Сохранённого питомца прежней библиотеки сцена подменяет живым в простое — и посреди записи тоже
    if (model.userData.worn !== worn) throw new Error('Питомец переоделся во время записи');
    return { kind: 'film', film };
  } finally {
    releaseContext(scene);
    frame.remove();
  }
};

export { recordFilm };

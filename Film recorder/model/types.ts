/** Кадр из VideoEncoder для MP4. */
type Mp4Sample = {
  /** Время показа, мкс. */
  timestamp: number;
  /** С этого кадра можно начать показ. */
  isKey: boolean;
  /** Байты кадра в разметке avc: каждый NAL с длиной впереди. */
  data: Uint8Array<ArrayBuffer>;
};

/** Дорожка H.264 ролика. */
type Mp4Track = {
  /** Ширина кадра, px. */
  width: number;
  /** Высота кадра, px. */
  height: number;
  /** Описание потока avcC — decoderConfig.description первого кадра кодера. */
  avcC: Uint8Array<ArrayBuffer>;
  /** Длительность одного кадра, мкс. */
  frameUs: number;
};

/** Что кодер выдал за запись. */
type FilmStream = {
  /** Кадры в порядке выдачи. */
  samples: Mp4Sample[];
  /** Описание потока из первого кадра; null — его ещё не было. */
  avcC: Uint8Array<ArrayBuffer> | null;
  /** Ошибка кодера; null — не было. */
  failure: DOMException | null;
};

/** Где интерфейс приложения в долях экрана: [шторка открыта, опущена] — то, что сцена получает в { filmLay }. */
type DeskLay = {
  /** Низ панели задач. */
  barBottom: [number, number];
  /** Верх питомца. */
  petTop: [number, number];
};

/** Сцена рабочего стола: на её кадр и время ролик равняется, пока её видно. */
type DeskGeometry = {
  /** Ширина холста сцены, px. */
  width: number;
  /** Высота холста сцены, px. */
  height: number;
  /** Раскладка интерфейса, по которой сцена ставит панель задач и питомца. */
  lay: DeskLay;
};

/** Окно сцены рабочего стола; глобалы объявляет её скрипт public/main-screen/scene.js и public/kotnyam/shared/nyam-pets.js. */
type DeskScene = Window & {
  __desk?: {
    /** Начало фильма сцены, с по её performance.now. */
    t0: number;
    /** Длина петли фильма, с. */
    loop: number;
    /** Звери собраны и сидят на местах. */
    ready: () => boolean;
    canvas: HTMLCanvasElement;
  };
  __dbg?: {
    /** Рисует кадр сейчас — по performance.now окна сцены и текущей шторке. */
    drawFrame: () => void;
    seated: { pet?: { model: { userData: { worn?: object } } } };
    LAY: DeskLay;
  };
  NyamPets?: {
    /** Идёт ли одетый питомец модели по настоящим часам, а не по такту фильма. */
    movesOnClock?: (model: object) => boolean;
    /** Одеть питомца модели не вышло: на его месте зверь без надетого. */
    dressFailed?: (model: object) => boolean;
  };
};

/** Ролики облика на устройстве. */
type FilmClips = {
  /** Версия кадра рабочего стола, с которой их искали. */
  version: string;
  /** Облик питомца (petKey). */
  pet: string;
  /** Холст и раскладка живой сцены, под которые их искали. */
  geometry: DeskGeometry;
  /** Облик идёт по настоящим часам: роликов у него не будет. */
  isClock: boolean;
  /** Адреса blob: по шторке — [открыта, опущена]; null — ролика нет. */
  urls: readonly (string | null)[];
};

/** Показ ролика поверх живой сцены. */
type FilmShow = {
  video: HTMLVideoElement;
  /** Живая сцена, в фазу которой ролик встаёт. */
  scene: DeskScene;
  /** Адрес ролика. */
  url: string;
  /** Опережение перемотки, с. */
  lead: number;
  /** Ролик показан; late — на сколько секунд он отстал от живой сцены за перемотку. */
  onShown: (late: number) => void;
  /** WebView сам остановил показанный ролик или не смог его декодировать. */
  onStopped: () => void;
  /** WebView не играет ролик. */
  onBlocked: (error: unknown) => void;
};

/** Что дала запись: ролик или отказ — питомец идёт по настоящим часам и на стыке петли дёрнулся бы. */
type FilmResult = { kind: 'film'; film: Blob } | { kind: 'clock' };

export type { DeskGeometry, DeskLay, DeskScene, FilmClips, FilmResult, FilmShow, FilmStream, Mp4Sample, Mp4Track };

// Один WebSocket на приложение (/ws): открывается первой отправкой, после обрыва переподключается, пока он нужен.
// Ping/pong оценивает смещение часов сервера — по нему участники комнаты играют трек с одной позиции

type SocketHandlers = {
  /** Сообщение сервера — разобранный JSON, форму проверяет подписчик. */
  onMessage: (message: unknown) => void;
  /** Соединение открылось заново после обрыва: сервер забыл, кто это, — войти снова. */
  onReopen?: () => void;
  /** Соединение потеряно: ожидающие команды могут потребовать восстановления. */
  onDisconnect?: () => void;
};

const RETRY_MS = [1000, 2000, 5000, 10000];
const PING_EVERY_MS = 30000;
const OFFSETS_KEPT = 5;

const handlers = new Set<SocketHandlers>();
let socket: WebSocket | null = null;
let isWanted = false;
let attempt = 0;
let outbox: string[] = [];
let offsets: number[] = [];
let pingTimer: number | undefined;
let retryTimer: number | undefined;

const isPong = (message: unknown): message is { type: 'pong'; t0: number; server_ts: number } =>
  typeof message === 'object' &&
  message !== null &&
  'type' in message &&
  message.type === 'pong' &&
  't0' in message &&
  typeof message.t0 === 'number' &&
  'server_ts' in message &&
  typeof message.server_ts === 'number';

const ping = (): void => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping', t0: Date.now() }));
};

const connect = (): void => {
  if (!isWanted || socket) return;
  window.clearTimeout(retryTimer);
  retryTimer = undefined;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket = ws;
  ws.addEventListener('open', () => {
    if (socket !== ws || !isWanted) return;
    const isReopen = attempt > 0;
    attempt = 0;
    // Три замера подряд: первый ответ после рукопожатия бывает медленным, медиана его отбросит
    for (const delay of [0, 300, 600]) window.setTimeout(ping, delay);
    pingTimer = window.setInterval(ping, PING_EVERY_MS);
    // [Boundary] Сначала повторный вход: команды из outbox без него сервер отклонит
    if (isReopen) for (const handler of handlers) handler.onReopen?.();
    for (const text of outbox) ws.send(text);
    outbox = [];
  });
  ws.addEventListener('message', (event) => {
    if (socket !== ws || !isWanted) return;
    let message: unknown;
    try {
      message = JSON.parse(String(event.data));
    } catch {
      // [Guard] Сервер шлёт только JSON; битый кадр пропускаем, а не роняем подписчиков
      return;
    }
    if (isPong(message)) {
      offsets = [...offsets, message.server_ts - (message.t0 + Date.now()) / 2].slice(-OFFSETS_KEPT);
      return;
    }
    for (const handler of handlers) handler.onMessage(message);
  });
  ws.addEventListener('close', () => {
    if (socket !== ws) return;
    window.clearInterval(pingTimer);
    socket = null;
    if (!isWanted) return;
    for (const handler of handlers) handler.onDisconnect?.();
    // [Guard] Обрыв сети или перезапуск сервера при выкладке: переподключаемся с растущей паузой
    retryTimer = window.setTimeout(connect, RETRY_MS[Math.min(attempt++, RETRY_MS.length - 1)]);
  });
};

/**
 * Отправляет сообщение по /ws; без соединения открывает его и отправит, как только оно откроется.
 * @example
 * socketSend({ type: 'room_skip' });
 */
const socketSend = (message: object): void => {
  isWanted = true;
  const text = JSON.stringify(message);
  if (socket?.readyState === WebSocket.OPEN) socket.send(text);
  else outbox = [...outbox, text];
  if (!socket) connect();
};

/**
 * Закрывает соединение и больше не переподключается; неотправленное пропадает.
 * @example
 * closeSocket();
 */
const closeSocket = (): void => {
  isWanted = false;
  window.clearTimeout(retryTimer);
  retryTimer = undefined;
  window.clearInterval(pingTimer);
  outbox = [];
  socket?.close();
  socket = null;
};

/**
 * Удаляет ещё не отправленные команды, которые вызывающий уже отменил.
 * @example
 * discardSocketMessages((message) => message.type === 'room_leave');
 */
const discardSocketMessages = (matches: (message: Record<string, unknown>) => boolean): void => {
  outbox = outbox.filter((text) => !matches(JSON.parse(text)));
};

/**
 * Подписка на сообщения сервера; возвращает отписку.
 * @example
 * const off = subscribeSocket({ onMessage: (message) => console.info(message) });
 */
const subscribeSocket = (subscriber: SocketHandlers): (() => void) => {
  handlers.add(subscriber);
  return () => handlers.delete(subscriber);
};

/**
 * Время сервера по часам устройства, мс: медиана последних замеров ping; до первого замера — часы устройства.
 * @example
 * const elapsed = (serverNow() - state.server_ts) / 1000;
 */
const serverNow = (): number => {
  const sorted = [...offsets].sort((a, b) => a - b);
  return Date.now() + (sorted[Math.floor(sorted.length / 2)] ?? 0);
};

export { closeSocket, discardSocketMessages, serverNow, socketSend, subscribeSocket };

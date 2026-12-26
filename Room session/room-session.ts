import { discardSocketMessages, socketSend, subscribeSocket } from '@shared/api';
import { initData } from '@shared/lib';
import { showToast } from '@shared/ui';
import type { RoomCommand } from '../model/types';
import type { PendingRoomCommand, RoomSession } from './room-session.types';

const REPLY_TIMEOUT_MS = 15000;
const states = new Set<(message: unknown) => void>();
const errors = new Set<(message: unknown) => void>();
const ended = new Set<() => void>();
const pending = new Map<string, PendingRoomCommand>();
let lastState: unknown = null;
let lastStateSessionId: string | null = null;
let stateRevision = 0;
let session: RoomSession | null = null;
let confirmedSession: RoomSession | null = null;
let hasRoomProtocol = false;
let needsCreateRetry = false;

const clearState = (): void => {
  lastState = null;
  lastStateSessionId = null;
  stateRevision += 1;
};

const settle = (id: string, isAccepted: boolean): void => {
  const request = pending.get(id);
  if (!request) return;
  clearTimeout(request.timer);
  pending.delete(id);
  request.resolve(isAccepted);
};

const cancelCommands = (sessionId: string): void => {
  discardSocketMessages((message) => message.sessionId === sessionId);
  for (const [id, request] of pending) if (request.sessionId === sessionId) settle(id, false);
};

const endSession = (): void => {
  if (session) cancelCommands(session.id);
  session = null;
  confirmedSession = null;
  clearState();
  needsCreateRetry = false;
  for (const notify of ended) notify();
};

/**
 * Сообщает серверу, на экране ли приложение: минуты активностей в лобби идут, только пока на экране у двоих и больше.
 * Сокет, который ничего не сообщил, сервер считает свёрнутым.
 * @example
 * reportVisibility();
 */
const reportVisibility = (): void =>
  socketSend({ type: 'room_visibility', isVisible: document.visibilityState === 'visible' });

const transmit = (command: RoomCommand, requestId: string, sessionId: string): void => {
  const isEntry = command.type === 'room_create' || command.type === 'room_join';
  socketSend({ ...command, requestId, sessionId, ...(isEntry ? { initData } : {}) });
  // [Boundary] Видимость сервер хранит у сокета: новый сокет после входа и переподключения узнаёт её заново
  if (isEntry) reportVisibility();
};

// Свернули или вернули приложение, пока вы в комнате: минуты активностей идут только на экране
document.addEventListener('visibilitychange', () => {
  if (session) reportVisibility();
});

const abandonEntry = (): void => {
  const abandoned = session;
  endSession();
  // [Guard] Ответ входа потерялся: сервер мог остаться в прежней комнате или уже перейти в новую.
  for (let current = abandoned; current; current = current.previous) {
    cancelCommands(current.id);
    transmit({ type: 'room_leave' }, crypto.randomUUID(), current.id);
  }
};

const prepare = (command: RoomCommand): string | null => {
  if (command.type === 'room_leave') {
    abandonEntry();
    return null;
  }
  const id = crypto.randomUUID();
  if (command.type === 'room_create' || command.type === 'room_join') {
    if (session) cancelCommands(session.id);
    session = {
      id,
      entry: command,
      roomId: command.type === 'room_join' ? command.roomId : undefined,
      previous: session,
      isRecovering: false,
    };
  }
  return session ? id : null;
};

/**
 * Отправляет действие в текущую сессию; вход и выход меняют принимаемые снимки.
 * @example
 * sendRoomCommand({ type: 'room_join', roomId });
 */
const sendRoomCommand = (command: RoomCommand): void => {
  if (command.type === 'room_create' || command.type === 'room_join') {
    void requestRoomCommand(command);
    return;
  }
  const id = prepare(command);
  if (id && session) transmit(command, id, session.id);
};

/**
 * Отменяет ещё не подтверждённый вход: поздний снимок не откроет закрытую форму.
 * @example
 * cancelRoomEntry();
 */
const cancelRoomEntry = (): void => {
  if (!session || !pending.has(session.id)) return;
  abandonEntry();
};

/**
 * Ждёт подтверждения именно этой команды, не дольше 15 секунд; отмена и отказ возвращают false.
 * @example
 * const isCreated = await requestRoomCommand({ type: 'room_create', ...draft });
 */
const requestRoomCommand = (command: RoomCommand): Promise<boolean> => {
  const id = prepare(command);
  const current = session;
  if (!id || !current) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      discardSocketMessages((message) => message.requestId === id);
      settle(id, false);
      if (session?.id === id) {
        abandonEntry();
      }
      showToast('Ответ комнаты не пришёл. Проверьте соединение и попробуйте ещё раз');
    }, REPLY_TIMEOUT_MS);
    pending.set(id, { sessionId: current.id, timer, resolve });
    transmit(command, id, current.id);
  });
};

const belongsToSession = (message: { sessionId?: unknown }): boolean =>
  Boolean(session && (message.sessionId === session.id || (!hasRoomProtocol && message.sessionId === undefined)));

/**
 * Отсекает снимки прежних входов до изменения любого стора комнаты.
 * @example
 * if (!acceptRoomState(message)) return;
 */
const acceptRoomState = (message: { sessionId?: unknown; room: { id: string } }): boolean => {
  if (!session || !belongsToSession(message)) return false;
  if (session.roomId && session.roomId !== message.room.id) return false;
  session = { ...session, roomId: message.room.id, previous: null, isRecovering: false };
  confirmedSession = session;
  return true;
};

const restoreConfirmedSession = (): void => {
  const roomId = confirmedSession?.roomId;
  if (!roomId) {
    abandonEntry();
    return;
  }
  const abandoned = session;
  // [Guard] Между двумя попытками сервер мог уже принять промежуточный вход: подтверждаем прежнюю комнату заново.
  sendRoomCommand({ type: 'room_join', roomId });
  confirmedSession = null;
  if (session) session = { ...session, isRecovering: true };
  // Новый вход идёт первым: если он успешен, старые leave не совпадут с его sessionId и не тронут членство.
  for (let current = abandoned; current; current = current.previous) {
    cancelCommands(current.id);
    // [Hack] Старый сервер не различает sessionId: его join уже сменил членство, а leave закрыл бы новую комнату.
    if (hasRoomProtocol) transmit({ type: 'room_leave' }, crypto.randomUUID(), current.id);
  }
};

/**
 * Рассылает принятый снимок после обновления сущности комнаты.
 * @example
 * publishRoomState(message);
 */
const publishRoomState = (message: unknown): void => {
  lastState = message;
  lastStateSessionId = session?.id ?? null;
  stateRevision += 1;
  if (typeof message === 'object' && message !== null && 'replyTo' in message && typeof message.replyTo === 'string') {
    settle(message.replyTo, true);
  } else if (!hasRoomProtocol && session) {
    // [Hack] Старый сервер не коррелирует команды: только первый вход подтверждаем принятым снимком комнаты.
    settle(session.id, true);
  }
  for (const notify of states) notify(message);
};

/**
 * Принимает отказ текущей сессии и завершает неудавшееся восстановление членства.
 * @example
 * if (acceptRoomError(message)) showToast(message.message);
 */
const acceptRoomError = (message: {
  sessionId?: unknown;
  replyTo?: unknown;
  reason?: string;
  roomId?: string;
}): boolean => {
  if (!session || !belongsToSession(message)) return false;
  if (typeof message.replyTo === 'string') settle(message.replyTo, false);
  const isEntryRefused =
    message.replyTo === session.id || (!hasRoomProtocol && (session.isRecovering || pending.has(session.id)));
  if (isEntryRefused && confirmedSession && !session.isRecovering) {
    restoreConfirmedSession();
  } else if (isEntryRefused || (message.reason === 'gone' && message.roomId === session.roomId)) {
    abandonEntry();
  }
  for (const notify of errors) notify(message);
  return true;
};

/**
 * Подписка на снимки после проверки сессии и обновления комнаты, участников и роли.
 * @example
 * const off = subscribeRoomState((message) => updateQueue(message));
 */
const subscribeRoomState = (notify: (message: unknown) => void): (() => void) => {
  states.add(notify);
  const revision = stateRevision;
  // [Boundary] Lazy-модуль может подписаться после первого снимка; microtask даёт завершиться его инициализации.
  queueMicrotask(() => {
    if (
      states.has(notify) &&
      revision === stateRevision &&
      lastState !== null &&
      session?.id === lastStateSessionId &&
      !session.isRecovering
    )
      notify(lastState);
  });
  return () => states.delete(notify);
};

/**
 * Подписка на отказы только текущей сессии комнаты.
 * @example
 * const off = subscribeRoomError((message) => restoreQueue(message));
 */
const subscribeRoomError = (notify: (message: unknown) => void): (() => void) => {
  errors.add(notify);
  return () => errors.delete(notify);
};

/**
 * Подписка на выход и неудавшееся восстановление членства.
 * @example
 * subscribeRoomSessionEnd(resetRoom);
 */
const subscribeRoomSessionEnd = (notify: () => void): (() => void) => {
  ended.add(notify);
  return () => ended.delete(notify);
};

subscribeSocket({
  onMessage: (message) => {
    if (typeof message !== 'object' || message === null || !('type' in message) || message.type !== 'hello') return;
    hasRoomProtocol = 'roomProtocol' in message && message.roomProtocol === 1;
    if (!needsCreateRetry || !session) return;
    needsCreateRetry = false;
    if (hasRoomProtocol) transmit(session.entry, session.id, session.id);
    else {
      endSession();
      showToast('Создание комнаты прервалось. Откройте приложение заново');
    }
  },
  onDisconnect: () => {
    clearState();
    confirmedSession = null;
    if (session) session = { ...session, previous: null, isRecovering: true };
  },
  onReopen: () => {
    if (!session) return;
    if (session.roomId) transmit({ type: 'room_join', roomId: session.roomId }, session.id, session.id);
    else needsCreateRetry = true;
  },
});

export {
  acceptRoomError,
  acceptRoomState,
  cancelRoomEntry,
  publishRoomState,
  requestRoomCommand,
  sendRoomCommand,
  subscribeRoomError,
  subscribeRoomSessionEnd,
  subscribeRoomState,
};

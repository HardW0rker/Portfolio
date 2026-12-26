import type { RoomCommand } from '../model/types';

type RoomSession = {
  /** Идентификатор намерения войти; сохраняется при переподключении. */
  id: string;
  /** Исходный вход или создание для восстановления потерянного ответа. */
  entry: RoomCommand;
  /** Комната известна сразу при входе или из первого принятого снимка. */
  roomId?: string;
  /** Предыдущая сессия остаётся на сервере, если новый вход отклонён. */
  previous: RoomSession | null;
  /** После разрыва прежнее членство больше не гарантировано. */
  isRecovering: boolean;
};

type PendingRoomCommand = {
  /** Сессия, в которой отправили команду. */
  sessionId: string;
  /** Ограничение ожидания ответа. */
  timer: ReturnType<typeof setTimeout>;
  /** true — сервер подтвердил действие, false — отказ, отмена или таймаут. */
  resolve: (isAccepted: boolean) => void;
};

export type { PendingRoomCommand, RoomSession };

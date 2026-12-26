import type { TagDescription } from '@reduxjs/toolkit/query';

interface ChatHubMessage {
  /** Conversation whose posts changed; omitted while a new question is pending. */
  threadId?: number;
  /** Trip whose conversation list changed. */
  tripNumber: number;
}

interface ChatMessageBatcher {
  /** Queues a changed conversation, coalescing repeated events for the same trip/thread. */
  add: (message: ChatHubMessage) => void;
  /** Discards pending events and cancels the scheduled refresh. */
  dispose: () => void;
}

type ChatRefreshTag = TagDescription<
  'AggregatedInfo' | 'Journeys' | 'Threads' | 'Thread'
>;

/**
 * Returns the caches affected by messages, or every chat cache after a reconnect.
 * @example getChatRefreshTags([{ tripNumber: 123, threadId: 456 }]);
 */
const getChatRefreshTags = (messages?: ChatHubMessage[]): ChatRefreshTag[] => {
  if (!messages) return ['AggregatedInfo', 'Journeys', 'Threads', 'Thread'];

  const trips = new Set(messages.map(message => message.tripNumber));
  const threads = new Set(
    messages.flatMap(message => (message.threadId ? [message.threadId] : []))
  );
  return [
    'AggregatedInfo',
    'Journeys',
    ...Array.from(trips, id => ({ type: 'Threads' as const, id })),
    ...Array.from(threads, id => ({ type: 'Thread' as const, id }))
  ];
};

/**
 * Refreshes the first message immediately, then batches every affected conversation.
 * @example const batcher = createChatMessageBatcher(messages => refresh(messages));
 */
const createChatMessageBatcher = (
  refresh: (messages: ChatHubMessage[]) => void,
  intervalMs = 2000
): ChatMessageBatcher => {
  const pending = new Map<string, ChatHubMessage>();
  let lastRefresh: number | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timeout = undefined;
    lastRefresh = Date.now();
    const messages = Array.from(pending.values());
    pending.clear();
    refresh(messages);
  };

  return {
    add: message => {
      pending.set(`${message.tripNumber}:${message.threadId ?? ''}`, message);
      const delay =
        lastRefresh === undefined ? 0 : intervalMs - (Date.now() - lastRefresh);
      if (delay <= 0) {
        clearTimeout(timeout);
        flush();
      } else if (timeout === undefined) {
        timeout = setTimeout(flush, delay);
      }
    },
    dispose: () => {
      clearTimeout(timeout);
      timeout = undefined;
      pending.clear();
      lastRefresh = undefined;
    }
  };
};

export type { ChatHubMessage };
export { createChatMessageBatcher, getChatRefreshTags };
